import { addDoc, collection, deleteField, doc, getDocs, serverTimestamp, updateDoc, writeBatch } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { COLECOES } from "../config.js";
import { mensagemErroFirebase } from "../utils/erros.js";
import { chaveReferencia, normalizarReferencia } from "../utils/referenciasFTP.js";

const COLECAO_POR_TIPO = Object.freeze({ fc: COLECOES.referenciasFC, ic: COLECOES.referenciasIC });

export async function listarReferenciasFTP(tipo) {
  const colecao = colecaoDoTipo(tipo);
  try {
    const snapshot = await getDocs(collection(db, colecao));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => a.categoria.localeCompare(b.categoria, "pt-BR", { sensitivity: "base" })
        || a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" })
        || String(a.metodo || "").localeCompare(String(b.metodo || ""), "pt-BR", { sensitivity: "base" })
        || String(a.fonte || "").localeCompare(String(b.fonte || ""), "pt-BR", { sensitivity: "base" }));
  } catch (erro) { throw new Error(`Erro ao carregar referências de ${tipo.toUpperCase()}: ${mensagemErroFirebase(erro)}`); }
}

export async function salvarReferenciaFTP(tipo, id, dados, usuario) {
  const colecao = colecaoDoTipo(tipo);
  const registro = normalizarReferencia(tipo, dados);
  try {
    const atuais = await listarReferenciasFTP(tipo);
    const conflito = atuais.find((item) => chaveReferencia(tipo, item) === chaveReferencia(tipo, registro) && item.id !== id);
    if (conflito) throw new Error(`Já existe um registro com este grupo, alimento, apresentação, fonte e ano para ${registro.nome}. Edite o registro existente.`);
    if (id) {
      const atual = atuais.find((item) => item.id === id);
      if (!atual) throw new Error("A referência não existe mais.");
      const historico = [...(atual.historico || []), resumoAlteracao(tipo, atual, registro, usuario)].slice(-50);
      const atualizacao = {
        ...registro, status: dados.status === "inativo" ? "inativo" : "ativo", historico,
        updatedAt: serverTimestamp(), updatedBy: usuario.uid
      };
      for (const campo of ["pesoBruto", "pesoLiquido", "pesoAntes", "pesoDepois", "fonte", "ano"]) {
        if (!(campo in registro)) atualizacao[campo] = deleteField();
      }
      await updateDoc(doc(db, colecao, id), atualizacao);
      return id;
    }
    const ref = await addDoc(collection(db, colecao), {
      ...registro, status: "ativo", historico: [],
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: usuario.uid, updatedBy: usuario.uid
    });
    return ref.id;
  } catch (erro) { throw new Error(`Não foi possível salvar a referência: ${mensagemErroFirebase(erro)}`); }
}

export async function excluirReferenciasFTP(tipo, ids, usuario) {
  const colecao = colecaoDoTipo(tipo);
  const idsUnicos = [...new Set(ids.filter((id) => typeof id === "string" && id))];
  if (!idsUnicos.length) return 0;
  if (!usuario?.uid) throw new Error("Usuário não identificado para excluir referências.");

  try {
    const snapshot = await getDocs(collection(db, COLECOES.associacoesReferenciasFTP));
    const idsReferencias = new Set(idsUnicos);
    const operacoes = [];
    for (const associacao of snapshot.docs) {
      const dados = associacao.data();
      const fcReferenciaId = tipo === "fc" && idsReferencias.has(dados.fcReferenciaId) ? "" : (dados.fcReferenciaId || "");
      const fcyReferenciaId = tipo === "ic" && idsReferencias.has(dados.fcyReferenciaId) ? "" : (dados.fcyReferenciaId || "");
      if (fcReferenciaId !== (dados.fcReferenciaId || "") || fcyReferenciaId !== (dados.fcyReferenciaId || "")) {
        operacoes.push((batch) => batch.update(associacao.ref, {
          fcReferenciaId,
          fcyReferenciaId,
          updatedAt: serverTimestamp(),
          updatedBy: usuario.uid
        }));
      }
    }
    for (const id of idsUnicos) operacoes.push((batch) => batch.delete(doc(db, colecao, id)));
    for (let inicio = 0; inicio < operacoes.length; inicio += 400) {
      const batch = writeBatch(db);
      operacoes.slice(inicio, inicio + 400).forEach((adicionar) => adicionar(batch));
      await batch.commit();
    }
    return idsUnicos.length;
  } catch (erro) {
    throw new Error(`Não foi possível excluir as referências: ${mensagemErroFirebase(erro)}`);
  }
}

export async function importarReferenciasFTP(tipo, registros, atualizarExistentes, usuario) {
  const colecao = colecaoDoTipo(tipo);
  const atuais = await listarReferenciasFTP(tipo);
  const porChave = new Map(atuais.map((item) => [chaveReferencia(tipo, item), item]));
  const lotes = [];
  let criados = 0; let atualizados = 0; let ignorados = 0;
  for (const item of registros) {
    const registro = normalizarReferencia(tipo, item.registro);
    const existente = porChave.get(chaveReferencia(tipo, registro));
    if (existente && !atualizarExistentes) { ignorados += 1; continue; }
    if (existente) {
      const atualizacao = {
        ...registro, status: "ativo", historico: [...(existente.historico || []), resumoAlteracao(tipo, existente, registro, usuario)].slice(-50),
        updatedAt: serverTimestamp(), updatedBy: usuario.uid
      };
      for (const campo of ["pesoBruto", "pesoLiquido", "pesoAntes", "pesoDepois", "fonte", "ano"]) {
        if (!(campo in registro)) atualizacao[campo] = deleteField();
      }
      lotes.push({ tipo: "update", ref: doc(db, colecao, existente.id), data: atualizacao });
      atualizados += 1;
    } else {
      const ref = doc(collection(db, colecao));
      const novo = { id: ref.id, ...registro, status: "ativo", historico: [], createdBy: usuario.uid };
      lotes.push({ tipo: "set", ref, data: { ...registro, status: "ativo", historico: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: usuario.uid, updatedBy: usuario.uid } });
      porChave.set(chaveReferencia(tipo, novo), novo);
      criados += 1;
    }
  }
  try {
    for (let inicio = 0; inicio < lotes.length; inicio += 20) {
      const batch = writeBatch(db);
      for (const item of lotes.slice(inicio, inicio + 20)) {
        if (item.tipo === "update") batch.update(item.ref, item.data);
        else batch.set(item.ref, item.data);
      }
      await batch.commit();
    }
    return { criados, atualizados, ignorados };
  } catch (erro) { throw new Error(`Importação interrompida; confira os registros já gravados. ${mensagemErroFirebase(erro)}`); }
}

function colecaoDoTipo(tipo) {
  const colecao = COLECAO_POR_TIPO[tipo];
  if (!colecao) throw new Error("Tabela de referência inválida.");
  return colecao;
}

function resumoAlteracao(tipo, antigo, novo, usuario) {
  const valor = tipo === "fc" ? "fatorCorrecao" : "indiceCoccao";
  const alterados = ["nome", "categoria", "metodo", "fonte", "ano", valor, "observacoes"]
    .filter((campo) => String(antigo[campo] ?? "") !== String(novo[campo] ?? ""));
  const responsavel = usuario.nome || usuario.email || usuario.uid;
  return `${new Date().toISOString()} · ${String(responsavel).slice(0, 80)} · ${alterados.length ? `Campos: ${alterados.join(", ")}` : "Registro atualizado"}`.slice(0, 500);
}
