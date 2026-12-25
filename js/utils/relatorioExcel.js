import { DIAS_ALERTA_VENCIMENTO } from "../config.js";
import { diasAte } from "./datas.js";
import { formatarDataHora } from "./formatacao.js";

export async function exportarRelatorioExcel(tipo, dados) {
  const XLSX = await import("../vendor/xlsx.mjs");
  const titulo = tituloDoRelatorio();
  const abas = montarAbas(XLSX, titulo, dados);
  const workbook = XLSX.utils.book_new();

  if (tipo === "completo") {
    for (const nome of ["Resumo", "Controle de estoque", "Validade", "Estoque baixo", "Movimentações"]) {
      XLSX.utils.book_append_sheet(workbook, abas[nome], nome);
    }
  } else {
    const nomeAba = { controle: "Controle de estoque", validade: "Validade", baixo: "Estoque baixo", movimentos: "Movimentações" }[tipo];
    if (!nomeAba) throw new Error("Tipo de relatório desconhecido.");
    XLSX.utils.book_append_sheet(workbook, abas[nomeAba], nomeAba);
  }

  const data = new Date().toISOString().slice(0, 10);
  const nomeArquivo = tipo === "completo" ? `relatorio-completo-${data}.xlsx` : `relatorio-${tipo}-${data}.xlsx`;
  XLSX.writeFile(workbook, nomeArquivo, { bookType: "xlsx", compression: true });
}

function montarAbas(XLSX, titulo, dados) {
  const estoque = criarAba(XLSX, titulo, "Posição de estoque por produto e lote", [
    "Produto", "Un.", "Lote", "Data de Fabricação", "Data de Validade", "Estoque Inicial", "Saldo Atual", "Categoria", "Fornecedor", "Data de Entrada", "Estoque Mínimo", "Situação"
  ], dados.lotes.map((lote) => {
    const alimento = dados.mapa.get(lote.alimentoId) || {};
    const inicial = movimentoInicial(dados.movimentosPorLote.get(lote.id) || []);
    return [alimento.nome || "Alimento removido", alimento.unidade || "", lote.lote || "", lote.dataFabricacao || "", lote.validade || "", inicial, Number(lote.quantidade || 0), alimento.categoria || "", lote.fornecedor || "", lote.dataEntrada || "", Number(alimento.estoqueMinimo || 0), statusDoLote(lote)];
  }), [26, 12, 18, 20, 20, 16, 14, 23, 25, 18, 16, 22], [3, 4, 9]);

  const validade = criarAba(XLSX, titulo, `Lotes vencidos ou com vencimento nos próximos ${DIAS_ALERTA_VENCIMENTO} dias`, [
    "Produto", "Un.", "Lote", "Data de Fabricação", "Data de Validade", "Saldo Atual", "Fornecedor", "Dias até vencer", "Situação"
  ], dados.validade.map((lote) => {
    const alimento = dados.mapa.get(lote.alimentoId) || {};
    return [alimento.nome || "Alimento removido", alimento.unidade || "", lote.lote || "", lote.dataFabricacao || "", lote.validade || "", Number(lote.quantidade || 0), lote.fornecedor || "", diasAte(lote.validade), statusDoLote(lote)];
  }), [26, 12, 18, 20, 20, 14, 25, 17, 22], [3, 4]);

  const baixo = criarAba(XLSX, titulo, "Produtos com saldo igual ou inferior ao estoque mínimo", [
    "Produto", "Categoria", "Un.", "Saldo Atual", "Estoque Mínimo", "Falta para o mínimo"
  ], dados.baixo.map((alimento) => {
    const atual = Number(dados.saldo.get(alimento.id) || 0);
    const minimo = Number(alimento.estoqueMinimo || 0);
    return [alimento.nome, alimento.categoria || "", alimento.unidade || "", atual, minimo, Math.max(0, minimo - atual)];
  }), [28, 24, 12, 16, 18, 22]);

  const movimentosFiltrados = dados.movimentosOrdenados(dados.filtrados());
  const movimentos = criarAba(XLSX, titulo, periodoDoRelatorio(), [
    "Data / hora", "Tipo", "Produto", "Un.", "Lote", "Quantidade movimentada", "Saldo anterior", "Saldo posterior", "Responsável", "Observação"
  ], movimentosFiltrados.map((item) => {
    const lote = dados.lotes.find((registro) => registro.id === item.loteId);
    const alimento = dados.mapa.get(item.alimentoId) || {};
    return [formatarDataHora(item.createdAt), item.tipo || "", alimento.nome || "Alimento removido", alimento.unidade || "", lote?.lote || "", Number(item.quantidade || 0), Number(item.quantidadeAntes || 0), Number(item.quantidadeDepois || 0), item.responsavelNome || "", item.observacao || item.origem || ""];
  }), [22, 16, 26, 12, 18, 23, 17, 17, 26, 42]);

  const resumo = criarAba(XLSX, titulo, `Gerado em ${formatarDataHora(new Date())}`, ["Indicador", "Quantidade"], [
    ["Produtos cadastrados", dados.alimentos.length],
    ["Lotes cadastrados", dados.lotes.length],
    ["Lotes vencidos", dados.lotes.filter((lote) => Number(lote.quantidade || 0) > 0 && diasAte(lote.validade) < 0).length],
    ["Lotes a vencer", dados.lotes.filter((lote) => Number(lote.quantidade || 0) > 0 && diasAte(lote.validade) >= 0 && diasAte(lote.validade) <= DIAS_ALERTA_VENCIMENTO).length],
    ["Produtos com estoque baixo", dados.baixo.length]
  ], [38, 18]);

  return { Resumo: resumo, "Controle de estoque": estoque, Validade: validade, "Estoque baixo": baixo, "Movimentações": movimentos };
}

