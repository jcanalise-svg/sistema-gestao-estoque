import { addDoc, collection, doc, getDocs, serverTimestamp, updateDoc, writeBatch } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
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
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" })
        || a.fonte.localeCompare(b.fonte, "pt-BR", { sensitivity: "base" }));
  } catch (erro) { throw new Error(`Erro ao carregar referências de ${tipo.toUpperCase()}: ${mensagemErroFirebase(erro)}`); }
}

export async function salvarReferenciaFTP(tipo, id, dados, usuario) {
  const colecao = colecaoDoTipo(tipo);
  const registro = normalizarReferencia(tipo, dados);
  try {
    const atuais = await listarReferenciasFTP(tipo);
    const conflito = atuais.find((item) => chaveReferencia(tipo, item) === chaveReferencia(tipo, registro) && item.id !== id);
    if (conflito) throw new Error(`Já existe um registro desta fonte, método e ano para ${registro.nome}. Edite o registro existente.`);
    if (id) {
      const atual = atuais.find((item) => item.id === id);
      if (!atual) throw new Error("A referência não existe mais.");
      const historico = [...(atual.historico || []), resumoAlteracao(tipo, atual, registro, usuario)].slice(-50);
      await updateDoc(doc(db, colecao, id), {
        ...registro, status: dados.status === "inativo" ? "inativo" : "ativo", historico,
        updatedAt: serverTimestamp(), updatedBy: usuario.uid
      });
      return id;
    }
    const ref = await addDoc(collection(db, colecao), {
      ...registro, status: "ativo", historico: [],
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(), createdBy: usuario.uid, updatedBy: usuario.uid
    });
    return ref.id;
  } catch (erro) { throw new Error(`Não foi possível salvar a referência: ${mensagemErroFirebase(erro)}`); }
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
      lotes.push({ tipo: "update", ref: doc(db, colecao, existente.id), data: {
        ...registro, status: "ativo", historico: [...(existente.historico || []), resumoAlteracao(tipo, existente, registro, usuario)].slice(-50),
        updatedAt: serverTimestamp(), updatedBy: usuario.uid
      } });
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
