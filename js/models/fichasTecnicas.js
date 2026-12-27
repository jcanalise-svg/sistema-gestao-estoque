import { addDoc, collection, deleteDoc, doc, getDocs, runTransaction, serverTimestamp, updateDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { COLECOES } from "../config.js";
import { mensagemErroFirebase } from "../utils/erros.js";
import { textoLimpo } from "../utils/sanitizar.js";

export async function listarFichasTecnicas() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.fichasTecnicas));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR", { sensitivity: "base" }));
  } catch (erro) { throw new Error(`Erro ao carregar fichas técnicas: ${mensagemErroFirebase(erro)}`); }
}

export async function salvarFichaTecnica(id, dados, usuario) {
  const agora = new Date().toISOString();
  const payload = normalizarFicha(dados, usuario);
  try {
    if (id) {
      const referencia = doc(db, COLECOES.fichasTecnicas, id);
      await runTransaction(db, async (transacao) => {
        const atual = await transacao.get(referencia);
        if (!atual.exists()) throw new Error("A ficha não existe mais.");
        const historico = Array.isArray(atual.data().historico) ? atual.data().historico : [];
        transacao.update(referencia, {
          ...payload,
          codigo: atual.data().codigo,
          dataElaboracao: atual.data().dataElaboracao || dados.dataElaboracao || agora.slice(0, 10),
          versao: Number(atual.data().versao || 1) + 1,
          historico: [...historico, { versao: Number(atual.data().versao || 1), alteradoEm: agora, alteradoPor: usuario.nome || usuario.email || "Usuário", resumo: "Ficha atualizada" }].slice(-100),
          updatedAt: serverTimestamp(), updatedBy: usuario.uid
        });
      });
      return id;
    }
    const referencia = doc(collection(db, COLECOES.fichasTecnicas));
    const codigo = `FTP-${agora.slice(0, 10).replaceAll("-", "")}-${referencia.id.slice(0, 6).toUpperCase()}`;
    await runTransaction(db, async (transacao) => {
      transacao.set(referencia, {
        ...payload, codigo, dataElaboracao: dados.dataElaboracao || agora.slice(0, 10),
        versao: 1, historico: [], createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        createdBy: usuario.uid, updatedBy: usuario.uid
      });
    });
    return referencia.id;
  } catch (erro) { throw new Error(`Não foi possível salvar a ficha: ${mensagemErroFirebase(erro)}`); }
}

export async function excluirFichaTecnica(id) {
  if (!id) throw new Error("Ficha técnica não identificada.");
  try {
    await deleteDoc(doc(db, COLECOES.fichasTecnicas, id));
  } catch (erro) {
    throw new Error(`Não foi possível excluir a ficha: ${mensagemErroFirebase(erro)}`);
  }
}

export async function salvarPlanejamento(planejamento, usuario) {
  try {
    const referencia = await addDoc(collection(db, COLECOES.planejamentosProducao), {
      fichaId: planejamento.fichaId,
      fichaNome: textoLimpo(planejamento.fichaNome, 120),
      porcoesDesejadas: planejamento.porcoesDesejadas,
      escala: planejamento.escala,
      ingredientes: planejamento.ingredientes.map((item) => ({
        alimentoId: item.alimentoId, alimentoNome: textoLimpo(item.alimentoNome, 120),
        unidade: textoLimpo(item.unidadeEstoque, 40), necessario: item.necessario,
        disponivel: item.disponivel, adquirir: item.adquirir
      })),
      status: "planejada", createdAt: serverTimestamp(), createdBy: usuario.uid,
      responsavelNome: textoLimpo(usuario.nome || usuario.email || "Usuário", 120)
    });
    return referencia.id;
  } catch (erro) { throw new Error(`Não foi possível salvar o planejamento: ${mensagemErroFirebase(erro)}`); }
}

export async function listarPlanejamentos() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.planejamentosProducao));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => millis(b.createdAt) - millis(a.createdAt));
  } catch (erro) { throw new Error(`Erro ao carregar planejamentos: ${mensagemErroFirebase(erro)}`); }
}

