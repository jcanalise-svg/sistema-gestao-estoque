/* Operações de cadastro e consulta dos alimentos. */
import { addDoc, collection, deleteDoc, doc, getDocs, serverTimestamp, updateDoc, writeBatch } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { mensagemErroFirebase } from "../utils/erros.js";
import { COLECOES } from "../config.js";
import { textoLimpo } from "../utils/sanitizar.js";
import { compararAlfabeticamente } from "../utils/ordenacao.js";

export async function listarAlimentos() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.alimentos));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() })).filter((item) => item.ativo !== false).sort((a, b) => compararAlfabeticamente(a.nome, b.nome));
  } catch (erro) {
    throw new Error(`Erro ao carregar alimentos: ${mensagemErroFirebase(erro)}`);
  }
}

export async function listarAlimentosParaAssociacao() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.alimentos));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => compararAlfabeticamente(a.nome, b.nome));
  } catch (erro) {
    throw new Error(`Erro ao carregar alimentos para associação: ${mensagemErroFirebase(erro)}`);
  }
}

export async function salvarAlimento(dados, usuario) {
  try {
    const payload = {
      nome: textoLimpo(dados.nome, 120),
      categoria: textoLimpo(dados.categoria, 80),
      unidade: textoLimpo(dados.unidade, 40),
      estoqueMinimo: Number(dados.estoqueMinimo),
      ativo: true,
      updatedAt: serverTimestamp(),
      updatedBy: usuario.uid
    };
    if (!payload.nome || !payload.categoria || !payload.unidade || !Number.isFinite(payload.estoqueMinimo) || payload.estoqueMinimo < 0) {
      throw new Error("Confira nome, categoria, unidade e estoque mínimo.");
    }
    if (dados.id) {
      await updateDoc(doc(db, COLECOES.alimentos, dados.id), payload);
      return dados.id;
    }
    const referencia = await addDoc(collection(db, COLECOES.alimentos), { ...payload, createdAt: serverTimestamp(), createdBy: usuario.uid });
    return referencia.id;
  } catch (erro) {
    throw new Error(`Não foi possível salvar o alimento: ${mensagemErroFirebase(erro)}`);
  }
}

export async function excluirAlimento(id) {
  try {
    await deleteDoc(doc(db, COLECOES.alimentos, id));
  } catch (erro) {
    throw new Error(`Não foi possível excluir o alimento: ${mensagemErroFirebase(erro)}`);
  }
}

export async function limparCadastroAlimentos() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.alimentos));
    const documentos = snapshot.docs;

    for (let inicio = 0; inicio < documentos.length; inicio += 500) {
      const lote = writeBatch(db);
      documentos.slice(inicio, inicio + 500).forEach((item) => lote.delete(item.ref));
      await lote.commit();
    }

    return documentos.length;
  } catch (erro) {
    throw new Error(`Não foi possível limpar o cadastro de alimentos: ${mensagemErroFirebase(erro)}`);
  }
}
