/* Consultas e manutenção dos cadastros de usuários pelo Gestor. */
import { collection, deleteDoc, doc, getDocs, serverTimestamp, updateDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { mensagemErroFirebase } from "../utils/erros.js";
import { CHAVES_PERMISSOES, COLECOES, PERFIL, STATUS_USUARIO } from "../config.js";
import { textoLimpo } from "../utils/sanitizar.js";
import { dataValida } from "../utils/validacao.js";
import { compararAlfabeticamente } from "../utils/ordenacao.js";

export async function listarFuncionarios() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.usuarios));
    return snapshot.docs
      .map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => compararAlfabeticamente(a.nome, b.nome));
  } catch (erro) {
    throw new Error(`Erro ao carregar funcionários: ${mensagemErroFirebase(erro)}`);
  }
}

export async function atualizarFuncionario(uid, dados) {
  try {
    const payload = {
      nome: textoLimpo(dados.nome, 120),
      email: textoLimpo(dados.email, 160).toLowerCase(),
      setor: textoLimpo(dados.setor, 80),
      cargo: textoLimpo(dados.cargo, 80),
      matricula: textoLimpo(dados.matricula, 40),
      telefone: textoLimpo(dados.telefone, 30),
      dataAdmissao: textoLimpo(dados.dataAdmissao, 10),
      observacoes: textoLimpo(dados.observacoes, 500),
      role: dados.cargo === "Gestor" ? PERFIL.chefe : PERFIL.funcionario,
      permissions: normalizarPermissoes(dados.permissions),
      updatedAt: serverTimestamp()
    };
    if (!payload.nome || !payload.email) throw new Error("Nome e e-mail são obrigatórios.");
    if (payload.dataAdmissao && !dataValida(payload.dataAdmissao)) throw new Error("Informe uma data de admissão válida.");
    await updateDoc(doc(db, COLECOES.usuarios, uid), payload);
  } catch (erro) {
    throw new Error(`Não foi possível atualizar o funcionário: ${mensagemErroFirebase(erro)}`);
  }
}

export async function definirStatusFuncionario(uid, status) {
  try {
    const statusPermitidos = Object.values(STATUS_USUARIO);
    if (!statusPermitidos.includes(status) || status === STATUS_USUARIO.pendente) throw new Error("Status inválido.");
    await updateDoc(doc(db, COLECOES.usuarios, uid), { status, updatedAt: serverTimestamp() });
  } catch (erro) {
    throw new Error(`Não foi possível alterar o acesso: ${mensagemErroFirebase(erro)}`);
  }
}

export async function removerFuncionario(uid) {
  try {
    await deleteDoc(doc(db, COLECOES.usuarios, uid));
  } catch (erro) {
    throw new Error(`Não foi possível remover o cadastro: ${mensagemErroFirebase(erro)}`);
  }
}

export function normalizarPermissoes(dados = {}) {
  return Object.fromEntries(CHAVES_PERMISSOES.map((chave) => [chave, dados[chave] === true]));
}