export async function excluirPlanejamento(id) {
  if (!id) throw new Error("Planejamento de produção não identificado.");
  try {
    await deleteDoc(doc(db, COLECOES.planejamentosProducao, id));
  } catch (erro) {
    throw new Error(`Não foi possível excluir o planejamento: ${mensagemErroFirebase(erro)}`);
  }
}

export async function listarProducoes() {
  try {
    const snapshot = await getDocs(collection(db, COLECOES.producoes));
    return snapshot.docs.map((item) => ({ id: item.id, ...item.data() }))
      .sort((a, b) => millis(b.createdAt) - millis(a.createdAt));
  } catch (erro) { throw new Error(`Erro ao carregar o histórico de produções: ${mensagemErroFirebase(erro)}`); }
}

export async function confirmarProducao(planejamento, consumos, lotes, perdas, usuario) {
  if (!Number.isFinite(Number(perdas.porcoesProduzidas)) || Number(perdas.porcoesProduzidas) < 0
    || !Number.isFinite(Number(perdas.perdas)) || Number(perdas.perdas) < 0
    || !Number.isFinite(Number(perdas.sobras)) || Number(perdas.sobras) < 0) {
    throw new Error("Informe porções produzidas, perdas e sobras válidas.");
  }
  const consumosPorAlimento = new Map();
  for (const item of consumos) {
    const quantidade = Number(item.quantidadeReal);
    if (!Number.isFinite(quantidade) || quantidade < 0) throw new Error("Informe quantidades reais válidas.");
    consumosPorAlimento.set(item.alimentoId, (consumosPorAlimento.get(item.alimentoId) || 0) + quantidade);
  }
  const lotesPorAlimento = new Map();
  for (const lote of lotes) {
    if (!lotesPorAlimento.has(lote.alimentoId)) lotesPorAlimento.set(lote.alimentoId, []);
    lotesPorAlimento.get(lote.alimentoId).push(lote);
  }
  const referenciaProducao = doc(collection(db, COLECOES.producoes));
  try {
    await runTransaction(db, async (transacao) => {
      const referencias = new Map();
      for (const alimentoId of consumosPorAlimento.keys()) {
        const candidatos = (lotesPorAlimento.get(alimentoId) || []).filter((lote) => Number(lote.quantidade || 0) > 0)
          .sort((a, b) => (a.validade || "9999").localeCompare(b.validade || "9999"));
        if (!candidatos.length && consumosPorAlimento.get(alimentoId) > 0) throw new Error("Não há lote disponível para um dos ingredientes.");
        referencias.set(alimentoId, candidatos.map((lote) => ({ lote, ref: doc(db, COLECOES.lotes, lote.id) })));
      }
      const snapshots = new Map();
      for (const itens of referencias.values()) for (const { lote, ref } of itens) snapshots.set(lote.id, { lote, snapshot: await transacao.get(ref), ref });
      const alocacoes = [];
      for (const [alimentoId, quantidade] of consumosPorAlimento) {
        let restante = quantidade;
        for (const { lote } of referencias.get(alimentoId) || []) {
          const registro = snapshots.get(lote.id);
          if (!registro?.snapshot.exists()) continue;
          const saldo = Number(registro.snapshot.data().quantidade || 0);
          const usada = Math.min(saldo, restante);
          if (usada > 0) alocacoes.push({ alimentoId, loteId: lote.id, ref: registro.ref, saldo, usada });
          restante -= usada;
          if (restante <= 1e-9) break;
        }
        if (restante > 1e-9) throw new Error("O saldo mudou ou é insuficiente. Atualize os lotes e refaça o planejamento.");
      }
      if (alocacoes.length > 8) throw new Error("Esta produção exige mais de oito lotes. Divida a confirmação em produções menores para manter a transação segura.");
      const movimentoRefs = alocacoes.map(() => doc(collection(db, COLECOES.movimentacoes)));
      alocacoes.forEach((item, indice) => {
        const depois = item.saldo - item.usada;
        transacao.update(item.ref, { quantidade: depois, ultimaMovimentacaoId: movimentoRefs[indice].id, updatedAt: serverTimestamp(), updatedBy: usuario.uid });
        transacao.set(movimentoRefs[indice], {
          loteId: item.loteId, alimentoId: item.alimentoId, tipo: "saida", quantidade: item.usada,
          quantidadeInformada: item.usada, quantidadeAntes: item.saldo, quantidadeDepois: depois,
          observacao: `Produção ${referenciaProducao.id}: ${textoLimpo(planejamento.fichaNome, 120)}`,
          responsavelUid: usuario.uid, responsavelNome: textoLimpo(usuario.nome || usuario.email || "Usuário", 120),
          createdAt: serverTimestamp()
        });
      });
      transacao.set(referenciaProducao, {
        planejamentoId: planejamento.id || "", fichaId: planejamento.fichaId,
        fichaNome: textoLimpo(planejamento.fichaNome, 120), porcoesPlanejadas: Number(planejamento.porcoesDesejadas),
        porcoesProduzidas: Number(perdas.porcoesProduzidas), perdas: Number(perdas.perdas || 0),
        sobras: Number(perdas.sobras || 0), consumos: consumos.map((item) => ({
          alimentoId: item.alimentoId, alimentoNome: textoLimpo(item.alimentoNome, 120),
          quantidadePlanejada: Number(item.quantidadePlanejada || 0), quantidadeReal: Number(item.quantidadeReal),
          diferenca: Number(item.quantidadeReal) - Number(item.quantidadePlanejada || 0), unidade: textoLimpo(item.unidade, 40)
        })),
        movimentoIds: movimentoRefs.map((item) => item.id), status: "concluida",
        createdAt: serverTimestamp(), createdBy: usuario.uid,
        responsavelNome: textoLimpo(usuario.nome || usuario.email || "Usuário", 120)
      });
      if (planejamento.id) transacao.update(doc(db, COLECOES.planejamentosProducao, planejamento.id), { status: "produzida", producaoId: referenciaProducao.id, updatedAt: serverTimestamp(), updatedBy: usuario.uid });
    });
    return referenciaProducao.id;
  } catch (erro) { throw new Error(`Não foi possível confirmar a produção: ${mensagemErroFirebase(erro)}`); }
}

