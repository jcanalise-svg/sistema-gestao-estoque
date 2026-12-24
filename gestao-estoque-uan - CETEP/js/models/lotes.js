/* Criação de lotes e movimentações de saldo com transações atômicas. */
import { collection, doc, getDocs, runTransaction, serverTimestamp, updateDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { mensagemErroFirebase } from "../utils/erros.js";
import { COLECOES } from "../config.js";
import { textoLimpo } from "../utils/sanitizar.js";
import { calcularNovoSaldo } from "../utils/estoque.js";
import { dataValida } from "../utils/validacao.js";

export async function listarLotes() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.lotes));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
  } catch (erro) {
    throw new Error(`Erro ao carregar lotes: ${mensagemErroFirebase(erro)}`);
  }
}

export async function criarLote(dados, usuario) {
  try {
    const quantidadeInicial = Number(dados.quantidade);
    if (!dados.alimentoId || (dados.validade && !dataValida(dados.validade)) || (dados.dataFabricacao && !dataValida(dados.dataFabricacao)) || (dados.dataEntrada && !dataValida(dados.dataEntrada)) || !Number.isFinite(quantidadeInicial) || quantidadeInicial < 0) {
      throw new Error("Selecione o alimento, informe um saldo inicial igual ou maior que zero e confira as datas preenchidas.");
    }
    const loteRef = doc(collection(db, COLECOES.lotes));
    const movimentoRef = doc(collection(db, COLECOES.movimentacoes));
    await runTransaction(db, async (transacao) => {
      const lote = {
        alimentoId: dados.alimentoId,
        lote: textoLimpo(dados.lote, 80),
        validade: dados.validade,
        dataFabricacao: dados.dataFabricacao || "",
        quantidade: quantidadeInicial,
        fornecedor: textoLimpo(dados.fornecedor, 120),
        dataEntrada: dados.dataEntrada,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        createdBy: usuario.uid
      };
      // O saldo inicial já nasce no lote; esta é a única movimentação que o registra.
      if (quantidadeInicial > 0) {
        lote.ultimaMovimentacaoId = movimentoRef.id;
        transacao.set(movimentoRef, {
          loteId: loteRef.id,
          alimentoId: dados.alimentoId,
          tipo: "entrada",
          origem: "saldo inicial",
          quantidade: quantidadeInicial,
          quantidadeAntes: 0,
          quantidadeDepois: quantidadeInicial,
          observacao: "Registro do saldo inicial do lote.",
          responsavelUid: usuario.uid,
          responsavelNome: usuario.nome || usuario.email || "Usuário",
          createdAt: serverTimestamp()
        });
      }
      transacao.set(loteRef, lote);
    });
    return loteRef.id;
  } catch (erro) {
    throw new Error(`Não foi possível cadastrar o lote: ${mensagemErroFirebase(erro)}`);
  }
}

export async function atualizarDadosLote(id,dados,usuario) {
  if((dados.validade&&!dataValida(dados.validade))||(dados.dataFabricacao&&!dataValida(dados.dataFabricacao))||(dados.dataEntrada&&!dataValida(dados.dataEntrada))) throw new Error("Confira as datas preenchidas.");
  await updateDoc(doc(db,COLECOES.lotes,id),{lote:textoLimpo(dados.lote,80),validade:dados.validade||"",dataFabricacao:dados.dataFabricacao||"",dataEntrada:dados.dataEntrada||"",fornecedor:textoLimpo(dados.fornecedor,120),updatedAt:serverTimestamp(),updatedBy:usuario.uid});
}

export async function registrarMovimentacao(dados, usuario) {
  try {
    const quantidade = Number(dados.quantidade);
    const loteRef = doc(db, COLECOES.lotes, dados.loteId);
    const movimentoRef = doc(collection(db, COLECOES.movimentacoes));
    await runTransaction(db, async (transacao) => {
      const snapshot = await transacao.get(loteRef);
      if (!snapshot.exists()) throw new Error("O lote selecionado não existe mais.");
      const lote = snapshot.data();
      const antes = Number(lote.quantidade || 0);
      const depois = calcularNovoSaldo(antes, dados.tipo, quantidade);
      const quantidadeMovimentada = dados.tipo === "ajuste" ? Math.abs(depois - antes) : quantidade;
      transacao.update(loteRef, { quantidade: depois, ultimaMovimentacaoId: movimentoRef.id, updatedAt: serverTimestamp(), updatedBy: usuario.uid });
      transacao.set(movimentoRef, {
        loteId: dados.loteId,
        alimentoId: lote.alimentoId,
        tipo: dados.tipo,
        quantidade: quantidadeMovimentada,
        quantidadeInformada: quantidade,
        quantidadeAntes: antes,
        quantidadeDepois: depois,
        observacao: textoLimpo(dados.observacao, 300),
        responsavelUid: usuario.uid,
        responsavelNome: usuario.nome || usuario.email || "Usuário",
        createdAt: serverTimestamp()
      });
    });
    return movimentoRef.id;
  } catch (erro) {
    throw new Error(`Não foi possível registrar a movimentação: ${mensagemErroFirebase(erro)}`);
  }
}

