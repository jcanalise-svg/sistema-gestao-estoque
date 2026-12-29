import { collection, getDocs } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { COLECOES } from "../config.js";
import { compararAlfabeticamente } from "../utils/ordenacao.js";
import { mensagemErroFirebase } from "../utils/erros.js";

export async function listarEquipeDesenvolvedora() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.desenvolvedores));
    return snapshot.docs
      .map((registro) => ({ id: registro.id, nome: registro.data().nome || "", funcao: registro.data().funcao || "" }))
      .sort((a, b) => compararAlfabeticamente(a.nome, b.nome));
  } catch (erro) {
    throw new Error(`Não foi possível carregar a equipe desenvolvedora: ${mensagemErroFirebase(erro)}`);
  }
}