function normalizarFicha(dados, usuario) {
  const nome = textoLimpo(dados.nome, 120);
  const ingredientes = (dados.ingredientes || []).map((item) => ({
    alimentoId: textoLimpo(item.alimentoId, 150), alimentoNome: textoLimpo(item.alimentoNome, 120),
    unidade: textoLimpo(item.unidade, 40), pesoBruto: Number(item.pesoBruto), pesoLiquido: Number(item.pesoLiquido),
    unidadePreco: textoLimpo(item.unidadePreco || item.unidade, 40), precoUnitario: Number(item.precoUnitario || 0),
    observacoes: textoLimpo(item.observacoes, 300),
    fcManual: item.fcManual == null || item.fcManual === "" ? null : Number(item.fcManual),
    fcyManual: item.fcyManual == null || item.fcyManual === "" ? null : Number(item.fcyManual),
    fcReferencia: normalizarSnapshotReferencia("fc", item.fcReferencia),
    icReferencia: normalizarSnapshotReferencia("ic", item.icReferencia),
    fcMedido: normalizarMedicao("fc", item.fcMedido),
    icMedido: normalizarMedicao("ic", item.icMedido),
    fcUtilizado: normalizarValorUtilizado(item.fcUtilizado),
    icUtilizado: normalizarValorUtilizado(item.icUtilizado)
  }));
  if (!nome || !textoLimpo(dados.categoria, 60) || !ingredientes.length || ingredientes.length > 100) throw new Error("Informe nome, categoria e pelo menos um ingrediente (máximo de 100).");
  if (ingredientes.some((item) => !item.alimentoId || !item.unidade || !Number.isFinite(item.pesoBruto) || item.pesoBruto < 0 || !Number.isFinite(item.pesoLiquido) || item.pesoLiquido < 0 || item.pesoLiquido > item.pesoBruto || !Number.isFinite(item.precoUnitario) || item.precoUnitario < 0 || [item.fcManual, item.fcyManual].some((valor) => valor !== null && (!Number.isFinite(valor) || valor <= 0 || valor > 1000000)))) throw new Error("Confira alimento, unidades, pesos bruto/líquido, preço e fatores FC/FCy dos ingredientes.");
  const porcoesPlanejadas = Number(dados.porcoesPlanejadas);
  if (!Number.isFinite(porcoesPlanejadas) || porcoesPlanejadas <= 0) throw new Error("O número de porções planejadas deve ser maior que zero.");
  const nutricional = Object.fromEntries(["energiaKcal", "carboidratos", "proteinas", "lipidios", "fibras", "sodio"].map((chave) => {
    const valor = dados.nutricional?.[chave];
    const numero = valor === "" || valor == null ? null : Number(valor);
    if (numero !== null && (!Number.isFinite(numero) || numero < 0)) throw new Error("Confira os valores nutricionais informados.");
    return [chave, numero];
  }));
  const nutricionalFonte = textoLimpo(dados.nutricionalFonte, 300);
  if (Object.values(nutricional).some((valor) => valor !== null) && !nutricionalFonte) throw new Error("Informe a origem dos dados nutricionais preenchidos.");
  return {
    nome, categoria: textoLimpo(dados.categoria, 60), descricao: textoLimpo(dados.descricao, 1200),
    porcoesPlanejadas, pesoPorcao: Number(dados.pesoPorcao || 0), pesoUnidade: textoLimpo(dados.pesoUnidade || "g", 10),
    rendimentoFinal: Number(dados.rendimentoFinal || 0), rendimentoUnidade: textoLimpo(dados.rendimentoUnidade || "g", 10),
    tempoPrePreparo: Number(dados.tempoPrePreparo || 0), tempoPreparo: Number(dados.tempoPreparo || 0),
    equipamentos: textoLimpo(dados.equipamentos, 1000), responsavelTecnico: textoLimpo(dados.responsavelTecnico || usuario.nome || "", 120),
    status: dados.status === "inativa" ? "inativa" : "ativa", ingredientes,
    modoPreparo: textoLimpo(dados.modoPreparo, 5000), orientacoes: textoLimpo(dados.orientacoes, 1500),
    nutricional,
    nutricionalFonte
  };
}