function criarAba(XLSX, titulo, subtitulo, cabecalhos, linhas, larguras = [], colunasData = []) {
  const dados = [[titulo], [subtitulo], [], cabecalhos, ...linhas];
  const planilha = XLSX.utils.aoa_to_sheet(dados);
  const ultimaColuna = cabecalhos.length - 1;
  planilha["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: ultimaColuna } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: ultimaColuna } }
  ];
  planilha["!cols"] = larguras.map((wch) => ({ wch }));
  planilha["!rows"] = [{ hpt: 28 }, { hpt: 20 }, { hpt: 8 }, { hpt: 26 }];
  planilha["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 3, c: 0 }, e: { r: Math.max(3, dados.length - 1), c: ultimaColuna } }) };
  colunasData.forEach((coluna) => {
    for (let linha = 4; linha < dados.length; linha += 1) {
      const endereco = XLSX.utils.encode_cell({ r: linha, c: coluna });
      const iso = planilha[endereco]?.v;
      if (typeof iso !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
      const [ano, mes, dia] = iso.split("-").map(Number);
      planilha[endereco] = { t: "n", v: (Date.UTC(ano, mes - 1, dia) - Date.UTC(1899, 11, 30)) / 86400000, z: "dd/mm/yyyy" };
    }
  });
  return planilha;
}

function movimentoInicial(movimentos) {
  const entradaInicial = movimentos.find((item) => item.origem === "saldo inicial" || item.notaId || (item.tipo === "entrada" && Number(item.quantidadeAntes || 0) === 0));
  return Number(entradaInicial?.quantidadeDepois ?? entradaInicial?.quantidade ?? 0);
}

function statusDoLote(lote) {
  if (Number(lote.quantidade || 0) <= 0) return "Sem saldo";
  const dias = diasAte(lote.validade);
  if (dias === null) return "Validade não informada";
  if (dias < 0) return "Vencido";
  if (dias === 0) return "Vence hoje";
  if (dias <= DIAS_ALERTA_VENCIMENTO) return `Vence em ${dias} dia(s)`;
  return "Em dia";
}

function agruparMovimentosPorLote(movimentos) {
  const mapa = new Map();
  [...movimentos].sort((a, b) => millis(a.createdAt) - millis(b.createdAt)).forEach((item) => {
    if (!item.loteId) return;
    if (!mapa.has(item.loteId)) mapa.set(item.loteId, []);
    mapa.get(item.loteId).push(item);
  });
  return mapa;
}

function millis(valor) {
  if (valor?.toMillis) return valor.toMillis();
  const data = valor?.toDate ? valor.toDate() : new Date(valor || 0);
  return data.getTime() || 0;
}

function tituloDoRelatorio() {
  const mes = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric" }).format(new Date()).toLocaleUpperCase("pt-BR");
  return `CONTROLE DE ESTOQUE - ${mes}`;
}

function periodoDoRelatorio() {
  const inicio = document.querySelector("#rel-inicio")?.value;
  const fim = document.querySelector("#rel-fim")?.value;
  const mostrar = (iso) => iso ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : "sem limite";
  return inicio || fim ? `Período: ${mostrar(inicio)} a ${mostrar(fim)}` : "Movimentações de todos os períodos";
}