export async function listarMovimentacoes() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.movimentacoes));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }));
  } catch (erro) {
    throw new Error(`Erro ao carregar movimentações: ${mensagemErroFirebase(erro)}`);
  }
}

export async function excluirMovimentacao(id, usuario) {
  const lista=await listarMovimentacoes(); const item=lista.find(m=>m.id===id);
  if(!item || item.origem==="saldo inicial") throw new Error("O saldo inicial não pode ser excluído por esta tela.");
  if(lista.some(m=>m.id!==id&&m.loteId===item.loteId&&dataMillis(m.createdAt)>=dataMillis(item.createdAt))) throw new Error("Só é possível excluir a movimentação mais recente deste lote.");
  const anterior = lista.filter((movimento) => movimento.id !== id && movimento.loteId === item.loteId)
    .sort((a, b) => dataMillis(b.createdAt) - dataMillis(a.createdAt))[0];
  const loteRef=doc(db,COLECOES.lotes,item.loteId), movRef=doc(db,COLECOES.movimentacoes,id);
  await runTransaction(db,async(tx)=>{const [ls,ms]=await Promise.all([tx.get(loteRef),tx.get(movRef)]);if(!ls.exists()||!ms.exists()||Number(ls.data().quantidade)!==Number(item.quantidadeDepois))throw new Error("O saldo mudou. Atualize a tela e tente novamente.");tx.update(loteRef,{quantidade:item.quantidadeAntes,ultimaMovimentacaoId:anterior?.id||"",updatedAt:serverTimestamp(),updatedBy:usuario.uid});tx.delete(movRef);});
}

export async function atualizarMovimentacao(id, quantidadeInput, observacao, usuario) {
  const lista=await listarMovimentacoes(); const item=lista.find(m=>m.id===id);
  if(!item || item.origem==="saldo inicial") throw new Error("O saldo inicial não pode ser alterado por esta tela.");
  if(lista.some(m=>m.id!==id&&m.loteId===item.loteId&&dataMillis(m.createdAt)>=dataMillis(item.createdAt))) throw new Error("Só é possível alterar a movimentação mais recente deste lote.");
  const q=Number(quantidadeInput);if(!Number.isFinite(q)||q<0||(item.tipo!=="ajuste"&&q<=0))throw new Error("Informe uma quantidade válida.");
  let depois=item.tipo==="entrada"?Number(item.quantidadeAntes)+q:item.tipo==="saida"?Number(item.quantidadeAntes)-q:q;
  if(depois<0)throw new Error("A saída não pode deixar o saldo negativo.");
  const movimentoRef=doc(db,COLECOES.movimentacoes,id),loteRef=doc(db,COLECOES.lotes,item.loteId);
  await runTransaction(db,async(tx)=>{const [ls,ms]=await Promise.all([tx.get(loteRef),tx.get(movimentoRef)]);if(!ls.exists()||!ms.exists()||Number(ls.data().quantidade)!==Number(item.quantidadeDepois))throw new Error("O saldo mudou. Atualize a tela e tente novamente.");tx.update(loteRef,{quantidade:depois,ultimaMovimentacaoId:id,updatedAt:serverTimestamp(),updatedBy:usuario.uid});tx.update(movimentoRef,{quantidade:item.tipo==="ajuste"?Math.abs(depois-Number(item.quantidadeAntes)):q,quantidadeInformada:q,quantidadeDepois:depois,observacao:textoLimpo(observacao,300),updatedAt:serverTimestamp(),updatedBy:usuario.uid});});
}

function dataMillis(valor) {
  if (valor?.toMillis) return valor.toMillis();
  const data = valor?.toDate ? valor.toDate() : new Date(valor || 0);
  return data.getTime() || 0;
}

