/* Entrada inicial, consulta de lotes e movimentos de entrada, saída e ajuste. */
import { listarLotes, criarLote, registrarMovimentacao, atualizarDadosLote } from "../models/lotes.js";
import { listarAlimentos } from "../models/alimentos.js";
import { criarNotaEntrada } from "../models/notasEntrada.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { formatarQuantidade } from "../utils/formatacao.js";
import { formatarData, diasAte, dataParaInput } from "../utils/datas.js";
import { DIAS_ALERTA_VENCIMENTO } from "../config.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { dadosDoFormulario, formularioValido, definirCarregando } from "../views/formularios.js";
import { ordenarAlfabeticamente } from "../utils/ordenacao.js";
import { ordenarLotes } from "../utils/ordenacaoLotes.js";
import { temPermissao } from "../utils/permissoes.js";
import { abrirImportacaoPlanilha } from "./importarEstoque.js";
import { baixarModeloPlanilha } from "../utils/modeloPlanilha.js";

const ORDENACOES_LOTES = [
  ["alimento-fornecedor-az", "Alimento / fornecedor (A–Z)"],
  ["alimento-fornecedor-za", "Alimento / fornecedor (Z–A)"],
  ["fornecedor-az", "Fornecedor (A–Z)"],
  ["lote-az", "Identificação do lote (A–Z)"],
  ["validade-distante", "Validade: mais distante primeiro"],
  ["fabricacao-antiga", "Fabricação: mais antiga primeiro"],
  ["fabricacao-recente", "Fabricação: mais recente primeiro"],
  ["entrada-recente", "Entrada: mais recente primeiro"]
];
const ORDENACAO_PADRAO = "fornecedor-az";

