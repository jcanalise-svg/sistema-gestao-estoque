import { listarFichasTecnicas } from "../models/fichasTecnicas.js";
import { listarCardapios, salvarCardapio } from "../models/cardapios.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { formatarData } from "../utils/datas.js";
import { temPermissao } from "../utils/permissoes.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { definirCarregando, formularioValido } from "../views/formularios.js";

const REFEICOES = ["Café da manhã", "Lanche da manhã", "Almoço", "Lanche da tarde", "Jantar", "Ceia"];
const ORDENACAO_PT = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

export async function renderizar(container, contexto) {
  container.innerHTML = '<div class="page-loading">Carregando planejamento de cardápios...</div>';
  try {
    const [cardapios, fichas] = await Promise.all([listarCardapios(), listarFichasTecnicas()]);
    const podeGerenciar = temPermissao(contexto.perfil, "cardapios_manage");
    const ativas = fichas.filter((ficha) => ficha.status === "ativa");
    container.innerHTML = `<section class="page-toolbar"><div><h2>Planejamento de Cardápios</h2><p>Organize refeições usando fichas técnicas autorizadas. O planejamento não movimenta o estoque.</p></div>${podeGerenciar ? '<button class="button button-primary" id="novo-cardapio">＋ Novo planejamento</button>' : ""}</section><section class="info-note">Este módulo consulta fichas técnicas para padronizar as preparações. O estoque só muda quando uma produção real é confirmada no módulo correspondente.</section><section class="panel"><div class="filter-row filter-wrap"><label class="search-field"><span>⌕</span><input id="busca-cardapio" type="search" placeholder="Buscar cardápio, refeição ou preparação" aria-label="Buscar cardápios"></label><label class="filter-date">Data<select id="filtro-data-cardapio"><option value="">Todas</option>${[...new Set(cardapios.map((item) => item.data).filter(Boolean))].sort().map((data) => `<option value="${escaparHtml(data)}">${escaparHtml(formatarData(data))}</option>`).join("")}</select></label><label class="filter-date">Ordenar por<select id="ordenar-cardapios"><option value="data-crescente">Data: mais antiga</option><option value="data-decrescente">Data: mais recente</option><option value="cardapio-az">Cardápio: A–Z</option><option value="refeicao-az">Refeição: A–Z</option></select></label><label class="checkbox-row"><input id="incluir-cardapios-inativos" type="checkbox"><span>Incluir inativos</span></label><span class="result-count">${cardapios.length} planejamento(s)</span></div><div id="tabela-cardapios">${montarTabela(cardapios, podeGerenciar)}</div></section>`;
    const atualizar = () => {
      const termo = container.querySelector("#busca-cardapio").value.toLocaleLowerCase("pt-BR");
      const data = container.querySelector("#filtro-data-cardapio").value;
      const ordenacao = container.querySelector("#ordenar-cardapios").value;
      const incluirInativos = container.querySelector("#incluir-cardapios-inativos").checked;
      const lista = cardapios.filter((item) => (incluirInativos || item.status !== "inativo") && (!data || item.data === data)
        && `${item.nome} ${item.refeicao} ${(item.preparacoes || []).map((prep) => prep.fichaNome).join(" ")}`.toLocaleLowerCase("pt-BR").includes(termo));
      container.querySelector("#tabela-cardapios").innerHTML = montarTabela(lista, podeGerenciar, ordenacao);
      ligarAcoes(container, lista, fichas, contexto);
    };
    container.querySelector("#busca-cardapio").addEventListener("input", atualizar);
    container.querySelector("#filtro-data-cardapio").addEventListener("change", atualizar);
    container.querySelector("#ordenar-cardapios").addEventListener("change", atualizar);
    container.querySelector("#incluir-cardapios-inativos").addEventListener("change", atualizar);
    container.querySelector("#novo-cardapio")?.addEventListener("click", () => abrirEditor(null, ativas, contexto, container));
    ligarAcoes(container, cardapios, fichas, contexto);
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Erro ao abrir Planejamento de Cardápios</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-tentar>Atualizar tela</button></div>`;
    container.querySelector("[data-tentar]")?.addEventListener("click", () => renderizar(container, contexto));
  }
}

function montarTabela(cardapios, podeGerenciar, ordenacao = "data-crescente") {
  if (!cardapios.length) return '<div class="empty-state"><span>▦</span><p>Nenhum planejamento de cardápio encontrado.</p></div>';
  const grupos = new Map();
  const dataDirecao = ordenacao === "data-decrescente" ? -1 : 1;
  [...cardapios]
    .sort((a, b) => {
      const ordemData = (a.data || "9999-99-99").localeCompare(b.data || "9999-99-99") * dataDirecao;
      if (ordemData) return ordemData;
      const ordemNome = ORDENACAO_PT.compare(a.nome || "", b.nome || "");
      const ordemRefeicao = ORDENACAO_PT.compare(a.refeicao || "", b.refeicao || "");
      return ordenacao === "cardapio-az" ? ordemNome || ordemRefeicao : ordemRefeicao || ordemNome;
    })
    .forEach((item) => {
      const data = item.data || "";
      if (!grupos.has(data)) grupos.set(data, []);
      grupos.get(data).push(item);
    });
  const linhas = [...grupos.entries()].map(([data, itens]) => `<tr class="table-group-row"><th colspan="6" scope="row">${data ? escaparHtml(formatarData(data)) : "Sem data"}<small class="cell-subtitle">${itens.length} planejamento(s)</small></th></tr>${itens.map((item) => `<tr><td>${escaparHtml(item.refeicao || "—")}</td><td>${escaparHtml(item.nome)}</td><td>${(item.preparacoes || []).map((prep) => escaparHtml(prep.fichaNome)).join(" · ")}</td><td>${(item.preparacoes || []).reduce((soma, prep) => soma + Number(prep.porcoes || 0), 0)}</td><td><span class="status-pill ${item.status === "inativo" ? "status-blocked" : "status-ok"}">${item.status === "inativo" ? "Inativo" : "Ativo"}</span></td><td>${podeGerenciar ? `<div class="table-actions"><button class="button button-small button-secondary" data-editar-cardapio="${escaparHtml(item.id)}">Editar</button><button class="button button-small button-secondary" data-alterar-cardapio="${escaparHtml(item.id)}">${item.status === "inativo" ? "Ativar" : "Inativar"}</button></div>` : "—"}</td></tr>`).join("")}`).join("");
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Refeição</th><th>Cardápio</th><th>Preparações</th><th>Porções planejadas</th><th>Status</th><th>Ações</th></tr></thead><tbody>${linhas}</tbody></table></div>`;
}

function ligarAcoes(container, cardapios, fichas, contexto) {
  if (!temPermissao(contexto.perfil, "cardapios_manage")) return;
  container.querySelectorAll("[data-editar-cardapio]").forEach((botao) => botao.addEventListener("click", () => abrirEditor(cardapios.find((item) => item.id === botao.dataset.editarCardapio), fichas, contexto, container)));
  container.querySelectorAll("[data-alterar-cardapio]").forEach((botao) => botao.addEventListener("click", async () => {
    const item = cardapios.find((registro) => registro.id === botao.dataset.alterarCardapio);
    if (!item) return;
    try { await salvarCardapio(item.id, { ...item, status: item.status === "inativo" ? "ativo" : "inativo" }, contexto.usuario); mostrarToast("Status do planejamento atualizado."); await renderizar(container, contexto); }
    catch (erro) { mostrarToast(erro.message, "erro"); }
  }));
}

function abrirEditor(cardapio, fichas, contexto, container) {
  if (!temPermissao(contexto.perfil, "cardapios_manage")) return mostrarToast("Você não tem permissão para editar cardápios.", "erro");
  if (!fichas.length && !cardapio?.preparacoes?.length) return mostrarToast("Cadastre ou autorize fichas técnicas antes de planejar preparações.", "erro");
  const opcoesFichas = fichas.map((ficha) => `<option value="${escaparHtml(ficha.id)}">${escaparHtml(ficha.nome)} · ${escaparHtml(ficha.categoria)}</option>`).join("");
  const refeicaoOptions = REFEICOES.map((refeicao) => `<option ${cardapio?.refeicao === refeicao ? "selected" : ""}>${refeicao}</option>`).join("");
  const linha = (item = {}) => `<div class="menu-preparation-row"><label>Ficha técnica<select name="preparacao-ficha" required><option value="">Selecione uma ficha</option>${opcoesFichas}</select></label><label>Porções<input name="preparacao-porcoes" type="number" min="1" step="1" required value="${escaparHtml(item.porcoes || 1)}"></label><button class="button button-small button-danger-ghost" type="button" data-remover-preparacao>Remover</button></div>`;
  abrirModal(cardapio ? "Editar planejamento de cardápio" : "Novo planejamento de cardápio", `<form id="form-cardapio" class="form-stack"><p class="info-note">Este registro planeja refeições e reutiliza fichas técnicas. Ele não registra consumo nem baixa saldo.</p><div class="form-grid"><label>Nome do cardápio *<input name="nome" required maxlength="120" value="${escaparHtml(cardapio?.nome || "")}"></label><label>Data *<input name="data" type="date" required value="${escaparHtml(cardapio?.data || "")}"></label><label>Refeição *<select name="refeicao" required>${refeicaoOptions}</select></label><label>Status<select name="status"><option value="ativo" ${cardapio?.status !== "inativo" ? "selected" : ""}>Ativo</option><option value="inativo" ${cardapio?.status === "inativo" ? "selected" : ""}>Inativo</option></select></label></div><section class="ftp-form-section"><div class="panel-heading"><div><h3>Preparações e porções</h3><p>As porções são do planejamento, sem efeito automático no estoque.</p></div><button type="button" class="button button-small button-secondary" id="adicionar-preparacao-cardapio">＋ Preparação</button></div><div id="preparacoes-cardapio">${(cardapio?.preparacoes?.length ? cardapio.preparacoes : [{}]).map(linha).join("")}</div></section><label>Observações<textarea name="observacoes" rows="3" maxlength="1000">${escaparHtml(cardapio?.observacoes || "")}</textarea></label><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-cardapio">Cancelar</button><button type="submit" class="button button-primary">Salvar planejamento</button></div></form>`);
  const form = document.getElementById("form-cardapio");
  const linhas = form.querySelector("#preparacoes-cardapio");
  const configurarLinha = (elemento, registro) => {
    const select = elemento.querySelector('[name="preparacao-ficha"]');
    if (registro?.fichaId && [...select.options].some((option) => option.value === registro.fichaId)) select.value = registro.fichaId;
    elemento.querySelector("[data-remover-preparacao]").addEventListener("click", () => { if (linhas.children.length <= 1) return mostrarToast("O cardápio precisa de uma preparação.", "erro"); elemento.remove(); });
  };
  [...linhas.children].forEach((elemento, indice) => configurarLinha(elemento, cardapio?.preparacoes?.[indice]));
  form.querySelector("#adicionar-preparacao-cardapio").addEventListener("click", () => {
    if (linhas.children.length >= 30) return mostrarToast("Um cardápio pode ter até 30 preparações.", "erro");
    const wrapper = document.createElement("div"); wrapper.innerHTML = linha(); const elemento = wrapper.firstElementChild; linhas.append(elemento); configurarLinha(elemento);
  });
  form.querySelector("#cancelar-cardapio").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault(); if (!formularioValido(form)) return;
    const dados = Object.fromEntries(new FormData(form).entries());
    dados.preparacoes = [...linhas.children].map((elemento) => {
      const fichaId = elemento.querySelector('[name="preparacao-ficha"]').value;
      const ficha = fichas.find((item) => item.id === fichaId) || cardapio?.preparacoes?.find((item) => item.fichaId === fichaId);
      return { fichaId, fichaNome: ficha?.nome || "", porcoes: elemento.querySelector('[name="preparacao-porcoes"]').value };
    });
    const botao = form.querySelector('[type="submit"]'); definirCarregando(botao, true);
    try { await salvarCardapio(cardapio?.id || "", dados, contexto.usuario); fecharModal(); mostrarToast("Planejamento de cardápio salvo."); await renderizar(container, contexto); }
    catch (erro) { mostrarToast(erro.message, "erro"); } finally { definirCarregando(botao, false); }
  });
}