function normalizarSnapshotReferencia(tipo, referencia) {
  if (!referencia || typeof referencia !== "object") return null;
  const snapshot = {
    id: textoLimpo(referencia.id, 150), nome: textoLimpo(referencia.nome, 120),
    categoria: textoLimpo(referencia.categoria, 80), metodo: textoLimpo(referencia.metodo, 240)
  };
  if (tipo === "fc") return { ...snapshot, valor: Number(referencia.fatorCorrecao) };
  return { ...snapshot, valor: Number(referencia.indiceCoccao) };
}

function normalizarMedicao(tipo, medicao) {
  if (!medicao || typeof medicao !== "object") return null;
  return tipo === "fc"
    ? { pesoBruto: Number(medicao.pesoBruto), pesoLiquido: Number(medicao.pesoLiquido), valor: Number(medicao.valor) }
    : { pesoAntes: Number(medicao.pesoAntes), pesoDepois: Number(medicao.pesoDepois), valor: Number(medicao.valor) };
}

function normalizarValorUtilizado(valor) {
  const origem = ["ficha", "referencia", "medicao"].includes(valor?.origem) ? valor.origem : "ficha";
  const resultado = { origem };
  const numero = Number(valor?.valor);
  if (Number.isFinite(numero) && numero > 0) resultado.valor = numero;
  if (origem === "referencia" && valor?.referenciaId) resultado.referenciaId = textoLimpo(valor.referenciaId, 150);
  return resultado;
}

function millis(valor) { return valor?.toMillis ? valor.toMillis() : Date.parse(valor || 0) || 0; }
