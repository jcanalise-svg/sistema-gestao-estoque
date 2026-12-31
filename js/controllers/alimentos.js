/* Cadastro, busca, edição e exclusão de alimentos; ajuste de saldo vinculado a lote. */
import { listarAlimentos, salvarAlimento, excluirAlimento, limparCadastroAlimentos } from "../models/alimentos.js";
import { listarLotes, registrarMovimentacao } from "../models/lotes.js";
import { listarOpcoesCatalogo } from "../models/catalogos.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { formatarQuantidade } from "../utils/formatacao.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { dadosDoFormulario, formularioValido, definirCarregando } from "../views/formularios.js";
import { ordenarAlfabeticamente } from "../utils/ordenacao.js";
import { temPermissao } from "../utils/permissoes.js";
import { abrirImportacaoCatalogo } from "./importarCatalogo.js";
import { baixarModeloPlanilha } from "../utils/modeloPlanilha.js";

export async function renderizar(container, contexto) {
  container.innerHTML = '<div class="page-loading">Carregando alimentos...</div>';
  try {
    const [alimentos, lotes] = await Promise.all([listarAlimentos(), listarLotes()]);
    const saldo = new Map();
    lotes.forEach((lote) => saldo.set(lote.alimentoId, (saldo.get(lote.alimentoId) || 0) + Number(lote.quantidade || 0)));
    const podeCriar = temPermissao(contexto.perfil, "alimentos_create");
    const podeEditar = temPermissao(contexto.perfil, "alimentos_edit");
    const podeExcluir = temPermissao(contexto.perfil, "alimentos_delete");
    const categorias = [...new Set(alimentos.map((item) => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
    container.innerHTML = `
      <section class="page-toolbar"><div><h2>Cadastro de alimentos</h2><p>Gerencie os itens e seus parâmetros mínimos.</p></div><div class="toolbar-actions">${podeExcluir ? '<button class="button button-danger-ghost" id="limpar-alimentos">Limpar cadastro</button>' : ""}${podeCriar ? '<button class="button button-secondary" id="importar-catalogo">⇧ Importar catálogo de alimentos</button><button class="button button-secondary" id="baixar-modelo-catalogo">⇩ Baixar modelo</button><button class="button button-primary" id="novo-alimento">＋ Novo alimento</button>' : ""}</div></section>
      <section class="panel"><div class="filter-row"><label class="search-field"><span>⌕</span><input id="busca-alimento" type="search" placeholder="Buscar por nome ou categoria" aria-label="Buscar alimentos"></label><label class="filter-wrap"><span>Categoria</span><select id="filtro-categoria-alimento" aria-label="Filtrar por categoria"><option value="" selected>Selecione…</option><option value="__todas__">Todas</option>${categorias.map((categoria) => `<option value="${escaparHtml(categoria)}">${escaparHtml(categoria)}</option>`).join("")}</select></label><span class="result-count" id="contagem-alimentos">Selecione um filtro</span></div>
      <div id="tabela-alimentos"><div class="empty-state"><span>⌕</span><p>Pesquise um alimento ou selecione uma categoria para exibir os resultados.</p></div></div></section>`;
    container.querySelector("#novo-alimento")?.addEventListener("click", () => abrirFormulario(null, [], contexto, container));
    container.querySelector("#importar-catalogo")?.addEventListener("click", () => abrirImportacaoCatalogo(alimentos, contexto, () => renderizar(container, contexto)));
    container.querySelector("#baixar-modelo-catalogo")?.addEventListener("click", async (evento) => {
      const botao = evento.currentTarget;
      botao.disabled = true;
      try { await baixarModeloPlanilha("catalogo"); }
      catch (erro) { mostrarToast(`Não foi possível baixar o modelo: ${erro.message}`, "erro"); }
      finally { botao.disabled = false; }
    });
    container.querySelector("#limpar-alimentos")?.addEventListener("click", async () => {
      if (!podeExcluir) return;
      const confirmar = window.confirm("Isso excluirá permanentemente todos os cadastros de alimentos. Lotes e movimentações continuarão no histórico, mas deixarão de mostrar o nome do alimento. Deseja continuar?");
      if (!confirmar) return;
      try {
        const removidos = await limparCadastroAlimentos();
        mostrarToast(`${removidos} cadastro(s) de alimento(s) removido(s).`);
        await renderizar(container, contexto);
      } catch (erro) { mostrarToast(erro.message, "erro"); }
    });
    const atualizarLista = () => {
      const termo = container.querySelector("#busca-alimento").value.trim().toLocaleLowerCase("pt-BR");
      const categoria = container.querySelector("#filtro-categoria-alimento").value;
      const temFiltro = Boolean(termo || (categoria && categoria !== "__todas__"));
      const filtrados = alimentos.filter((item) =>
        (!termo || `${item.nome} ${item.categoria}`.toLocaleLowerCase("pt-BR").includes(termo))
        && (!categoria || categoria === "__todas__" || item.categoria === categoria)
      );
      container.querySelector("#tabela-alimentos").innerHTML = temFiltro || categoria === "__todas__"
        ? montarTabela(filtrados, saldo, podeEditar, podeExcluir)
        : '<div class="empty-state"><span>⌕</span><p>Pesquise um alimento ou selecione uma categoria para exibir os resultados.</p></div>';
      container.querySelector("#contagem-alimentos").textContent = temFiltro || categoria === "__todas__" ? `${filtrados.length} de ${alimentos.length} item(ns)` : "Selecione um filtro";
      ligarAcoes(container, alimentos, lotes, contexto);
    };
    container.querySelector("#busca-alimento").addEventListener("input", atualizarLista);
    container.querySelector("#filtro-categoria-alimento").addEventListener("change", atualizarLista);
    ligarAcoes(container, alimentos, lotes, contexto);
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Erro ao carregar alimentos</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-retry>Tentar novamente</button></div>`;
    container.querySelector("[data-retry]")?.addEventListener("click", () => renderizar(container, contexto));
  }
}

function montarTabela(alimentos, saldo, podeEditar, podeExcluir) {
  if (!alimentos.length) return '<div class="empty-state"><span>◈</span><p>Nenhum alimento cadastrado.</p></div>';
  const temAcoes = podeEditar || podeExcluir;
  const linhas = alimentos.map((item) => `<tr><td><strong>${escaparHtml(item.nome)}</strong></td><td>${escaparHtml(item.categoria)}</td><td>${escaparHtml(item.unidade)}</td><td>${formatarQuantidade(item.estoqueMinimo)}</td><td>${formatarQuantidade(saldo.get(item.id) || 0)} ${escaparHtml(item.unidade)}</td>${temAcoes ? `<td><div class="table-actions">${podeEditar ? `<button class="button button-small button-secondary" data-edit="${escaparHtml(item.id)}">Editar</button>` : ""}${podeExcluir ? `<button class="button button-small button-danger-ghost" data-delete="${escaparHtml(item.id)}">Excluir</button>` : ""}</div></td>` : ""}</tr>`);
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Alimento</th><th>Categoria</th><th>Unidade</th><th>Estoque mínimo</th><th>Saldo</th>${temAcoes ? "<th>Ações</th>" : ""}</tr></thead><tbody>${linhas.join("")}</tbody></table></div>`;
}

function ligarAcoes(container, alimentos, lotes, contexto) {
  if (temPermissao(contexto.perfil, "alimentos_edit")) container.querySelectorAll("[data-edit]").forEach((botao) => botao.addEventListener("click", () => abrirFormulario(alimentos.find((item) => item.id === botao.dataset.edit), lotes, contexto, container)));
  if (temPermissao(contexto.perfil, "alimentos_delete")) container.querySelectorAll("[data-delete]").forEach((botao) => botao.addEventListener("click", async () => {
    const alimento = alimentos.find((item) => item.id === botao.dataset.delete);
    if (!alimento || !window.confirm(`Excluir o cadastro de ${alimento.nome}? Os lotes existentes permanecem no histórico.`)) return;
    try { await excluirAlimento(alimento.id); mostrarToast("Alimento excluído."); await renderizar(container, contexto); }
    catch (erro) { mostrarToast(erro.message, "erro"); }
  }));
}

async function abrirFormulario(alimento, todosLotes, contexto, container) {
  const permissao = alimento ? "alimentos_edit" : "alimentos_create";
  if (!temPermissao(contexto.perfil, permissao)) return mostrarToast("Você não tem permissão para esta ação.", "erro");
  const lotes = todosLotes.filter((item) => item.alimentoId === alimento?.id);
  let categorias;
  let unidades;
  try {
    [categorias, unidades] = await Promise.all([listarOpcoesCatalogo("categorias"), listarOpcoesCatalogo("unidades")]);
  } catch (erro) {
    mostrarToast(erro.message, "erro");
    return;
  }
  const categoriaOptions = categorias.map((item) => `<option value="${escaparHtml(item)}" ${alimento?.categoria === item ? "selected" : ""}>${escaparHtml(item)}</option>`).join("");
  const unidadesDisponiveis = alimento?.unidade && !unidades.some((item) => item.toLocaleLowerCase("pt-BR") === alimento.unidade.toLocaleLowerCase("pt-BR")) ? [alimento.unidade, ...unidades] : unidades;
  const unidadeOptions = unidadesDisponiveis.map((item) => `<option value="${escaparHtml(item)}" ${alimento?.unidade === item ? "selected" : ""}>${escaparHtml(item)}</option>`).join("");
  const podeAjustar = temPermissao(contexto.perfil, "estoque_ajustar");
  const loteOptions = ordenarAlfabeticamente(lotes, (item) => item.lote).map((item) => `<option value="${escaparHtml(item.id)}">${escaparHtml(item.lote)} — saldo ${formatarQuantidade(item.quantidade)}</option>`).join("");
  abrirModal(alimento ? "Editar alimento" : "Novo alimento", `
    <form id="form-alimento" class="form-stack">
      <label for="alimento-nome">Nome *</label><input id="alimento-nome" name="nome" required maxlength="120" value="${escaparHtml(alimento?.nome)}">
      <div class="form-grid"><div><label for="alimento-categoria">Categoria *</label><select id="alimento-categoria" name="categoria" required><option value="">Selecione</option>${categoriaOptions}</select></div><div><label for="alimento-unidade">Unidade *</label><select id="alimento-unidade" name="unidade" required><option value="">Selecione</option>${unidadeOptions}</select></div></div>
      <label for="alimento-minimo">Estoque mínimo *</label><input id="alimento-minimo" name="estoqueMinimo" type="number" min="0" step="0.001" data-numeric-positive="zero" required value="${alimento?.estoqueMinimo ?? 0}">
      ${alimento && lotes.length && podeAjustar ? `<div class="form-separator"></div><h3>Ajuste opcional de saldo</h3><p class="muted">O ajuste é aplicado a um lote e gera uma movimentação no histórico.</p><label for="ajuste-lote">Lote</label><select id="ajuste-lote" name="loteAjuste"><option value="">Não ajustar agora</option>${loteOptions}</select><label for="ajuste-saldo">Novo saldo do lote</label><input id="ajuste-saldo" name="novoSaldo" type="number" min="0" step="0.001" data-numeric-positive="zero" placeholder="Informe o saldo final" disabled><small class="muted">O campo será habilitado ao selecionar um lote.</small>` : ""}
      <div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-alimento">Cancelar</button><button class="button button-primary" type="submit">Salvar alimento</button></div>
    </form>`);
  const form = document.getElementById("form-alimento");
  const selectLote = form.querySelector("#ajuste-lote");
  const inputSaldo = form.querySelector("#ajuste-saldo");
  selectLote?.addEventListener("change", () => { inputSaldo.disabled = !selectLote.value; inputSaldo.required = Boolean(selectLote.value); });
  form.querySelector("#cancelar-alimento").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formularioValido(form)) return;
    const botao = form.querySelector('[type="submit"]'); definirCarregando(botao, true);
    try {
      const dados = dadosDoFormulario(form);
      await salvarAlimento({ ...dados, id: alimento?.id }, contexto.usuario);
      if (dados.loteAjuste) {
        await registrarMovimentacao({ loteId: dados.loteAjuste, tipo: "ajuste", quantidade: dados.novoSaldo, observacao: "Ajuste realizado na edição do alimento." }, contexto.usuario);
      }
      fecharModal(); mostrarToast("Alimento salvo com sucesso."); await renderizar(container, contexto);
    } catch (erro) { mostrarToast(erro.message, "erro"); } finally { definirCarregando(botao, false); }
  });
}
