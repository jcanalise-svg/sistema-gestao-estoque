/* Relatórios de validade, estoque baixo e movimentações por período. */
import { listarAlimentos } from "../models/alimentos.js";
import { listarLotes, listarMovimentacoes } from "../models/lotes.js";
import { listarNotasEntrada } from "../models/notasEntrada.js";
import { DIAS_ALERTA_VENCIMENTO } from "../config.js";
import { diasAte, paraData, dataParaInput } from "../utils/datas.js";
import { formatarDataHora, formatarQuantidade } from "../utils/formatacao.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { compararAlfabeticamente, ordenarAlfabeticamente } from "../utils/ordenacao.js";
import { temPermissao } from "../utils/permissoes.js";
import { mostrarToast } from "../views/toast.js";
import { exportarRelatorioExcel } from "../utils/relatorioExcel.js";

export async function renderizar(container, contexto) {
  container.innerHTML = '<div class="page-loading">Gerando relatórios...</div>';
  try {
    const podeExportar = temPermissao(contexto.perfil, "relatorios_export");
    const podeVerEstoque = temPermissao(contexto.perfil, "estoque_view");
    const podeVerRelatorios = temPermissao(contexto.perfil, "relatorios_view");
    if (!podeVerEstoque && !podeVerRelatorios) throw new Error("Você não tem permissão para consultar relatórios de estoque.");
    const [alimentos, lotes, movimentos, notas] = await Promise.all([listarAlimentos(), listarLotes(), listarMovimentacoes(), listarNotasEntrada()]);
    const mapa = new Map(alimentos.map((item) => [item.id, item]));
    const saldo = new Map(); lotes.forEach((item) => saldo.set(item.alimentoId, (saldo.get(item.alimentoId) || 0) + Number(item.quantidade || 0)));
    const validade = lotes.filter((item) => { const dias = diasAte(item.validade); return Number(item.quantidade || 0) > 0 && dias !== null && dias <= DIAS_ALERTA_VENCIMENTO; });
    const baixo = alimentos.filter((item) => (saldo.get(item.id) || 0) <= Number(item.estoqueMinimo || 0));
    const validadeOrdenada = [...validade].sort((a, b) => compararAlfabeticamente(mapa.get(a.alimentoId)?.nome, mapa.get(b.alimentoId)?.nome) || compararAlfabeticamente(a.lote, b.lote));
    const baixoOrdenado = ordenarAlfabeticamente(baixo, (item) => item.nome);
    const movimentosOrdenados = (lista) => [...lista].sort((a, b) => compararAlfabeticamente(mapa.get(a.alimentoId)?.nome, mapa.get(b.alimentoId)?.nome) || compararAlfabeticamente(a.tipo, b.tipo) || compararAlfabeticamente(a.responsavelNome, b.responsavelNome));
    const lotesOrdenados = [...lotes].sort((a, b) => compararAlfabeticamente(mapa.get(a.alimentoId)?.nome, mapa.get(b.alimentoId)?.nome) || compararAlfabeticamente(a.lote, b.lote));
    const movimentosPorLote = agruparMovimentosPorLote(movimentos);
    const listaAlimentos = ordenarAlfabeticamente(alimentos, (item) => item.nome);
    const categorias = [...new Set(alimentos.map((item) => item.categoria).filter(Boolean))].sort(compararAlfabeticamente);
    const opcoesAlimento = '<option value="">Todos</option>' + listaAlimentos.map((item) => `<option value="${escaparHtml(item.id)}">${escaparHtml(item.nome)}</option>`).join("");
    const opcoesCategoria = '<option value="">Todas</option>' + categorias.map((item) => `<option value="${escaparHtml(item)}">${escaparHtml(item)}</option>`).join("");
    const opcoesLote = '<option value="">Todos</option>' + [...new Set(lotes.map((item) => item.lote).filter(Boolean))].sort(compararAlfabeticamente).map((item) => `<option value="${escaparHtml(item)}">${escaparHtml(item)}</option>`).join("");
    const opcoesTipo = '<option value="">Todos</option><option value="entrada">Entrada</option><option value="saida">Saída</option><option value="ajuste">Ajuste</option>';
    container.innerHTML = `<section class="page-toolbar report-toolbar"><div><h2>Relatórios de Controle de Estoque</h2><p>Escolha um relatório e filtre os dados antes de consultar ou exportar.</p></div>${podeExportar ? '<div class="toolbar-actions"><button class="button button-secondary" id="imprimir-relatorios">Imprimir página</button><button class="button button-secondary" id="exportar-controle-estoque">Excel do estoque</button><button class="button button-primary" id="exportar-relatorio-completo">⇩ Excel completo</button></div>' : ""}</section>
      <section class="report-grid">
        <article class="panel report-card report-wide"><div class="panel-heading"><div><h3>Posição do estoque</h3><p>Alimento, categoria, lote e unidade.</p></div></div><div class="filter-row filter-wrap"><label>Alimento<select id="pos-alimento">${opcoesAlimento}</select></label><label>Categoria<select id="pos-categoria">${opcoesCategoria}</select></label><label>Lote<select id="pos-lote">${opcoesLote}</select></label></div><div id="report-posicao"></div></article>
        <article class="panel report-card"><div class="panel-heading"><div><h3>Estoque baixo</h3><p>Saldo igual ou inferior ao estoque mínimo.</p></div>${podeExportar ? '<button class="button button-small button-secondary" data-xlsx="baixo">Excel</button>' : ""}</div><div class="filter-row filter-wrap"><label>Alimento<select id="baixo-alimento">${opcoesAlimento}</select></label><label>Categoria<select id="baixo-categoria">${opcoesCategoria}</select></label></div><div id="report-baixo"></div></article>
        <article class="panel report-card"><div class="panel-heading"><div><h3>Validade dos lotes</h3><p>Vencidos ou próximos do vencimento.</p></div>${podeExportar ? '<button class="button button-small button-secondary" data-xlsx="validade">Excel</button>' : ""}</div><div class="filter-row filter-wrap"><label>De<input id="val-inicio" type="date"></label><label>Até<input id="val-fim" type="date"></label><label>Categoria<select id="val-categoria">${opcoesCategoria}</select></label><label>Situação<select id="val-situacao"><option value="">Todas</option><option value="vencido">Vencido</option><option value="proximo">Próximo do vencimento</option></select></label></div><div id="report-validade"></div></article>
        <article class="panel report-card report-wide"><div class="panel-heading"><div><h3>Movimentações</h3><p>Filtre por período, alimento, lote, tipo e responsável.</p></div>${podeExportar ? '<button class="button button-small button-secondary" data-xlsx="movimentos">Excel do período</button>' : ""}</div><div class="filter-row filter-wrap"><label>De<input id="mov-inicio" type="date"></label><label>Até<input id="mov-fim" type="date"></label><label>Alimento<select id="mov-alimento">${opcoesAlimento}</select></label><label>Lote<select id="mov-lote">${opcoesLote}</select></label><label>Tipo<select id="mov-tipo">${opcoesTipo}</select></label><label>Responsável<select id="mov-responsavel"><option value="">Todos</option>${[...new Set(movimentos.map((item) => item.responsavelNome).filter(Boolean))].sort(compararAlfabeticamente).map((item) => `<option value="${escaparHtml(item)}">${escaparHtml(item)}</option>`).join("")}</select></label></div><div id="report-movimentos"></div></article>
        <article class="panel report-card"><div class="panel-heading"><div><h3>Recebimentos</h3><p>Período, fornecedor, nota e situação da conferência.</p></div></div><div class="filter-row filter-wrap"><label>De<input id="rec-inicio" type="date"></label><label>Até<input id="rec-fim" type="date"></label><label>Fornecedor<input id="rec-fornecedor" type="search" placeholder="Buscar fornecedor"></label><label>Número da nota<input id="rec-nota" type="search" placeholder="Número"></label><label>Situação<select id="rec-status"><option value="">Todas</option><option value="aguardando">Aguardando</option><option value="parcial">Parcial</option><option value="concluida">Concluída</option></select></label></div><div id="report-recebimentos"></div></article>
        <article class="panel report-card"><div class="panel-heading"><div><h3>Entradas e saídas</h3><p>Movimentações por período, alimento, lote e tipo.</p></div></div><div class="filter-row filter-wrap"><label>De<input id="es-inicio" type="date"></label><label>Até<input id="es-fim" type="date"></label><label>Alimento<select id="es-alimento">${opcoesAlimento}</select></label><label>Lote<select id="es-lote">${opcoesLote}</select></label><label>Tipo<select id="es-tipo">${opcoesTipo}</select></label></div><div id="report-entradas-saidas"></div></article>
        <article class="panel report-card report-wide"><div class="panel-heading"><div><h3>Histórico de um alimento</h3><p>Selecione alimento, lote e período.</p></div></div><div class="filter-row filter-wrap"><label>Alimento<select id="hist-alimento">${opcoesAlimento}</select></label><label>Lote<select id="hist-lote">${opcoesLote}</select></label><label>De<input id="hist-inicio" type="date"></label><label>Até<input id="hist-fim" type="date"></label></div><div id="report-historico"></div></article>
      </section>`;
    const valor = (id) => container.querySelector(`#${id}`).value;
    const noPeriodo = (item, inicio, fim) => { const data = paraData(item.createdAt); if (!data) return false; const dia = dataParaInput(data); return (!inicio || dia >= inicio) && (!fim || dia <= fim); };
    const loteDoMovimento = (item) => lotes.find((lote) => lote.id === item.loteId);
    const filtrarMovimentos = (prefixo) => movimentos.filter((item) => {
      const lote = loteDoMovimento(item);
      return noPeriodo(item, valor(`${prefixo}-inicio`), valor(`${prefixo}-fim`))
        && (!valor(`${prefixo}-alimento`) || item.alimentoId === valor(`${prefixo}-alimento`))
        && (!valor(`${prefixo}-lote`) || lote?.lote === valor(`${prefixo}-lote`))
        && (!valor(`${prefixo}-tipo`) || item.tipo === valor(`${prefixo}-tipo`));
    });
    const linhasMovimentos = (lista) => movimentosOrdenados(lista).map((item) => [formatarDataHora(item.createdAt), item.tipo, mapa.get(item.alimentoId)?.nome || "Alimento removido", loteDoMovimento(item)?.lote || "—", formatarQuantidade(item.quantidade), item.responsavelNome || "—"]);
    const atualizarPosicao = () => { const lista = lotes.filter((item) => (!valor("pos-alimento") || item.alimentoId === valor("pos-alimento")) && (!valor("pos-categoria") || mapa.get(item.alimentoId)?.categoria === valor("pos-categoria")) && (!valor("pos-lote") || item.lote === valor("pos-lote"))); container.querySelector("#report-posicao").innerHTML = renderTabela(["Alimento", "Categoria", "Lote", "Unidade", "Saldo"], lista.map((item) => [mapa.get(item.alimentoId)?.nome || "Alimento removido", mapa.get(item.alimentoId)?.categoria || "—", item.lote || "—", mapa.get(item.alimentoId)?.unidade || "—", `${formatarQuantidade(item.quantidade)} ${mapa.get(item.alimentoId)?.unidade || ""}`])); };
    const atualizarBaixo = () => { const lista = baixoOrdenado.filter((item) => (!valor("baixo-alimento") || item.id === valor("baixo-alimento")) && (!valor("baixo-categoria") || item.categoria === valor("baixo-categoria"))); container.querySelector("#report-baixo").innerHTML = renderTabela(["Alimento", "Categoria", "Saldo", "Mínimo"], lista.map((item) => [item.nome, item.categoria || "—", `${formatarQuantidade(saldo.get(item.id) || 0)} ${item.unidade}`, `${formatarQuantidade(item.estoqueMinimo)} ${item.unidade}`])); };
    const atualizarValidade = () => { const lista = validadeOrdenada.filter((item) => { const dias = diasAte(item.validade); const catOk = !valor("val-categoria") || mapa.get(item.alimentoId)?.categoria === valor("val-categoria"); const iniOk = !valor("val-inicio") || (item.validade || "") >= valor("val-inicio"); const fimOk = !valor("val-fim") || (item.validade || "") <= valor("val-fim"); const sitOk = !valor("val-situacao") || (valor("val-situacao") === "vencido" ? dias < 0 : dias >= 0 && dias <= DIAS_ALERTA_VENCIMENTO); return catOk && iniOk && fimOk && sitOk; }); container.querySelector("#report-validade").innerHTML = renderTabela(["Alimento", "Categoria", "Lote", "Validade", "Situação", "Saldo"], lista.map((item) => [mapa.get(item.alimentoId)?.nome || "Alimento removido", mapa.get(item.alimentoId)?.categoria || "—", item.lote || "—", item.validade || "—", diasAte(item.validade) < 0 ? "Vencido" : "Próximo do vencimento", `${formatarQuantidade(item.quantidade)} ${mapa.get(item.alimentoId)?.unidade || ""}`])); };
    const atualizarMovimentos = () => { const lista = filtrarMovimentos("mov").filter((item) => !valor("mov-responsavel") || item.responsavelNome === valor("mov-responsavel")); container.querySelector("#report-movimentos").innerHTML = renderTabela(["Data / hora", "Tipo", "Alimento", "Lote", "Quantidade", "Responsável"], linhasMovimentos(lista)); };
    const atualizarES = () => { container.querySelector("#report-entradas-saidas").innerHTML = renderTabela(["Data / hora", "Tipo", "Alimento", "Lote", "Quantidade"], linhasMovimentos(filtrarMovimentos("es"))); };
    const atualizarHistorico = () => { const lista = movimentos.filter((item) => (!valor("hist-alimento") || item.alimentoId === valor("hist-alimento")) && (!valor("hist-lote") || loteDoMovimento(item)?.lote === valor("hist-lote")) && noPeriodo(item, valor("hist-inicio"), valor("hist-fim"))); container.querySelector("#report-historico").innerHTML = renderTabela(["Data / hora", "Tipo", "Lote", "Quantidade", "Responsável"], movimentosOrdenados(lista).map((item) => [formatarDataHora(item.createdAt), item.tipo, loteDoMovimento(item)?.lote || "—", formatarQuantidade(item.quantidade), item.responsavelNome || "—"])); };
    const atualizarRecebimentos = () => { const lista = notas.filter((item) => { const data = item.dataNota || dataParaInput(paraData(item.createdAt)); const fornecedor = (item.fornecedor || "").toLocaleLowerCase("pt-BR"); return (!valor("rec-inicio") || data >= valor("rec-inicio")) && (!valor("rec-fim") || data <= valor("rec-fim")) && (!valor("rec-fornecedor") || fornecedor.includes(valor("rec-fornecedor").toLocaleLowerCase("pt-BR"))) && (!valor("rec-nota") || (item.numeroNota || "").toLocaleLowerCase("pt-BR").includes(valor("rec-nota").toLocaleLowerCase("pt-BR"))) && (!valor("rec-status") || item.status === valor("rec-status")); }); container.querySelector("#report-recebimentos").innerHTML = renderTabela(["Data", "Fornecedor", "Nota", "Situação", "Conferências"], lista.map((item) => [item.dataNota || "—", item.fornecedor || "—", item.numeroNota || "—", item.status || "—", String(item.conferenciasCount || 0)])); };
    const atualizarTudo = () => { atualizarPosicao(); atualizarBaixo(); atualizarValidade(); atualizarMovimentos(); atualizarRecebimentos(); atualizarES(); atualizarHistorico(); };
    container.querySelectorAll(".report-grid input, .report-grid select").forEach((campo) => campo.addEventListener("input", atualizarTudo));
    container.querySelectorAll(".report-grid select, .report-grid input[type=date]").forEach((campo) => campo.addEventListener("change", atualizarTudo));
    atualizarTudo();
    container.querySelector("#imprimir-relatorios")?.addEventListener("click", () => { if (temPermissao(contexto.perfil, "relatorios_export")) window.print(); });
    const filtrados = () => { const inicio = valor("mov-inicio"); const fim = valor("mov-fim"); return movimentos.filter((item) => noPeriodo(item, inicio, fim)); };
    const dadosExcel = { alimentos, lotes: lotesOrdenados, movimentos, validade: validadeOrdenada, baixo: baixoOrdenado, saldo, mapa, movimentosPorLote, movimentosOrdenados, filtrados };
    container.querySelector("#exportar-controle-estoque")?.addEventListener("click", (evento) => exportarComTratamento(evento.currentTarget, "controle", dadosExcel, contexto.perfil));
    container.querySelector("#exportar-relatorio-completo")?.addEventListener("click", (evento) => exportarComTratamento(evento.currentTarget, "completo", dadosExcel, contexto.perfil));
    container.querySelectorAll("[data-xlsx]").forEach((botao) => botao.addEventListener("click", () => exportarComTratamento(botao, botao.dataset.xlsx, dadosExcel, contexto.perfil)));
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Erro ao gerar relatórios</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-retry>Tentar novamente</button></div>`;
    container.querySelector("[data-retry]")?.addEventListener("click", () => renderizar(container, contexto));
  }
}

function renderTabela(headers, rows) {
  if (!rows.length) return '<div class="empty-state compact"><p>Nenhum registro para exibir.</p></div>';
  return `<div class="table-wrap"><table class="data-table"><thead><tr>${headers.map((item) => `<th>${item}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escaparHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
async function exportarComTratamento(botao, tipo, dados, perfil) {
  if (!temPermissao(perfil, "relatorios_export")) return;
  const textoOriginal = botao.textContent;
  botao.disabled = true;
  botao.textContent = "Gerando…";
  try {
    await exportarRelatorioExcel(tipo, dados);
  } catch (erro) {
    mostrarToast(`Não foi possível gerar o Excel: ${erro.message}`, "erro");
  } finally {
    botao.disabled = false;
    botao.textContent = textoOriginal;
  }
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
