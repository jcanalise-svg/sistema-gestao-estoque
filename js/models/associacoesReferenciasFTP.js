import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { COLECOES } from "../config.js";
import { mensagemErroFirebase } from "../utils/erros.js";

export async function listarAssociacoesReferenciasFTP() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.associacoesReferenciasFTP));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
  } catch (erro) {
    throw new Error(`Erro ao carregar associações de FC e FCy: ${mensagemErroFirebase(erro)}`);
  }
}

export async function salvarAssociacaoReferenciaFTP(alimentoId, fcReferenciaId, fcyReferenciaId, usuario) {
  if (!alimentoId || !usuario?.uid) throw new Error("Alimento ou usuário não identificado.");
  try {
    await setDoc(doc(db, COLECOES.associacoesReferenciasFTP, alimentoId), {
      alimentoId,
      fcReferenciaId: fcReferenciaId || "",
      fcyReferenciaId: fcyReferenciaId || "",
      updatedAt: serverTimestamp(),
      updatedBy: usuario.uid
    });
  } catch (erro) {
    throw new Error(`Não foi possível salvar a associação: ${mensagemErroFirebase(erro)}`);
  }
}

export async function excluirAssociacaoReferenciaFTP(alimentoId) {
  if (!alimentoId) throw new Error("Alimento não identificado.");
  try {
    await deleteDoc(doc(db, COLECOES.associacoesReferenciasFTP, alimentoId));
  } catch (erro) {
    throw new Error(`Não foi possível excluir a associação: ${mensagemErroFirebase(erro)}`);
  }
}
