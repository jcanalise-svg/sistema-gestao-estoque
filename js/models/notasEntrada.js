import { collection, doc, getDocs, query, runTransaction, serverTimestamp, setDoc, where } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { COLECOES } from "../config.js";
import { mensagemErroFirebase } from "../utils/erros.js";
import { textoLimpo } from "../utils/sanitizar.js";
import { dataValida } from "../utils/validacao.js";
import { calcularConferencia, normalizarItensNota } from "../utils/conferencia.js";
import { dataParaInput } from "../utils/datas.js";
import { listarAlimentos } from "./alimentos.js";

export async function listarNotasEntrada() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.notasEntrada));
    return snapshot.docs.map((registro) => ({ id: registro.id, ...registro.data() }));
  } catch (erro) {
    throw new Error(`Erro ao carregar notas de entrada: ${mensagemErroFirebase(erro)}`);
  }
}

export async function listarConferenciasNota(notaId) {
  try {
    const consulta = query(collection(db, COLECOES.recebimentos), where("notaId", "==", notaId));
    const snapshot = await getDocs(consulta);
    return snapshot.docs.map((registro) => ({ id: registro.id, ...registro.data() }))
      .sort((a, b) => dataMillis(b.createdAt) - dataMillis(a.createdAt));
  } catch (erro) {
    throw new Error(`Erro ao carregar o histórico de conferências: ${mensagemErroFirebase(erro)}`);
  }
}

export async function criarNotaEntrada(dados, itens, usuario) {
  try {
    const numeroNota = textoLimpo(dados.numeroNota, 80);
    if (!numeroNota) throw new Error("Informe o número da nota.");
    if (dados.dataNota && !dataValida(dados.dataNota)) throw new Error("Informe uma data válida para a nota.");
    const itensNormalizados = normalizarItensNota(itens).map((item) => ({
      ...item,
      alimentoNome: textoLimpo(item.alimentoNome, 120) || "Alimento"
    }));
    const alimentosCadastrados = new Set((await listarAlimentos()).map((alimento) => alimento.id));
    if (itensNormalizados.some((item) => !alimentosCadastrados.has(item.alimentoId))) {
      throw new Error("A nota só pode incluir produtos cadastrados em Alimentos.");
    }
    const nota = {
      numeroNota,
      fornecedor: textoLimpo(dados.fornecedor, 120),
      dataNota: dados.dataNota,
      observacao: textoLimpo(dados.observacao, 500),
      observacaoFechamento: "",
      itens: itensNormalizados,
      conferenciasCount: 0,
      ultimaConferenciaId: "",
      status: "aguardando",
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      createdBy: usuario.uid,
      updatedBy: usuario.uid
    };
    const referencia = doc(collection(db, COLECOES.notasEntrada));
    await setDoc(referencia, nota);
    return referencia.id;
  } catch (erro) {
    throw new Error(`Não foi possível registrar a nota: ${mensagemErroFirebase(erro)}`);
  }
}

export async function registrarConferencia(id, linhas, usuario, conferenciasCountEsperada) {
  try {
    for (const linha of linhas) {
      if ((linha.validade && !dataValida(linha.validade)) || (linha.dataFabricacao && !dataValida(linha.dataFabricacao))) {
        throw new Error("Confira as datas de validade e fabricação.");
      }
    }
    const notaRef = doc(db, COLECOES.notasEntrada, id);
    const conferenciaRef = doc(collection(db, COLECOES.recebimentos));
    const loteRefs = linhas.map(() => doc(collection(db, COLECOES.lotes)));
    const movimentoRefs = linhas.map(() => doc(collection(db, COLECOES.movimentacoes)));
    return await runTransaction(db, async (transacao) => {
      const snapshot = await transacao.get(notaRef);
      if (!snapshot.exists()) throw new Error("A nota não foi encontrada. Atualize a tela.");
      const nota = snapshot.data();
      if (Number(nota.conferenciasCount || 0) !== Number(conferenciasCountEsperada)) {
        throw new Error("A nota foi atualizada em outra sessão. Feche e abra a conferência novamente.");
      }
      const resultado = calcularConferencia(nota, linhas, "", usuario);
      resultado.conferencia.observacao = textoLimpo(linhas.map((linha) => linha.observacao).filter(Boolean).join("; "), 300);
      transacao.set(conferenciaRef, {
        notaId: id,
        ...resultado.conferencia,
        createdAt: serverTimestamp()
      });
      const dataEntrada = dataParaInput(new Date());
      resultado.conferencia.itens.forEach((item, indice) => {
        if (item.quantidadeAceita <= 0) return;
        const loteRef = loteRefs[indice];
        const movimentoRef = movimentoRefs[indice];
        transacao.set(loteRef, {
          alimentoId: item.alimentoId,
          ultimaMovimentacaoId: movimentoRef.id,
          notaId: id,
          recebimentoId: conferenciaRef.id,
          conferenciaItemIndice: item.itemIndice,
          lote: item.lote,
          validade: item.validade,
          dataFabricacao: item.dataFabricacao,
          quantidade: item.quantidadeAceita,
          fornecedor: textoLimpo(nota.fornecedor, 120),
          dataEntrada,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          createdBy: usuario.uid,
          updatedBy: usuario.uid
        });
        transacao.set(movimentoRef, {
          loteId: loteRef.id,
          alimentoId: item.alimentoId,
          notaId: id,
          recebimentoId: conferenciaRef.id,
          conferenciaItemIndice: item.itemIndice,
          tipo: "entrada",
          quantidade: item.quantidadeAceita,
          quantidadeInformada: item.quantidadeAceita,
          quantidadeAntes: 0,
          quantidadeDepois: item.quantidadeAceita,
          observacao: textoLimpo(`Conferência da nota ${nota.numeroNota} · ${item.alimentoNome}`, 300),
          responsavelUid: usuario.uid,
          responsavelNome: textoLimpo(usuario.nome || usuario.email || "Usuário", 120),
          createdAt: serverTimestamp()
        });
      });
      transacao.update(notaRef, {
        itens: resultado.itens,
        conferenciasCount: Number(nota.conferenciasCount || 0) + 1,
        ultimaConferenciaId: conferenciaRef.id,
        status: resultado.status,
        observacaoFechamento: textoLimpo(nota.observacaoFechamento || "", 300),
        updatedAt: serverTimestamp(),
        updatedBy: usuario.uid
      });
      return { status: resultado.status, lotesCriados: resultado.conferencia.itens.filter((item) => item.quantidadeAceita > 0).length };
    });
  } catch (erro) {
    throw new Error(`Não foi possível registrar a conferência: ${mensagemErroFirebase(erro)}`);
  }
}

export async function concluirNotaEntrada(id, motivo, usuario) {
  try {
    const referencia = doc(db, COLECOES.notasEntrada, id);
    await runTransaction(db, async (transacao) => {
      const snapshot = await transacao.get(referencia);
      if (!snapshot.exists()) throw new Error("A nota não foi encontrada. Atualize a tela.");
      if (snapshot.data().status === "concluida") throw new Error("Esta nota já foi concluída.");
      transacao.update(referencia, {
        status: "concluida",
        observacaoFechamento: textoLimpo(motivo, 300),
        updatedAt: serverTimestamp(),
        updatedBy: usuario.uid
      });
    });
  } catch (erro) {
    throw new Error(`Não foi possível concluir a nota: ${mensagemErroFirebase(erro)}`);
  }
}

function dataMillis(valor) {
  if (valor?.toMillis) return valor.toMillis();
  const data = valor?.toDate ? valor.toDate() : new Date(valor || 0);
  return data.getTime() || 0;
}
