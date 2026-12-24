/* Relatórios de validade, estoque baixo e movimentações por período. */
import { listarAlimentos } from "../models/alimentos.js";
import { listarLotes, listarMovimentacoes } from "../models/lotes.js";
import { DIAS_ALERTA_VENCIMENTO } from "../config.js";
import { diasAte, paraData, dataParaInput } from "../utils/datas.js";
import { formatarDataHora, formatarQuantidade } from "../utils/formatacao.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { compararAlfabeticamente, ordenarAlfabeticamente } from "../utils/ordenacao.js";
import { temPermissao } from "../utils/permissoes.js";
import { gerarConteudoCsv } from "../utils/csv.js";

export async function renderizar(container, contexto) {
  container.innerHTML = '<div class="page-loading">Gerando relatórios...</div>';
  try {
    const podeExportar = temPermissao(contexto.perfil, "relatorios_export");
    const [alimentos, lotes, movimentos] = await Promise.all([listarAlimentos(), listarLotes(), listarMovimentacoes()]);
    const mapa = new Map(alimentos.map((item) => [item.id, item]));
    const saldo = new Map(); lotes.forEach((item) => saldo.set(item.alimentoId, (saldo.get(item.alimentoId) || 0) + Number(item.quantidade || 0)));
    const validade = lotes.filter((item) => { const dias = diasAte(item.validade); return Number(item.quantidade || 0) > 0 && dias !== null && dias <= DIAS_ALERTA_VENCIMENTO; });
    const baixo = alimentos.filter((item) => (saldo.get(item.id) || 0) <= Number(item.estoqueMinimo || 0));
    const validadeOrdenada = [...validade].sort((a, b) => compararAlfabeticamente(mapa.get(a.alimentoId)?.nome, mapa.get(b.alimentoId)?.nome) || compararAlfabeticamente(a.lote, b.lote));
    const baixoOrdenado = ordenarAlfabeticamente(baixo, (item) => item.nome);
    const movimentosOrdenados = (lista) => [...lista].sort((a, b) => compararAlfabeticamente(mapa.get(a.alimentoId)?.nome, mapa.get(b.alimentoId)?.nome) || compararAlfabeticamente(a.tipo, b.tipo) || compararAlfabeticamente(a.responsavelNome, b.responsavelNome));
    container.innerHTML = `<section class="page-toolbar"><div><h2>Relatórios</h2><p>Exporte os dados para acompanhamento e auditoria.</p></div>${podeExportar ? '<button class="button button-secondary" id="imprimir-relatorios">Imprimir página</button>' : ""}</section>
      <section class="report-grid">
        <article class="panel report-card"><div class="panel-heading"><div><h3>Itens a vencer / vencidos</h3><p>Lotes com vencimento em até ${DIAS_ALERTA_VENCIMENTO} dias ou já vencidos.</p></div>${podeExportar ? '<button class="button button-small button-secondary" data-csv="validade">CSV</button>' : ""}</div><div id="report-validade">${renderTabela(["Alimento", "Lote", "Validade", "Saldo"], validadeOrdenada.map((item) => [mapa.get(item.alimentoId)?.nome || "Alimento removido", item.lote, item.validade, `${formatarQuantidade(item.quantidade)} ${mapa.get(item.alimentoId)?.unidade || ""}`]))}</div></article>
        <article class="panel report-card"><div class="panel-heading"><div><h3>Estoque baixo</h3><p>Saldo igual ou inferior ao estoque mínimo.</p></div>${podeExportar ? '<button class="button button-small button-secondary" data-csv="baixo">CSV</button>' : ""}</div><div id="report-baixo">${renderTabela(["Alimento", "Saldo", "Mínimo"], baixoOrdenado.map((item) => [item.nome, `${formatarQuantidade(saldo.get(item.id) || 0)} ${item.unidade}`, `${formatarQuantidade(item.estoqueMinimo)} ${item.unidade}`]))}</div></article>
        <article class="panel report-card report-wide"><div class="panel-heading"><div><h3>Movimentações por período</h3><p>Selecione as datas para filtrar o histórico.</p></div>${podeExportar ? '<button class="button button-small button-secondary" data-csv="movimentos">CSV</button>' : ""}</div><div class="filter-row filter-wrap"><div class="filter-date"><label for="rel-inicio">De</label><input id="rel-inicio" type="date"></div><div class="filter-date"><label for="rel-fim">Até</label><input id="rel-fim" type="date"></div></div><div id="report-movimentos">${renderTabela(["Data / hora", "Tipo", "Alimento", "Quantidade", "Responsável"], movimentosOrdenados(movimentos).map((item) => [formatarDataHora(item.createdAt), item.tipo, mapa.get(item.alimentoId)?.nome || "Alimento removido", formatarQuantidade(item.quantidade), item.responsavelNome || "—"]))}</div></article>
      </section>`;
    const filtrados = () => { const inicio = container.querySelector("#rel-inicio").value; const fim = container.querySelector("#rel-fim").value; return movimentos.filter((item) => { const data = paraData(item.createdAt); if (!data) return false; const dia = dataParaInput(data); return (!inicio || dia >= inicio) && (!fim || dia <= fim); }); };
    const atualizarMovimentos = () => { const lista = movimentosOrdenados(filtrados()); container.querySelector("#report-movimentos").innerHTML = renderTabela(["Data / hora", "Tipo", "Alimento", "Quantidade", "Responsável"], lista.map((item) => [formatarDataHora(item.createdAt), item.tipo, mapa.get(item.alimentoId)?.nome || "Alimento removido", formatarQuantidade(item.quantidade), item.responsavelNome || "—"])); };
    container.querySelector("#rel-inicio").addEventListener("change", atualizarMovimentos); container.querySelector("#rel-fim").addEventListener("change", atualizarMovimentos);
    container.querySelector("#imprimir-relatorios")?.addEventListener("click", () => { if (temPermissao(contexto.perfil, "relatorios_export")) window.print(); });
    container.querySelectorAll("[data-csv]").forEach((botao) => botao.addEventListener("click", () => {
      if (!temPermissao(contexto.perfil, "relatorios_export")) return;
      const tipo = botao.dataset.csv;
      let rows;
      if (tipo === "validade") rows = [["Alimento", "Lote", "Validade", "Saldo"], ...validadeOrdenada.map((item) => [mapa.get(item.alimentoId)?.nome || "", item.lote, item.validade, item.quantidade])];
      else if (tipo === "baixo") rows = [["Alimento", "Saldo", "Mínimo"], ...baixoOrdenado.map((item) => [item.nome, saldo.get(item.id) || 0, item.estoqueMinimo])];
      else rows = [["Data", "Tipo", "Alimento", "Quantidade", "Responsável"], ...movimentosOrdenados(filtrados()).map((item) => [formatarDataHora(item.createdAt), item.tipo, mapa.get(item.alimentoId)?.nome || "", item.quantidade, item.responsavelNome || ""])];
      baixarCSV(`relatorio-${tipo}.csv`, rows);
    }));
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Erro ao gerar relatórios</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-retry>Tentar novamente</button></div>`;
    container.querySelector("[data-retry]")?.addEventListener("click", () => renderizar(container, contexto));
  }
}

function renderTabela(headers, rows) {
  if (!rows.length) return '<div class="empty-state compact"><p>Nenhum registro para exibir.</p></div>';
  return `<div class="table-wrap"><table class="data-table"><thead><tr>${headers.map((item) => `<th>${item}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escaparHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function baixarCSV(nome, rows) {
  const csv = gerarConteudoCsv(rows);
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); const link = document.createElement("a"); link.href = url; link.download = nome; link.click(); URL.revokeObjectURL(url);
}
