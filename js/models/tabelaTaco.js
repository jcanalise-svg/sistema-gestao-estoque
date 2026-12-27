import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc, writeBatch } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { COLECOES } from "../config.js";
import { mensagemErroFirebase } from "../utils/erros.js";
import { FONTE_TACO } from "../utils/tabelaTaco.js";

export async function listarAlimentosTaco() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.tabelaTaco));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => Number(a.codigo) - Number(b.codigo));
  } catch (erro) {
    throw new Error(`Não foi possível consultar a Tabela TACO: ${mensagemErroFirebase(erro)}`);
  }
}

export async function importarDadosTaco(registros, usuario) {
  if (!usuario?.uid) throw new Error("Sessão de usuário não identificada.");
  if (!registros.length) return { importados: 0, atualizados: 0 };
  try {
    const existentesSnapshot = await getDocs(collection(db, COLECOES.tabelaTaco));
    const existentes = new Set(existentesSnapshot.docs.map((item) => item.data().codigo));
    let importados = 0;
    let atualizados = 0;
    const operacoes = registros.map((registro) => {
      const id = `taco-${registro.codigo}`;
      const atualizar = existentes.has(registro.codigo);
      if (atualizar) atualizados += 1;
      else importados += 1;
      const dados = {
        codigo: registro.codigo,
        grupo: registro.grupo,
        nome: registro.nome,
        nutrientes: registro.nutrientes,
        fonte: FONTE_TACO,
        updatedAt: serverTimestamp(),
        updatedBy: usuario.uid
      };
      if (!atualizar) {
        dados.createdAt = serverTimestamp();
        dados.createdBy = usuario.uid;
      }
      return { id, dados, atualizar };
    });

    for (let inicio = 0; inicio < operacoes.length; inicio += 400) {
      const lote = writeBatch(db);
      for (const item of operacoes.slice(inicio, inicio + 400)) {
        const referencia = doc(db, COLECOES.tabelaTaco, item.id);
        if (item.atualizar) lote.update(referencia, item.dados);
        else lote.set(referencia, item.dados);
      }
      await lote.commit();
    }
    return { importados, atualizados };
  } catch (erro) {
    throw new Error(`Não foi possível importar a Tabela TACO: ${mensagemErroFirebase(erro)}`);
  }
}

export async function listarAssociacoesTaco() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.associacoesTaco));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
  } catch (erro) {
    throw new Error(`Não foi possível carregar as associações da TACO: ${mensagemErroFirebase(erro)}`);
  }
}

export async function associarAlimentoTaco(tacoId, alimentoId, usuario) {
  if (!tacoId || !alimentoId || !usuario?.uid) throw new Error("Selecione um alimento e uma referência válidos.");
  try {
    await setDoc(doc(db, COLECOES.associacoesTaco, tacoId), {
      tacoId,
      alimentoId,
      updatedAt: serverTimestamp(),
      updatedBy: usuario.uid
    }, { merge: true });
  } catch (erro) {
    throw new Error(`Não foi possível associar o alimento à TACO: ${mensagemErroFirebase(erro)}`);
  }
}

export async function desassociarAlimentoTaco(tacoId) {
  if (!tacoId) throw new Error("Referência TACO não identificada.");
  try {
    await deleteDoc(doc(db, COLECOES.associacoesTaco, tacoId));
  } catch (erro) {
    throw new Error(`Não foi possível remover o vínculo com a TACO: ${mensagemErroFirebase(erro)}`);
  }
}