export async function renderizar(container, contexto) {
  container.innerHTML = '<div class="page-loading">Carregando estoque por lote...</div>';
  try {
    const [lotes, alimentos] = await Promise.all([listarLotes(), listarAlimentos()]);
    const mapa = new Map(alimentos.map((item) => [item.id, item]));
    const podeCriarLote = temPermissao(contexto.perfil, "estoque_lote_create");
    const podeImportarPlanilha = temPermissao(contexto.perfil, "alimentos_create") && podeCriarLote;
    const podeEditarLote = temPermissao(contexto.perfil, "estoque_lote_edit");
    const podeRegistrarSaida = temPermissao(contexto.perfil, "movimentacoes_create");
    const podeCriarNota = temPermissao(contexto.perfil, "recebimentos_view") && temPermissao(contexto.perfil, "recebimentos_create");
    container.innerHTML = `<section class="page-toolbar"><div><h2>Estoque rastreado por lote</h2><p>Controle a validade, o fornecedor e o saldo de cada lote.</p></div><div class="toolbar-actions">${podeImportarPlanilha ? '<button id="importar-planilha-estoque" class="button button-secondary">⇧ Importar planilha de estoque</button><button id="baixar-modelo-estoque" class="button button-secondary">⇩ Baixar modelo</button>' : ""}${podeCriarLote ? '<button id="novo-lote" class="button button-primary">＋ Registrar entrada inicial</button>' : ""}</div></section>
      <section class="legend-row"><span><i class="legend-dot legend-safe"></i> Dentro da validade</span><span><i class="legend-dot legend-warning"></i> Vence em até ${DIAS_ALERTA_VENCIMENTO} dias</span><span><i class="legend-dot legend-danger"></i> Vencido</span></section>
      <section class="panel"><div class="filter-row filter-wrap"><label class="search-field"><span>⌕</span><input id="busca-lote" type="search" placeholder="Buscar alimento, lote ou fornecedor" aria-label="Buscar lotes"></label><label class="filter-date">Entrada desde<input id="lote-entrada-inicio" type="date" aria-label="Data inicial de entrada"></label><label class="filter-date">Entrada até<input id="lote-entrada-fim" type="date" aria-label="Data final de entrada"></label><label class="filter-date" for="ordenar-lote">Ordenar por<select id="ordenar-lote">${ORDENACOES_LOTES.map(([valor, rotulo]) => `<option value="${valor}" ${valor === ORDENACAO_PADRAO ? "selected" : ""}>${rotulo}</option>`).join("")}</select></label><span class="result-count" id="resultado-lotes">${lotes.length} lote(s)</span></div><div id="tabela-lotes">${montarTabela(lotes, mapa, podeEditarLote, podeRegistrarSaida, podeCriarNota, ORDENACAO_PADRAO)}</div></section>`;
    container.querySelector("#novo-lote")?.addEventListener("click", () => abrirFormularioLote(alimentos, lotes, contexto, container));
    container.querySelector("#importar-planilha-estoque")?.addEventListener("click", () => abrirImportacaoPlanilha(alimentos, lotes, contexto, () => renderizar(container, contexto)));
    container.querySelector("#baixar-modelo-estoque")?.addEventListener("click", async (evento) => {
      const botao = evento.currentTarget;
      botao.disabled = true;
      try { await baixarModeloPlanilha("estoque"); }
      catch (erro) { mostrarToast(`Não foi possível baixar o modelo: ${erro.message}`, "erro"); }
      finally { botao.disabled = false; }
    });
    const atualizarTabela = () => {
      const termo = container.querySelector("#busca-lote").value.toLocaleLowerCase("pt-BR");
      const criterio = container.querySelector("#ordenar-lote").value;
      const dataInicio = container.querySelector("#lote-entrada-inicio").value;
      const dataFim = container.querySelector("#lote-entrada-fim").value;
      const filtrados = lotes.filter((lote) => `${mapa.get(lote.alimentoId)?.nome || ""} ${lote.lote} ${lote.fornecedor || ""}`.toLocaleLowerCase("pt-BR").includes(termo)
        && (!dataInicio || Boolean(lote.dataEntrada && lote.dataEntrada >= dataInicio))
        && (!dataFim || Boolean(lote.dataEntrada && lote.dataEntrada <= dataFim)));
      container.querySelector("#resultado-lotes").textContent = `${filtrados.length} lote(s)`;
      container.querySelector("#tabela-lotes").innerHTML = montarTabela(filtrados, mapa, podeEditarLote, podeRegistrarSaida, podeCriarNota, criterio);
      ligarAcoes(container, lotes, mapa, contexto, podeEditarLote, podeRegistrarSaida);
      ligarOrdenacaoCabecalho(container, atualizarTabela);
    };
    container.querySelector("#busca-lote").addEventListener("input", atualizarTabela);
    container.querySelector("#lote-entrada-inicio").addEventListener("change", atualizarTabela);
    container.querySelector("#lote-entrada-fim").addEventListener("change", atualizarTabela);
    container.querySelector("#ordenar-lote").addEventListener("change", atualizarTabela);
    ligarOrdenacaoCabecalho(container, atualizarTabela);
    ligarAcoes(container, lotes, mapa, contexto, podeEditarLote, podeRegistrarSaida);
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Erro ao carregar os lotes</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-retry>Tentar novamente</button></div>`;
    container.querySelector("[data-retry]")?.addEventListener("click", () => renderizar(container, contexto));
  }
}

function montarTabela(lotes, mapa, podeEditarLote, podeRegistrarSaida, podeCriarNota, criterio) {
  if (!lotes.length) return '<div class="empty-state"><span>▤</span><p>Nenhum lote cadastrado.</p></div>';
  const ordenados = ordenarLotes(lotes, criterio, (lote) => mapa.get(lote.alimentoId)?.nome);
  const rows = ordenados.map((lote) => {
    const alimento = mapa.get(lote.alimentoId);
    const dias = diasAte(lote.validade);
    const status = Number(lote.quantidade||0)<=0 ? ["status-blocked","Sem saldo"] : !lote.validade ? ["status-blocked", "Validade não informada"] : dias === null ? ["status-expired", "Data inválida"] : dias < 0 ? ["status-expired", "Vencido"] : dias <= DIAS_ALERTA_VENCIMENTO ? ["status-warning", dias === 0 ? "Vence hoje" : `Vence em ${dias} dia(s)`] : ["status-ok", "Em dia"];
    const acoes = `${podeEditarLote ? `<button class="button button-small button-secondary" data-edit-lot="${escaparHtml(lote.id)}">Editar dados</button>` : ""}${podeCriarNota ? `<button type="button" class="button button-small button-primary" data-register-entry="${escaparHtml(lote.id)}">Registrar entrada</button>` : ""}${podeRegistrarSaida ? `<button type="button" class="button button-small button-secondary" data-move-exit="${escaparHtml(lote.id)}">Registrar saída</button>` : ""}`;
    return `<tr><td><strong>${escaparHtml(alimento?.nome || "Alimento removido")}</strong><small class="cell-subtitle">${escaparHtml(lote.fornecedor || "Fornecedor não informado")}</small></td><td>${escaparHtml(lote.lote || "Não informado")}</td><td>${formatarData(lote.dataFabricacao)}<small class="cell-subtitle">Fabricação</small></td><td>${formatarData(lote.validade)}<small class="cell-subtitle"><span class="status-pill ${status[0]}">${status[1]}</span></small></td><td>${formatarQuantidade(lote.quantidade)} ${escaparHtml(alimento?.unidade || "")}</td><td>${formatarData(lote.dataEntrada)}</td><td>${acoes ? `<div class="table-actions">${acoes}</div>` : "—"}</td></tr>`;
  });
  const ordenacaoAtiva = ["alimento-fornecedor-az", "alimento-fornecedor-za"].includes(criterio);
  const direcao = criterio === "alimento-fornecedor-za" ? "descending" : "ascending";
  const indicador = !ordenacaoAtiva ? "↕" : direcao === "ascending" ? "↑" : "↓";
  const proximaDirecao = criterio === "alimento-fornecedor-az" ? "Z a A" : "A a Z";
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th scope="col" aria-sort="${ordenacaoAtiva ? direcao : "none"}"><button type="button" id="ordenar-alimento-fornecedor" class="table-sort-button" aria-label="Ordenar por alimento e fornecedor de ${proximaDirecao}">Alimento / fornecedor <span aria-hidden="true">${indicador}</span></button></th><th>Lote</th><th>Fabricação</th><th>Validade</th><th>Saldo</th><th>Entrada</th><th>Ações</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

function ligarOrdenacaoCabecalho(container, atualizarTabela) {
  container.querySelector("#ordenar-alimento-fornecedor")?.addEventListener("click", () => {
    const seletor = container.querySelector("#ordenar-lote");
    seletor.value = seletor.value === "alimento-fornecedor-az" ? "alimento-fornecedor-za" : "alimento-fornecedor-az";
    atualizarTabela();
  });
}

function ligarAcoes(container, lotes, mapa, contexto, podeEditarLote, podeRegistrarSaida) {
  container.querySelectorAll("[data-register-entry]").forEach((botao) => botao.addEventListener("click", () => {
    const lote = lotes.find((item) => item.id === botao.dataset.registerEntry);
    const alimento = mapa.get(lote?.alimentoId);
    abrirFormularioEntrada(alimento, lote?.fornecedor || "", contexto, container);
  }));
  if (podeRegistrarSaida) {
    container.querySelectorAll("[data-move-exit]").forEach((botao) => botao.addEventListener("click", () => {
      const lote = lotes.find((item) => item.id === botao.dataset.moveExit);
      abrirFormularioMovimentacao(lote, mapa.get(lote?.alimentoId), contexto, container);
    }));
  }
  if (podeEditarLote) container.querySelectorAll("[data-edit-lot]").forEach((botao)=>botao.addEventListener("click",()=>{const lote=lotes.find(i=>i.id===botao.dataset.editLot);if(lote)abrirEdicaoLote(lote,contexto,container);}));
}

function abrirFormularioEntrada(alimento, fornecedor, contexto, container) {
  if (!temPermissao(contexto.perfil, "recebimentos_create")) return mostrarToast("Você não tem permissão para registrar notas de entrada.", "erro");
  if (!alimento) return mostrarToast("O alimento deste lote não foi encontrado.", "erro");
  abrirModal("Registrar entrada por nota", `<form id="form-entrada-lote" class="form-stack">
    <p class="info-note">A nota será salva para conferência posterior. O saldo só muda depois que o estoquista conferir o que chegou e foi aceito.</p>
    <div class="form-grid"><div><label for="entrada-numero-nota">Número da nota *</label><input id="entrada-numero-nota" name="numeroNota" maxlength="80" required></div><div><label for="entrada-data-nota">Data da nota</label><input id="entrada-data-nota" name="dataNota" type="date" value="${dataParaInput(new Date())}"></div></div>
    <label for="entrada-fornecedor">Fornecedor (opcional)</label><input id="entrada-fornecedor" name="fornecedor" maxlength="120" value="${escaparHtml(fornecedor)}">
    <div class="lot-summary"><strong>Produto</strong><span>${escaparHtml(alimento.nome)} (${escaparHtml(alimento.unidade || "")})</span></div>
    <label for="entrada-quantidade-prevista">Quantidade prevista na nota *</label><input id="entrada-quantidade-prevista" name="quantidadePrevista" type="number" min="0.001" max="1000000000" step="0.001" required>
    <label for="entrada-observacao-nota">Observação (opcional)</label><textarea id="entrada-observacao-nota" name="observacao" maxlength="500" rows="2"></textarea>
    <div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-entrada-lote">Cancelar</button><button type="submit" class="button button-primary">Registrar nota</button></div>
  </form>`);
  const form = document.getElementById("form-entrada-lote");
  form.querySelector("#cancelar-entrada-lote").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formularioValido(form)) return;
    const dados = dadosDoFormulario(form);
    const botao = form.querySelector('[type="submit"]');
    definirCarregando(botao, true);
    try {
      await criarNotaEntrada(dados, [{ alimentoId: alimento.id, alimentoNome: alimento.nome, quantidadePrevista: Number(dados.quantidadePrevista) }], contexto.usuario);
      fecharModal();
      mostrarToast("Nota registrada. O saldo não mudou; a conferência pode ser feita depois.");
    } catch (erro) {
      mostrarToast(erro.message, "erro");
    } finally {
      definirCarregando(botao, false);
    }
  });
}

function abrirEdicaoLote(lote,contexto,container){
  if (!temPermissao(contexto.perfil, "estoque_lote_edit")) return mostrarToast("Você não tem permissão para editar lotes.", "erro");
  abrirModal("Editar lote e datas",`<form id="form-edita-lote" class="form-stack"><label>Identificação do lote (opcional)</label><input name="lote" maxlength="80" value="${escaparHtml(lote.lote||"")}"><div class="form-grid"><div><label>Data de fabricação</label><input type="date" name="dataFabricacao" value="${escaparHtml(lote.dataFabricacao||"")}"></div><div><label>Validade</label><input type="date" name="validade" value="${escaparHtml(lote.validade||"")}"></div></div><div class="form-grid"><div><label>Data de entrada</label><input type="date" name="dataEntrada" value="${escaparHtml(lote.dataEntrada||"")}"></div><div><label>Fornecedor</label><input name="fornecedor" maxlength="120" value="${escaparHtml(lote.fornecedor||"")}"></div></div><div class="modal-actions"><button type="button" class="button button-secondary" id="cancel-edita-lote">Cancelar</button><button class="button button-primary">Salvar</button></div></form>`);
  const form=document.getElementById("form-edita-lote");form.querySelector("#cancel-edita-lote").onclick=fecharModal;form.onsubmit=async e=>{e.preventDefault();try{await atualizarDadosLote(lote.id,Object.fromEntries(new FormData(form)),contexto.usuario);fecharModal();mostrarToast("Dados do lote atualizados.");await renderizar(container,contexto);}catch(erro){mostrarToast(erro.message,"erro");}};
}

function abrirFormularioLote(alimentos, lotes, contexto, container) {
  if (!temPermissao(contexto.perfil, "estoque_lote_create")) return mostrarToast("Você não tem permissão para cadastrar lotes.", "erro");
  if (!alimentos.length) { mostrarToast("Cadastre um alimento antes de registrar um lote.", "erro"); return; }
  const opcoes = ordenarAlfabeticamente(alimentos, (item) => item.nome).map((item) => `<option value="${escaparHtml(item.id)}">${escaparHtml(item.nome)} (${escaparHtml(item.unidade)})</option>`).join("");
  const hoje = dataParaInput(new Date());
  abrirModal("Registrar lote e saldo inicial", `<form id="form-lote" class="form-stack">
    <label for="lote-alimento">Alimento *</label><select id="lote-alimento" name="alimentoId" required><option value="">Selecione</option>${opcoes}</select>
    <label for="lote-codigo">Identificação do lote (opcional)</label><input id="lote-codigo" name="lote" maxlength="80">
    <label for="lote-fabricacao">Data de fabricação (opcional)</label><input id="lote-fabricacao" name="dataFabricacao" type="date" aria-describedby="lote-datas-ajuda"><small id="lote-datas-ajuda" class="muted">Pode deixar em branco e informar depois em “Editar dados”.</small>
    <label for="lote-validade">Validade (opcional)</label><input id="lote-validade" name="validade" type="date">
    <div><label for="lote-quantidade">Saldo inicial deste lote (pode ser 0) *</label><input id="lote-quantidade" name="quantidade" type="number" min="0" step="0.001" data-numeric-positive="zero" required></div>
    <div id="lote-saldo-contexto" class="balance-context" aria-live="polite"><div><span>Saldo já registrado para o alimento</span><strong id="lote-saldo-atual">Selecione um alimento</strong></div><div><span>Saldo total após salvar</span><strong id="lote-saldo-projetado">—</strong></div></div>
    <label for="lote-fornecedor">Fornecedor</label><input id="lote-fornecedor" name="fornecedor" maxlength="120">
    <label for="lote-data-entrada">Data de entrada (opcional)</label><input id="lote-data-entrada" name="dataEntrada" type="date" value="${hoje}">
    <p class="info-note">A quantidade informada será somada ao saldo dos outros lotes deste alimento. Confira o total projetado acima para não lançar novamente uma quantidade que já está cadastrada. Entregas novas devem ser lançadas em “Conferência de recebimento”.</p>
    <div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-lote">Cancelar</button><button type="submit" class="button button-primary">Salvar lote</button></div>
  </form>`);
  const form = document.getElementById("form-lote");
  const alimentoSelect = form.querySelector("#lote-alimento");
  const quantidadeInput = form.querySelector("#lote-quantidade");
  const saldoAtualEl = form.querySelector("#lote-saldo-atual");
  const saldoProjetadoEl = form.querySelector("#lote-saldo-projetado");
  const unidadePorAlimento = new Map(alimentos.map((alimento) => [alimento.id, alimento.unidade || ""]));
  const atualizarResumoSaldo = () => {
    const alimentoId = alimentoSelect.value;
    const unidade = unidadePorAlimento.get(alimentoId) || "";
    const saldoAtual = lotes.filter((lote) => lote.alimentoId === alimentoId).reduce((total, lote) => total + Number(lote.quantidade || 0), 0);
    saldoAtualEl.textContent = alimentoId ? `${formatarQuantidade(saldoAtual)} ${unidade}`.trim() : "Selecione um alimento";
    const digitado = quantidadeInput.value.trim();
    saldoProjetadoEl.textContent = alimentoId && digitado !== "" && Number.isFinite(Number(digitado))
      ? `${formatarQuantidade(saldoAtual + Number(digitado))} ${unidade}`.trim()
      : "Informe a quantidade";
  };
  alimentoSelect.addEventListener("change", atualizarResumoSaldo);
  quantidadeInput.addEventListener("input", atualizarResumoSaldo);
  atualizarResumoSaldo();
  form.querySelector("#cancelar-lote").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault(); if (!formularioValido(form)) return;
    const dados = dadosDoFormulario(form); const botao = form.querySelector('[type="submit"]'); definirCarregando(botao, true);
    try { await criarLote(dados, contexto.usuario); fecharModal(); mostrarToast("Lote registrado. Saldo inicial contabilizado uma única vez."); await renderizar(container, contexto); }
    catch (erro) { mostrarToast(erro.message, "erro"); } finally { definirCarregando(botao, false); }
  });
}

function abrirFormularioMovimentacao(lote, alimento, contexto, container) {
  if (!temPermissao(contexto.perfil, "movimentacoes_create")) return mostrarToast("Você não tem permissão para registrar saídas.", "erro");
  if (!lote) return;
  abrirModal("Registrar saída", `<div class="lot-summary"><strong>${escaparHtml(alimento?.nome || "Alimento")}</strong><span>Lote ${escaparHtml(lote.lote || "sem identificação")} · Saldo atual: ${formatarQuantidade(lote.quantidade)} ${escaparHtml(alimento?.unidade || "")}</span></div>
    <form id="form-movimentacao" class="form-stack">
      <input type="hidden" name="tipo" value="saida"><p class="info-note">A quantidade será descontada do saldo deste lote.</p>
      <label for="mov-quantidade" id="mov-quantidade-label">Quantidade *</label><input id="mov-quantidade" name="quantidade" type="number" min="0.001" step="0.001" data-numeric-positive required>
      <label for="mov-observacao">Observação</label><textarea id="mov-observacao" name="observacao" rows="2" maxlength="300"></textarea>
      <div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-mov">Cancelar</button><button type="submit" class="button button-primary">Registrar saída</button></div>
    </form>`);
  const form = document.getElementById("form-movimentacao");
  const quantidade = form.querySelector("#mov-quantidade");
  form.querySelector("#cancelar-mov").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault(); if (!formularioValido(form)) return;
    const dados = dadosDoFormulario(form); const botao = form.querySelector('[type="submit"]'); definirCarregando(botao, true);
    try { await registrarMovimentacao({ ...dados, loteId: lote.id }, contexto.usuario); fecharModal(); mostrarToast("Saída registrada com sucesso."); await renderizar(container, contexto); }
    catch (erro) { mostrarToast(erro.message, "erro"); } finally { definirCarregando(botao, false); }
  });
}



