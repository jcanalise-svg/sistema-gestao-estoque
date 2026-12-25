/* Catálogos compartilhados de categorias e unidades de alimentos. */
import { collection, deleteDoc, deleteField, doc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { mensagemErroFirebase } from "../utils/erros.js";
import { CATEGORIAS, COLECOES, UNIDADES } from "../config.js";
import { textoLimpo } from "../utils/sanitizar.js";
import { compararAlfabeticamente } from "../utils/ordenacao.js";

const PREFIXO_PADRAO = "__default__";
const catalogos = Object.freeze({
  categorias: { colecao: COLECOES.categorias, padrao: CATEGORIAS, maximo: 80, rotulo: "categoria" },
  unidades: { colecao: COLECOES.unidades, padrao: UNIDADES, maximo: 12, rotulo: "unidade" }
});

export async function listarOpcoesCatalogo(tipo) {
  const catalogo = obterCatalogo(tipo);
  try {
    const entradas = await listarEntradasCatalogo(tipo);
    return [...new Set(entradas.map((item) => item.nome))]
      .sort(compararAlfabeticamente);
  } catch (erro) {
    throw new Error(`Não foi possível carregar ${catalogo.rotulo}s: ${mensagemErroFirebase(erro)}`);
  }
}

export async function criarOpcaoCatalogo(tipo, nome, usuario, conversao = {}) {
  const catalogo = obterCatalogo(tipo);
  const valor = textoLimpo(nome, catalogo.maximo);
  if (!valor) throw new Error(`Informe o nome da ${catalogo.rotulo}.`);
  if (!usuario?.uid) throw new Error("Sessão de usuário não identificada.");
  const conversaoSalva = normalizarConversao(tipo, valor, conversao);

  try {
    const existentes = await listarOpcoesCatalogo(tipo);
    if (existentes.some((item) => normalizar(item) === normalizar(valor))) {
      throw new Error(`Essa ${catalogo.rotulo} já está cadastrada.`);
    }
    const id = criarId(valor);
    await setDoc(doc(db, catalogo.colecao, id), {
      nome: valor,
      createdAt: serverTimestamp(),
      createdBy: usuario.uid,
      ...conversaoSalva
    });
    return valor;
  } catch (erro) {
    if (erro.message?.includes("já está cadastrada")) throw erro;
    throw new Error(`Não foi possível cadastrar a ${catalogo.rotulo}: ${mensagemErroFirebase(erro)}`);
  }
}

export async function listarEntradasCatalogo(tipo) {
  const catalogo = obterCatalogo(tipo);
  const snapshot = await getDocs(collection(db, catalogo.colecao));
  const documentos = snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
  const padroesSalvos = new Map(documentos.filter((item) => item.defaultId).map((item) => [item.defaultId, item]));

  const padroes = catalogo.padrao.flatMap((nomeOriginal) => {
    const defaultId = criarId(nomeOriginal);
    const salvo = padroesSalvos.get(defaultId);
    if (salvo?.ativa === false) return [];
    return [{
      id: `${PREFIXO_PADRAO}${defaultId}`,
      nome: salvo?.nome || nomeOriginal,
      fatorConversao: salvo?.fatorConversao,
      unidadeBase: salvo?.unidadeBase,
      padrao: true,
      persistida: Boolean(salvo),
      defaultId
    }];
  });
  const personalizadas = documentos
    .filter((item) => !item.defaultId)
    .map((item) => ({ id: item.id, nome: item.nome, fatorConversao: item.fatorConversao, unidadeBase: item.unidadeBase, padrao: false, persistida: true }));

  return [...padroes, ...personalizadas]
    .sort((a, b) => compararAlfabeticamente(a.nome, b.nome));
}

export async function alterarOpcaoCatalogo(tipo, id, nome, usuario, conversao = {}) {
  const catalogo = obterCatalogo(tipo);
  const valor = textoLimpo(nome, catalogo.maximo);
  if (!valor) throw new Error(`Informe o nome da ${catalogo.rotulo}.`);
  if (!usuario?.uid) throw new Error("Sessão de usuário não identificada.");

  const entradas = await listarEntradasCatalogo(tipo);
  const entrada = entradas.find((item) => item.id === id);
  if (!entrada) throw new Error("Essa opção não foi encontrada.");
  const conversaoSalva = normalizarConversao(tipo, valor, conversao);
  if (entradas.some((item) => item.id !== id && normalizar(item.nome) === normalizar(valor))) {
    throw new Error(`Essa ${catalogo.rotulo} já existe.`);
  }

  const alimentos = await getDocs(collection(db, COLECOES.alimentos));
  const campo = tipo === "categorias" ? "categoria" : "unidade";
  const usados = alimentos.docs.filter((item) => normalizar(item.data()[campo]) === normalizar(entrada.nome));
  if (usados.length > 450) throw new Error("Há mais de 450 alimentos usando esta opção. Divida a alteração em etapas para evitar uma atualização parcial.");

  const batch = writeBatch(db);
  const referencia = doc(db, catalogo.colecao, id);
  if (entrada.padrao && !entrada.persistida) {
    batch.set(referencia, {
      nome: valor,
      defaultId: entrada.defaultId,
      ativa: true,
      createdAt: serverTimestamp(),
      createdBy: usuario.uid,
      ...conversaoSalva
    });
  } else {
    batch.update(referencia, {
      ...(entrada.padrao ? { nome: valor, ativa: true } : { nome: valor }),
      fatorConversao: conversaoSalva.fatorConversao ?? deleteField(),
      unidadeBase: conversaoSalva.unidadeBase ?? deleteField()
    });
  }
  usados.forEach((item) => batch.update(item.ref, {
    [campo]: valor,
    updatedAt: serverTimestamp(),
    updatedBy: usuario.uid
  }));
  if (tipo === "unidades") {
    entradas.filter((item) => item.persistida && item.id !== id && normalizar(item.unidadeBase) === normalizar(entrada.nome))
      .forEach((item) => batch.update(doc(db, catalogo.colecao, item.id), { unidadeBase: valor }));
  }
  await batch.commit();
}

export async function excluirOpcaoCatalogo(tipo, id, usuario) {
  const catalogo = obterCatalogo(tipo);
  if (!usuario?.uid) throw new Error("Sessão de usuário não identificada.");
  const entrada = (await listarEntradasCatalogo(tipo)).find((item) => item.id === id);
  if (!entrada) throw new Error("Essa opção não foi encontrada.");

  const alimentos = await getDocs(collection(db, COLECOES.alimentos));
  const campo = tipo === "categorias" ? "categoria" : "unidade";
  if (alimentos.docs.some((item) => normalizar(item.data()[campo]) === normalizar(entrada.nome))) {
    throw new Error("Não é possível excluir: há alimentos usando esta opção. Altere esses cadastros primeiro.");
  }

  const referencia = doc(db, catalogo.colecao, id);
  if (!entrada.padrao) {
    await deleteDoc(referencia);
  } else if (entrada.persistida) {
    await updateDoc(referencia, { ativa: false });
  } else {
    await setDoc(referencia, {
      nome: entrada.nome,
      defaultId: entrada.defaultId,
      ativa: false,
      createdAt: serverTimestamp(),
      createdBy: usuario.uid
    });
  }
}

function obterCatalogo(tipo) {
  const catalogo = catalogos[tipo];
  if (!catalogo) throw new Error("Tipo de catálogo inválido.");
  return catalogo;
}

function normalizarConversao(tipo, nome, dados = {}) {
  if (tipo !== "unidades") return {};
  const bruto = String(dados.fatorConversao ?? "").trim();
  const unidadeBase = textoLimpo(dados.unidadeBase, 12);
  if (!bruto && !unidadeBase) return {};
  const fatorConversao = Number(bruto);
  if (!bruto || !unidadeBase || !Number.isFinite(fatorConversao) || fatorConversao <= 0 || fatorConversao > 1000000000) {
    throw new Error("Informe um fator maior que zero e a unidade que ele representa.");
  }
  if (normalizar(nome) === normalizar(unidadeBase)) throw new Error("A unidade base precisa ser diferente da unidade cadastrada.");
  return { fatorConversao, unidadeBase };
}

function normalizar(valor) {
  return String(valor).normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().toLocaleLowerCase("pt-BR");
}

function criarId(nome) {
  const id = normalizar(nome).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 100);
  if (!id) throw new Error("Use pelo menos uma letra ou número no nome.");
  return id;
}
