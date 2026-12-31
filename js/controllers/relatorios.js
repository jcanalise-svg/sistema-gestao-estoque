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
    const opcoesAlimento = '<option value="" selected>Selecione alimento</option><option value="todos">Todos</option>' + listaAlimentos.map((item) => `<option value="${escaparHtml(item.id)}">${escaparHtml(item.nome)}</option>`).join("");
    const opcoesCategoria = '<option value="" selected>Selecione categoria</option><option value="todos">Todas</option>' + categorias.map((item) => `<option value="${escaparHtml(item)}">${escaparHtml(item)}</option>`).join("");
    const opcoesLote = '<option value="" selected>Selecione lote</option><option value="todos">Todos</option>' + [...new Set(lotes.map((item) => item.lote).filter(Boolean))].sort(compararAlfabeticamente).map((item) => `<option value="${escaparHtml(item)}">${escaparHtml(item)}</option>`).join("");
    const opcoesTipo = '<option value="" selected>Selecione tipo</option><option value="todos">Todos</option><option value="entrada">Entrada</option><option value="saida">Saída</option><option value="ajuste">Ajuste</option>';
    container.innerHTML = `<div class="report-screen"><section class="page-toolbar report-toolbar"><div><h2>Relatórios de Controle de Estoque</h2><p>Selecione um relatório para consultar os dados.</p></div></section>
      <section class="report-print-header"><img src="images/logo-cetep-relatorios.jpg" alt="Logotipo do CETEP Bacia do Jacuípe"><div><strong>SUPERINTENDÊNCIA DE DESENVOLVIMENTO DA EDUCAÇÃO PROFISSIONAL E TECNOLÓGICA – SUPROT – NTE 15</strong><strong>CETEP – BACIA DO JACUÍPE PROFESSOR LUIZ CARLOS ARAÚJO</strong></div></section>
      <section class="module-card-grid report-card-menu">${[
        ["posicao", "Posição do estoque", "Consulte alimento, categoria, lote, unidade e saldo.", "▤"],
        ["baixo", "Estoque baixo", "Veja alimentos no mínimo ou abaixo do estoque mínimo.", "⚠"],
        ["validade", "Validade dos lotes", "Consulte lotes vencidos e próximos do vencimento.", "◷"],
        ["movimentos", "Movimentações", "Filtre entradas, saídas e ajustes por período e responsável.", "↕"],
        ["recebimentos", "Recebimentos", "Consulte notas e situação da conferência.", "▣"],
        ["entradas-saidas", "Entradas e saídas", "Acompanhe movimentações por tipo e período.", "⇅"],
        ["historico", "Histórico de alimento", "Consulte o histórico de um alimento e seus lotes.", "▥"]
      ].map(([id, titulo, descricao, icone]) => `<article class="module-card module-card-stock"><span class="module-card-icon" aria-hidden="true">${icone}</span><h3>${titulo}</h3><p>${descricao}</p><button class="button button-primary" type="button" data-open-report="${id}">Abrir relatório</button></article>`).join("")}</section>
      <section class="page-toolbar report-detail-toolbar" hidden><div><h2 id="titulo-relatorio-selecionado"></h2><p>Consulte os dados e aplique os filtros disponíveis.</p></div><button type="button" class="button button-secondary" id="voltar-relatorios">Voltar aos relatórios</button></section>
      <section class="report-grid" hidden>
        <article class="panel report-card report-wide" data-report-section="posicao"><div class="panel-heading"><div><h3>Posição do estoque</h3><p>Alimento, categoria, lote e unidade.</p></div>${podeExportar ? '<button class="button button-primary report-print-action" data-print-report>Imprimir relatório</button>' : ""}</div><div class="filter-row filter-wrap"><label>Alimento<select id="pos-alimento">${opcoesAlimento}</select></label><label>Categoria<select id="pos-categoria">${opcoesCategoria}</select></label><label>Lote<select id="pos-lote">${opcoesLote}</select></label></div><div id="report-posicao"></div></article>
        <article class="panel report-card" data-report-section="baixo"><div class="panel-heading"><div><h3>Estoque baixo</h3><p>Saldo igual ou inferior ao estoque mínimo.</p></div>${podeExportar ? '<button class="button button-primary report-print-action" data-print-report>Imprimir relatório</button>' : ""}</div><div class="filter-row filter-wrap"><label>Alimento<select id="baixo-alimento">${opcoesAlimento}</select></label><label>Categoria<select id="baixo-categoria">${opcoesCategoria}</select></label></div><div id="report-baixo"></div></article>
        <article class="panel report-card" data-report-section="validade"><div class="panel-heading"><div><h3>Validade dos lotes</h3><p>Vencidos ou próximos do vencimento.</p></div>${podeExportar ? '<button class="button button-primary report-print-action" data-print-report>Imprimir relatório</button>' : ""}</div><div class="filter-row filter-wrap"><label>De<input id="val-inicio" type="date"></label><label>Até<input id="val-fim" type="date"></label><label>Categoria<select id="val-categoria">${opcoesCategoria}</select></label><label>Situação<select id="val-situacao"><option value="" selected>Selecione situação</option><option value="todos">Todas</option><option value="vencido">Vencido</option><option value="proximo">Próximo do vencimento</option></select></label></div><div id="report-validade"></div></article>
        <article class="panel report-card report-wide" data-report-section="movimentos"><div class="panel-heading"><div><h3>Movimentações</h3><p>Filtre por período, alimento, lote, tipo e responsável.</p></div>${podeExportar ? '<button class="button button-primary report-print-action" data-print-report>Imprimir relatório</button>' : ""}</div><div class="filter-row filter-wrap"><label>De<input id="mov-inicio" type="date"></label><label>Até<input id="mov-fim" type="date"></label><label>Alimento<select id="mov-alimento">${opcoesAlimento}</select></label><label>Lote<select id="mov-lote">${opcoesLote}</select></label><label>Tipo<select id="mov-tipo">${opcoesTipo}</select></label><label>Responsável<select id="mov-responsavel"><option value="" selected>Selecione responsável</option><option value="todos">Todos</option>${[...new Set(movimentos.map((item) => item.responsavelNome).filter(Boolean))].sort(compararAlfabeticamente).map((item) => `<option value="${escaparHtml(item)}">${escaparHtml(item)}</option>`).join("")}</select></label></div><div id="report-movimentos"></div></article>
        <article class="panel report-card" data-report-section="recebimentos"><div class="panel-heading"><div><h3>Recebimentos</h3><p>Período, fornecedor, nota e situação da conferência.</p></div>${podeExportar ? '<button class="button button-primary report-print-action" data-print-report>Imprimir relatório</button>' : ""}</div><div class="filter-row filter-wrap"><label>De<input id="rec-inicio" type="date"></label><label>Até<input id="rec-fim" type="date"></label><label>Fornecedor<input id="rec-fornecedor" type="search" placeholder="Buscar fornecedor"></label><label>Número da nota<input id="rec-nota" type="search" placeholder="Número"></label><label>Situação<select id="rec-status"><option value="">Todas</option><option value="aguardando">Aguardando</option><option value="parcial">Parcial</option><option value="concluida">Concluída</option></select></label></div><div id="report-recebimentos"></div></article>
        <article class="panel report-card" data-report-section="entradas-saidas"><div class="panel-heading"><div><h3>Entradas e saídas</h3><p>Movimentações por período, alimento, lote e tipo.</p></div>${podeExportar ? '<button class="button button-primary report-print-action" data-print-report>Imprimir relatório</button>' : ""}</div><div class="filter-row filter-wrap"><label>De<input id="es-inicio" type="date"></label><label>Até<input id="es-fim" type="date"></label><label>Alimento<select id="es-alimento">${opcoesAlimento}</select></label><label>Lote<select id="es-lote">${opcoesLote}</select></label><label>Tipo<select id="es-tipo">${opcoesTipo}</select></label></div><div id="report-entradas-saidas"></div></article>
        <article class="panel report-card report-wide" data-report-section="historico"><div class="panel-heading"><div><h3>Histórico de um alimento</h3><p>Selecione alimento, lote e período.</p></div>${podeExportar ? '<button class="button button-primary report-print-action" data-print-report>Imprimir relatório</button>' : ""}</div><div class="filter-row filter-wrap"><label>Alimento<select id="hist-alimento">${opcoesAlimento}</select></label><label>Lote<select id="hist-lote">${opcoesLote}</select></label><label>De<input id="hist-inicio" type="date"></label><label>Até<input id="hist-fim" type="date"></label></div><div id="report-historico"></div></article>
      </section>
      <footer class="report-print-footer"><div>Rua Dr. Elziro Macêdo, S/n.º - centro, Ipirá–BA/ CEP 44600-000</div><div>CNPJ: 13.937.065/0001-00, CÓDIGO: 11.07323, TELEFONE: (75) 3254-1297, E-MAIL: bcetep@yahoo.com.br</div></footer></div>`;
    const valor = (id) => container.querySelector(`#${id}`).value;
    const noPeriodo = (item, inicio, fim) => { const data = paraData(item.createdAt); if (!data) return false; const dia = dataParaInput(data); return (!inicio || dia >= inicio) && (!fim || dia <= fim); };
    const loteDoMovimento = (item) => lotes.find((lote) => lote.id === item.loteId);
    const filtrarMovimentos = (prefixo) => movimentos.filter((item) => {
      const lote = loteDoMovimento(item);
      return noPeriodo(item, valor(`${prefixo}-inicio`), valor(`${prefixo}-fim`))
        && (!valor(`${prefixo}-alimento`) || valor(`${prefixo}-alimento`) === "todos" || item.alimentoId === valor(`${prefixo}-alimento`))
        && (!valor(`${prefixo}-lote`) || valor(`${prefixo}-lote`) === "todos" || lote?.lote === valor(`${prefixo}-lote`))
        && (!valor(`${prefixo}-tipo`) || valor(`${prefixo}-tipo`) === "todos" || item.tipo === valor(`${prefixo}-tipo`));
    });
    const linhasMovimentos = (lista) => movimentosOrdenados(lista).map((item) => [formatarDataHora(item.createdAt), item.tipo, mapa.get(item.alimentoId)?.nome || "Alimento removido", loteDoMovimento(item)?.lote || "—", formatarQuantidade(item.quantidade), item.responsavelNome || "—"]);
    const tabelaOuAjuda = (temFiltro, cabecalhos, linhas, mensagem) => temFiltro ? renderTabela(cabecalhos, linhas) : `<div class="empty-state compact"><p>${mensagem}</p></div>`;
    const atualizarPosicao = () => { const alimentoFiltro = valor("pos-alimento"); const categoriaFiltro = valor("pos-categoria"); const loteFiltro = valor("pos-lote"); const filtro = Boolean(alimentoFiltro || categoriaFiltro || loteFiltro); const lista = lotes.filter((item) => (!alimentoFiltro || alimentoFiltro === "todos" || item.alimentoId === alimentoFiltro) && (!categoriaFiltro || categoriaFiltro === "todos" || mapa.get(item.alimentoId)?.categoria === categoriaFiltro) && (!loteFiltro || loteFiltro === "todos" || item.lote === loteFiltro)); container.querySelector("#report-posicao").innerHTML = tabelaOuAjuda(filtro, ["Alimento", "Categoria", "Lote", "Unidade", "Saldo"], lista.map((item) => [mapa.get(item.alimentoId)?.nome || "Alimento removido", mapa.get(item.alimentoId)?.categoria || "—", item.lote || "—", mapa.get(item.alimentoId)?.unidade || "—", `${formatarQuantidade(item.quantidade)} ${mapa.get(item.alimentoId)?.unidade || ""}`]), "Escolha alimento, categoria ou lote para consultar."); };
    const atualizarBaixo = () => { const alimentoFiltro = valor("baixo-alimento"); const categoriaFiltro = valor("baixo-categoria"); const filtro = Boolean(alimentoFiltro || categoriaFiltro); const lista = baixoOrdenado.filter((item) => Number(item.estoqueMinimo || 0) > 0 && (!alimentoFiltro || alimentoFiltro === "todos" || item.id === alimentoFiltro) && (!categoriaFiltro || categoriaFiltro === "todos" || item.categoria === categoriaFiltro)); container.querySelector("#report-baixo").innerHTML = tabelaOuAjuda(filtro, ["Alimento", "Categoria", "Saldo", "Mínimo"], lista.map((item) => [item.nome, item.categoria || "—", `${formatarQuantidade(saldo.get(item.id) || 0)} ${item.unidade}`, `${formatarQuantidade(item.estoqueMinimo)} ${item.unidade}`]), "Escolha alimento ou categoria para consultar."); };
    const atualizarValidade = () => { const categoriaFiltro = valor("val-categoria"); const situacaoFiltro = valor("val-situacao"); const filtro = Boolean(valor("val-inicio") || valor("val-fim") || categoriaFiltro || situacaoFiltro); const lista = validadeOrdenada.filter((item) => { const dias = diasAte(item.validade); const catOk = !categoriaFiltro || categoriaFiltro === "todos" || mapa.get(item.alimentoId)?.categoria === categoriaFiltro; const iniOk = !valor("val-inicio") || (item.validade || "") >= valor("val-inicio"); const fimOk = !valor("val-fim") || (item.validade || "") <= valor("val-fim"); const sitOk = !situacaoFiltro || situacaoFiltro === "todos" || (situacaoFiltro === "vencido" ? dias < 0 : dias >= 0 && dias <= DIAS_ALERTA_VENCIMENTO); return catOk && iniOk && fimOk && sitOk; }); container.querySelector("#report-validade").innerHTML = tabelaOuAjuda(filtro, ["Alimento", "Categoria", "Lote", "Validade", "Situação", "Saldo"], lista.map((item) => [mapa.get(item.alimentoId)?.nome || "Alimento removido", mapa.get(item.alimentoId)?.categoria || "—", item.lote || "—", item.validade || "—", diasAte(item.validade) < 0 ? "Vencido" : "Próximo do vencimento", `${formatarQuantidade(item.quantidade)} ${mapa.get(item.alimentoId)?.unidade || ""}`]), "Informe período, categoria ou situação para consultar."); };
    const atualizarMovimentos = () => { const filtrosSelecao = [valor("mov-alimento"), valor("mov-lote"), valor("mov-tipo"), valor("mov-responsavel")]; const filtro = Boolean(valor("mov-inicio") || valor("mov-fim") || filtrosSelecao.some(Boolean)); const lista = filtrarMovimentos("mov").filter((item) => !valor("mov-responsavel") || valor("mov-responsavel") === "todos" || item.responsavelNome === valor("mov-responsavel")); container.querySelector("#report-movimentos").innerHTML = tabelaOuAjuda(filtro, ["Data / hora", "Tipo", "Alimento", "Lote", "Quantidade", "Responsável"], linhasMovimentos(lista), "Informe período ou selecione um filtro para consultar."); };
    const atualizarES = () => { const selecoes = [valor("es-alimento"), valor("es-lote"), valor("es-tipo")]; const filtro = Boolean(valor("es-inicio") || valor("es-fim") || selecoes.some(Boolean)); container.querySelector("#report-entradas-saidas").innerHTML = tabelaOuAjuda(filtro, ["Data / hora", "Tipo", "Alimento", "Lote", "Quantidade"], linhasMovimentos(filtrarMovimentos("es")), "Informe período ou selecione um filtro para consultar."); };
    const atualizarHistorico = () => { const filtro = valor("hist-alimento") || valor("hist-lote") || valor("hist-inicio") || valor("hist-fim"); const lista = movimentos.filter((item) => (!valor("hist-alimento") || item.alimentoId === valor("hist-alimento")) && (!valor("hist-lote") || loteDoMovimento(item)?.lote === valor("hist-lote")) && noPeriodo(item, valor("hist-inicio"), valor("hist-fim"))); container.querySelector("#report-historico").innerHTML = tabelaOuAjuda(filtro, ["Data / hora", "Tipo", "Lote", "Quantidade", "Responsável"], movimentosOrdenados(lista).map((item) => [formatarDataHora(item.createdAt), item.tipo, loteDoMovimento(item)?.lote || "—", formatarQuantidade(item.quantidade), item.responsavelNome || "—"]), "Selecione alimento, lote ou período para consultar."); };
    const atualizarRecebimentos = () => { const statusFiltro = valor("rec-status"); const filtro = Boolean(valor("rec-inicio") || valor("rec-fim") || valor("rec-fornecedor") || valor("rec-nota") || (statusFiltro && statusFiltro !== "todos")); const lista = notas.filter((item) => { const data = item.dataNota || dataParaInput(paraData(item.createdAt)); const fornecedor = (item.fornecedor || "").toLocaleLowerCase("pt-BR"); return (!valor("rec-inicio") || data >= valor("rec-inicio")) && (!valor("rec-fim") || data <= valor("rec-fim")) && (!valor("rec-fornecedor") || valor("rec-fornecedor") === "todos" || fornecedor.includes(valor("rec-fornecedor").toLocaleLowerCase("pt-BR"))) && (!valor("rec-nota") || (item.numeroNota || "").toLocaleLowerCase("pt-BR").startsWith(valor("rec-nota").toLocaleLowerCase("pt-BR"))) && (!statusFiltro || statusFiltro === "todos" || item.status === statusFiltro); }); container.querySelector("#report-recebimentos").innerHTML = tabelaOuAjuda(filtro, ["Data", "Fornecedor", "Nota", "Situação", "Conferências"], lista.map((item) => [item.dataNota || "—", item.fornecedor || "—", item.numeroNota || "—", item.status || "—", String(item.conferenciasCount || 0)]), "Informe período, fornecedor, nota ou situação para consultar."); };
    const atualizarTudo = () => { atualizarPosicao(); atualizarBaixo(); atualizarValidade(); atualizarMovimentos(); atualizarRecebimentos(); atualizarES(); atualizarHistorico(); };
    container.querySelectorAll(".report-grid input, .report-grid select").forEach((campo) => campo.addEventListener("input", atualizarTudo));
    container.querySelectorAll(".report-grid select, .report-grid input[type=date]").forEach((campo) => campo.addEventListener("change", atualizarTudo));
    atualizarTudo();
    container.querySelectorAll("[data-open-report]").forEach((botao) => botao.addEventListener("click", () => {
      const id = botao.dataset.openReport;
      container.querySelector(".report-card-menu").hidden = true;
      container.querySelector(".report-detail-toolbar").hidden = false;
      const grade = container.querySelector(".report-grid");
      grade.hidden = false;
      grade.classList.add("report-single-view");
      container.querySelectorAll("[data-report-section]").forEach((secao) => { secao.hidden = secao.dataset.reportSection !== id; });
      container.querySelector("#titulo-relatorio-selecionado").textContent = botao.closest(".module-card").querySelector("h3").textContent;
    }));
    container.querySelector("#voltar-relatorios").addEventListener("click", () => {
      container.querySelector(".report-card-menu").hidden = false;
      container.querySelector(".report-detail-toolbar").hidden = true;
      const grade = container.querySelector(".report-grid");
      grade.hidden = true;
      grade.classList.remove("report-single-view");
    });
    container.querySelectorAll("[data-print-report]").forEach((botao) => botao.addEventListener("click", () => {
      if (!temPermissao(contexto.perfil, "relatorios_export")) return;
      imprimirRelatorio(container, botao.closest("[data-report-section]"));
    }));
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Erro ao gerar relatórios</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-retry>Tentar novamente</button></div>`;
    container.querySelector("[data-retry]")?.addEventListener("click", () => renderizar(container, contexto));
  }
}

function imprimirRelatorio(container, secaoAtiva) {
  const cabecalho = container.querySelector(".report-print-header");
  const conteudo = secaoAtiva || container.querySelector(".report-grid");
  const rodape = container.querySelector(".report-print-footer");
  if (!cabecalho || !conteudo || !rodape) return;

  const frame = document.createElement("iframe");
  frame.setAttribute("title", "Pré-visualização para impressão do relatório");
  frame.style.cssText = "position:fixed;width:0;height:0;right:0;bottom:0;border:0;visibility:hidden";
  document.body.append(frame);

  const documento = frame.contentDocument;
  documento.open();
  documento.write(`<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><base href="${location.origin}/"><title>Relatório de Controle de Estoque</title>${[...document.querySelectorAll('link[rel="stylesheet"]')].map((link) => `<link rel="stylesheet" href="${link.href}">`).join("")}<style>
    @page { size:A4 portrait; margin:10mm 15mm 18mm; }
    html,body { margin:0; padding:0; background:#fff; color:#19251d; }
    .print-sheet { width:100%; border-collapse:collapse; }
    .print-sheet thead { display:table-header-group; }
    .print-sheet tfoot { display:table-footer-group; }
    .print-sheet thead td { padding:0 0 10mm; }
    .print-sheet tfoot td { padding:7mm 0 0; }
    .print-sheet td { border:0; vertical-align:top; }
    .print-header { width:180mm; height:28mm; margin:0; display:flex; flex-direction:column; align-items:center; gap:1mm; box-sizing:border-box; text-align:center; break-inside:avoid; }
    .print-header img { display:block; width:18mm; height:18mm; object-fit:contain; margin:0 auto; }
    .print-header div { width:100%; }
    .print-header strong { display:block; margin:0; font-size:7pt; line-height:1.25; }
    .print-header strong:nth-of-type(2) { padding:1.5mm 2mm; color:#111; background:#bfd7ee !important; font-size:8pt; print-color-adjust:exact; -webkit-print-color-adjust:exact; }
    .print-footer { width:180mm; color:#111; font:6.5pt/1.3 serif; text-align:center; }
    .print-footer div { display:block; }
    .report-grid { display:block !important; }
    .report-card { margin:0 0 12px; border:1px solid #cbd7ce; box-shadow:none; break-inside:avoid; }
    .report-card .filter-row,.report-card button { display:none !important; }
    .report-card .table-wrap { overflow:visible; }
    .data-table { min-width:0; width:100%; font-size:8pt; }
    .data-table th,.data-table td { padding:5px 6px; }
    .data-table th { color:#174d37; background:#edf3ef !important; print-color-adjust:exact; -webkit-print-color-adjust:exact; }
    .status-pill { print-color-adjust:exact; -webkit-print-color-adjust:exact; }
  </style></head><body><table class="print-sheet"><thead><tr><td><header class="print-header">${cabecalho.innerHTML}</header></td></tr></thead><tfoot><tr><td><footer class="print-footer">${rodape.innerHTML}</footer></td></tr></tfoot><tbody><tr><td><main>${conteudo.outerHTML}</main></td></tr></tbody></table></body></html>`);
  documento.close();

  const imprimir = () => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    frame.contentWindow.addEventListener("afterprint", () => frame.remove(), { once: true });
  };
  frame.addEventListener("load", () => frame.contentDocument.fonts?.ready.then(imprimir) ?? imprimir(), { once: true });
  window.setTimeout(() => { if (frame.isConnected) imprimir(); }, 1500);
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
