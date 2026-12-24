/* Anotações privadas do perfil. */
import { collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, updateDoc, where } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { COLECOES } from "../config.js";
import { textoLimpo } from "../utils/sanitizar.js";

export async function atualizarPerfilPessoal(uid, dados) {
  const payload = {
    anotacoesPessoais: textoLimpo(dados.anotacoesPessoais, 1000),
    updatedAt: serverTimestamp()
  };
  await updateDoc(doc(db, COLECOES.usuarios, uid), payload);
  return { anotacoesPessoais: payload.anotacoesPessoais };
}

export async function listarAnotacoesPessoais(uid) {
  const consulta = query(
    collection(db, COLECOES.anotacoes),
    where("tipo", "==", "perfil"),
    where("alvoId", "==", uid)
  );
  const snapshot = await getDocs(consulta);
  return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
}

export async function criarAnotacaoPessoal(dados, usuario) {
  const texto = textoLimpo(dados.texto, 1000);
  if (!texto) throw new Error("Escreva uma anotação.");

  const anotacao = doc(collection(db, COLECOES.anotacoes));
  await setDoc(anotacao, {
    tipo: "perfil",
    alvoId: usuario.uid,
    texto,
    fotoPath: "",
    fotoType: "",
    createdBy: usuario.uid,
    createdByNome: textoLimpo(usuario.nome || usuario.email || "Usuário", 120),
    createdAt: serverTimestamp()
  });
  return anotacao.id;
}

export async function removerAnotacaoPessoal(id) {
  await deleteDoc(doc(db, COLECOES.anotacoes, id));
}
