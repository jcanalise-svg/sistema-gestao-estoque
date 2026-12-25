import { addDoc, collection, doc, getDocs, serverTimestamp, updateDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { COLECOES } from "../config.js";
import { mensagemErroFirebase } from "../utils/erros.js";
import { textoLimpo } from "../utils/sanitizar.js";
import { dataValida } from "../utils/validacao.js";

export async function listarCardapios() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.cardapios));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => `${b.data || ""}|${b.refeicao || ""}`.localeCompare(`${a.data || ""}|${a.refeicao || ""}`));
  } catch (erro) { throw new Error(`Erro ao carregar cardápios: ${mensagemErroFirebase(erro)}`); }
}

export async function salvarCardapio(id, dados, usuario) {
  const payload = {
    nome: textoLimpo(dados.nome, 120), data: textoLimpo(dados.data, 10), refeicao: textoLimpo(dados.refeicao, 40),
    preparacoes: (dados.preparacoes || []).map((item) => ({ fichaId: textoLimpo(item.fichaId, 150), fichaNome: textoLimpo(item.fichaNome, 120), porcoes: Number(item.porcoes) })),
    observacoes: textoLimpo(dados.observacoes, 1000), status: dados.status === "inativo" ? "inativo" : "ativo",
    updatedAt: serverTimestamp(), updatedBy: usuario.uid
  };
  if (!payload.nome || !dataValida(payload.data) || !payload.refeicao || !payload.preparacoes.length
    || payload.preparacoes.length > 30 || payload.preparacoes.some((item) => !item.fichaId || !item.fichaNome || !Number.isFinite(item.porcoes) || item.porcoes < 1)) {
    throw new Error("Informe nome, data, refeição e pelo menos uma preparação com porções válidas.");
  }
  try {
    if (id) await updateDoc(doc(db, COLECOES.cardapios, id), payload);
    else await addDoc(collection(db, COLECOES.cardapios), { ...payload, createdAt: serverTimestamp(), createdBy: usuario.uid });
  } catch (erro) { throw new Error(`Não foi possível salvar o cardápio: ${mensagemErroFirebase(erro)}`); }
}
