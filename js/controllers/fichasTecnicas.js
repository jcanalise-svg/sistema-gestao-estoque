import { listarAlimentos } from "../models/alimentos.js";
import { listarLotes } from "../models/lotes.js";
import { listarReferenciasFTP } from "../models/referenciasFTP.js";
import { listarAssociacoesReferenciasFTP } from "../models/associacoesReferenciasFTP.js";
import { listarEntradasCatalogo } from "../models/catalogos.js";
import { confirmarProducao, excluirFichaTecnica, excluirPlanejamento, listarFichasTecnicas, listarPlanejamentos, listarProducoes, salvarFichaTecnica, salvarPlanejamento } from "../models/fichasTecnicas.js";
import { calcularFicha, calcularPlanejamento, converterUnidade } from "../utils/fichasTecnicas.js";
import { calcularFatorCorrecao, normalizarTexto } from "../utils/referenciasFTP.js";
import { formatarQuantidade } from "../utils/formatacao.js";
import { formatarDataHora } from "../utils/formatacao.js";
import { temPermissao } from "../utils/permissoes.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { dadosDoFormulario, formularioValido, definirCarregando } from "../views/formularios.js";

const CATEGORIAS_FICHA = ["Prato principal", "Acompanhamento", "Guarnição", "Salada", "Sobremesa", "Bebida", "Molho", "Outro"];

export async function renderizar(container, contexto) {
  container.innerHTML = '<div class="page-loading">Carregando fichas técnicas...</div>';
  try {
    const [fichas, alimentos, lotes, planejamentos, producoes, referenciasFC, referenciasIC, unidadesCatalogo, associacoesFTP] = await Promise.all([
      listarFichasTecnicas(), listarAlimentos(), listarLotes(), listarPlanejamentos(), listarProducoes(),
      temPermissao(contexto.perfil, "ftp_referencias_view") ? listarReferenciasFTP("fc") : Promise.resolve([]),
      temPermissao(contexto.perfil, "ftp_referencias_view") ? listarReferenciasFTP("ic") : Promise.resolve([]),
      listarEntradasCatalogo("unidades"),
      temPermissao(contexto.perfil, "ftp_referencias_view") ? listarAssociacoesReferenciasFTP() : Promise.resolve([])
    ]);
    const referencias = { fc: referenciasFC, ic: referenciasIC, associacoes: new Map(associacoesFTP.map((item) => [item.alimentoId || item.id, item])) };
    const podeGerenciar = temPermissao(contexto.perfil, "ftp_manage");
    const podePlanejar = temPermissao(contexto.perfil, "ftp_plan");
    const podeConfirmar = temPermissao(contexto.perfil, "movimentacoes_create");
    container.innerHTML = `<section class="page-toolbar"><div><h2>Fichas Técnicas de Preparação</h2><p>Padronize preparações, calcule custos e planeje quantidades. Planejar não movimenta o estoque.</p></div><div class="toolbar-actions">${temPermissao(contexto.perfil, "ftp_referencias_view") ? '<button class="button button-secondary" data-page="referencias-ftp">◉ Tabelas de FC e FCy</button>' : ""}${podePlanejar ? '<button class="button button-secondary" id="planejar-producao">▦ Planejar produção</button>' : ""}${podeGerenciar ? '<button class="button button-primary" id="nova-ficha">＋ Nova ficha técnica</button>' : ""}</div></section>
      <section class="ftp-summary-grid"><article class="panel ftp-summary"><span>Fichas ativas</span><strong>${fichas.filter((ficha) => ficha.status === "ativa").length}</strong></article><article class="panel ftp-summary"><span>Planejamentos aguardando produção</span><strong>${planejamentos.filter((item) => item.status === "planejada").length}</strong></article><article class="panel ftp-summary"><span>Estoque</span><strong>Baixa somente após confirmar a produção</strong></article></section>
      <section class="panel"><div class="filter-row filter-wrap"><label class="search-field"><span>⌕</span><input id="buscar-ficha" type="search" placeholder="Buscar preparação" aria-label="Buscar preparação"></label><label class="filter-date">Categoria<select id="filtrar-categoria"><option value="">Todas</option>${CATEGORIAS_FICHA.map((item) => `<option>${escaparHtml(item)}</option>`).join("")}</select></label><label class="checkbox-row"><input id="mostrar-inativas" type="checkbox"><span>Incluir inativas</span></label><span class="result-count">${fichas.length} ficha(s)</span></div><div id="tabela-fichas">${montarTabela(fichas, podeGerenciar, unidadesCatalogo)}</div></section>
      <section class="panel"><div class="panel-heading"><div><h3>Planejamentos de produção</h3><p>Previsões salvas não alteram os saldos dos lotes.</p></div></div><div id="tabela-planejamentos">${montarPlanejamentos(planejamentos, podeConfirmar, contexto.perfil, contexto.usuario.uid)}</div></section>
      <section class="panel"><div class="panel-heading"><div><h3>Histórico de produção real</h3><p>Consumos, perdas, sobras e diferença em relação ao planejado.</p></div></div><div id="tabela-producoes">${montarProducoes(producoes)}</div></section>`;
    const atualizar = () => {
      const termo = container.querySelector("#buscar-ficha").value.toLocaleLowerCase("pt-BR");
      const categoria = container.querySelector("#filtrar-categoria").value;
      const incluirInativas = container.querySelector("#mostrar-inativas").checked;
      const lista = fichas.filter((ficha) => (incluirInativas || ficha.status === "ativa") && (!categoria || ficha.categoria === categoria) && `${ficha.nome} ${ficha.codigo}`.toLocaleLowerCase("pt-BR").includes(termo));
      container.querySelector("#tabela-fichas").innerHTML = montarTabela(lista, podeGerenciar, unidadesCatalogo);
      ligarAcoesFicha(container, lista, fichas, alimentos, referencias, unidadesCatalogo, podeGerenciar, contexto);
    };
    container.querySelector("#buscar-ficha").addEventListener("input", atualizar);
    container.querySelector("#filtrar-categoria").addEventListener("change", atualizar);
    container.querySelector("#mostrar-inativas").addEventListener("change", atualizar);
    container.querySelector("#nova-ficha")?.addEventListener("click", () => abrirEditor(null, alimentos, referencias, unidadesCatalogo, contexto, container));
    container.querySelector("#planejar-producao")?.addEventListener("click", () => abrirPlanejamento(fichas, alimentos, lotes, unidadesCatalogo, contexto, container));
    ligarAcoesFicha(container, fichas, fichas, alimentos, referencias, unidadesCatalogo, podeGerenciar, contexto);
    ligarAcoesPlanejamento(container, planejamentos, fichas, alimentos, lotes, unidadesCatalogo, contexto, podeConfirmar);
    ligarAcoesProducao(container, producoes);
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Erro ao abrir fichas técnicas</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-tentar>Atualizar tela</button></div>`;
    container.querySelector("[data-tentar]")?.addEventListener("click", () => renderizar(container, contexto));
  }
}

function montarTabela(fichas, podeGerenciar, unidadesCatalogo) {
  if (!fichas.length) return '<div class="empty-state"><span>▤</span><p>Nenhuma ficha técnica encontrada.</p></div>';
  const linhas = fichas.map((ficha) => {
    const calculo = calcularFicha(ficha, unidadesCatalogo);
    return `<tr><td><strong>${escaparHtml(ficha.nome)}</strong><small class="cell-subtitle">${escaparHtml(ficha.codigo || "Sem código")}</small></td><td>${escaparHtml(ficha.categoria || "—")}</td><td>${formatarQuantidade(calculo.numeroPorcoes)} porções</td><td>R$ ${moeda(calculo.custoTotal)}</td><td><span class="status-pill ${ficha.status === "ativa" ? "status-ok" : "status-blocked"}">${ficha.status === "ativa" ? "Ativa" : "Inativa"}</span></td><td><div class="table-actions"><button type="button" class="button button-small button-secondary" data-ftp-view="${escaparHtml(ficha.id)}">Visualizar / PDF</button>${podeGerenciar ? `<button type="button" class="button button-small button-secondary" data-ftp-edit="${escaparHtml(ficha.id)}">Editar</button><button type="button" class="button button-small button-secondary" data-ftp-copy="${escaparHtml(ficha.id)}">Duplicar</button><button type="button" class="button button-small button-danger-ghost" data-ftp-toggle="${escaparHtml(ficha.id)}">${ficha.status === "ativa" ? "Inativar" : "Ativar"}</button><button type="button" class="button button-small button-danger-ghost" data-ftp-delete="${escaparHtml(ficha.id)}">Excluir</button>` : ""}</div></td></tr>`;
  });
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Preparação / código</th><th>Categoria</th><th>Rendimento</th><th>Custo total</th><th>Status</th><th>Ações</th></tr></thead><tbody>${linhas.join("")}</tbody></table></div>`;
}

function ligarAcoesFicha(container, lista, todas, alimentos, referencias, unidadesCatalogo, podeGerenciar, contexto) {
  container.querySelectorAll("[data-ftp-view]").forEach((botao) => botao.addEventListener("click", () => visualizarFicha(todas.find((item) => item.id === botao.dataset.ftpView), unidadesCatalogo)));
  if (!podeGerenciar) return;
  container.querySelectorAll("[data-ftp-edit]").forEach((botao) => botao.addEventListener("click", () => {
    const ficha = lista.find((item) => item.id === botao.dataset.ftpEdit);
    if (!ficha) return mostrarToast("Esta ficha não está mais na lista. Atualize a tela e tente novamente.", "erro");
    abrirEditor(ficha, alimentos, referencias, unidadesCatalogo, contexto, container)
      .catch((erro) => mostrarToast(`Não foi possível abrir a ficha: ${erro.message || "erro inesperado"}`, "erro"));
  }));
  container.querySelectorAll("[data-ftp-copy]").forEach((botao) => botao.addEventListener("click", () => {
    const original = lista.find((item) => item.id === botao.dataset.ftpCopy);
    if (!original) return mostrarToast("Esta ficha não está mais na lista. Atualize a tela e tente novamente.", "erro");
    abrirEditor({ ...original, id: "", codigo: "", nome: `${original.nome || ""} (cópia)`, dataElaboracao: "", status: "ativa" }, alimentos, referencias, unidadesCatalogo, contexto, container)
      .catch((erro) => mostrarToast(`Não foi possível abrir a cópia: ${erro.message || "erro inesperado"}`, "erro"));
  }));
  container.querySelectorAll("[data-ftp-toggle]").forEach((botao) => botao.addEventListener("click", async () => {
    const ficha = lista.find((item) => item.id === botao.dataset.ftpToggle);
    if (!ficha) return;
    try { await salvarFichaTecnica(ficha.id, { ...ficha, status: ficha.status === "ativa" ? "inativa" : "ativa" }, contexto.usuario); mostrarToast(ficha.status === "ativa" ? "Ficha inativada." : "Ficha ativada."); await renderizar(container, contexto); }
    catch (erro) { mostrarToast(erro.message, "erro"); }
  }));
  container.querySelectorAll("[data-ftp-delete]").forEach((botao) => botao.addEventListener("click", async () => {
    const ficha = lista.find((item) => item.id === botao.dataset.ftpDelete);
    if (!ficha) return mostrarToast("Esta ficha não está mais na lista. Atualize a tela e tente novamente.", "erro");
    if (!window.confirm(`Excluir definitivamente a ficha “${ficha.nome}”? Cardápios e registros de produção antigos podem continuar mostrando o nome salvo da preparação.`)) return;
    botao.disabled = true;
    try {
      await excluirFichaTecnica(ficha.id);
      mostrarToast("Ficha técnica excluída.");
      await renderizar(container, contexto);
    } catch (erro) {
      mostrarToast(erro.message, "erro");
      botao.disabled = false;
    }
  }));
}

async function abrirEditor(ficha, alimentos, referencias, unidadesCatalogo, contexto, container) {
  if (!temPermissao(contexto.perfil, "ftp_manage")) return mostrarToast("Você não tem permissão para editar fichas técnicas.", "erro");
  const ehUnidadeMonetaria = (unidade) => ["r$", "brl"].includes(String(unidade || "").trim().toLocaleLowerCase("pt-BR"));
  const unidadesCatalogadas = unidadesCatalogo.filter((item) => !ehUnidadeMonetaria(item.nome));
  const alimentoOptions = alimentos.map((item) => `<option value="${escaparHtml(item.id)}" data-unidade="${escaparHtml(item.unidade)}">${escaparHtml(item.nome)} (${escaparHtml(item.unidade)})</option>`).join("");
  const dados = ficha || { status: "ativa", ingredientes: [{}], nutricional: {} };
  const unidadesPorcao = [...new Set(["g", "kg", "L", "mL", "un", ...unidadesCatalogadas.map((item) => item.nome)].filter((unidade) => unidade && !ehUnidadeMonetaria(unidade)))];
  const unidadesFicha = [...new Set([...unidadesPorcao, "mg", ...alimentos.map((item) => item.unidade).filter((unidade) => unidade && !ehUnidadeMonetaria(unidade)), dados.pesoUnidade].filter((unidade) => unidade && !ehUnidadeMonetaria(unidade)))];
  const unidadePorcaoInicial = unidadesPorcao.includes(dados.pesoUnidade) ? dados.pesoUnidade : (unidadesPorcao.includes("g") ? "g" : unidadesPorcao[0] || "g");
  const opcoesUnidadePorcao = unidadesPorcao.map((unidade) => `<option ${unidade === unidadePorcaoInicial ? "selected" : ""}>${escaparHtml(unidade)}</option>`).join("");
  const opcoesUnidade = unidadesFicha.map((unidade) => `<option>${escaparHtml(unidade)}</option>`).join("");
  const ingredienteHtml = (item = {}) => `<div class="ftp-ingredient-row"><label>Alimento existente<select name="ing-alimento" required><option value="">Selecione</option>${alimentoOptions}</select></label><label>PB<input name="ing-pb" type="number" min="0" step="0.001" required value="${escaparHtml(item.pesoBruto ?? "")}"></label><label>PL<input name="ing-pl" type="number" min="0" step="0.001" required value="${escaparHtml(item.pesoLiquido ?? "")}"></label><label>Unidade<select name="ing-unidade">${opcoesUnidade}</select></label><label class="ftp-price-field">Preço de compra por unidade<span class="ftp-currency-field"><span aria-hidden="true">R$</span><input name="ing-preco" type="number" min="0" step="0.01" inputmode="decimal" aria-label="Preço de compra em reais" value="${escaparHtml(item.precoUnitario ?? 0)}"></span></label><label>Unidade do preço<select name="ing-unidade-preco">${opcoesUnidade}</select></label><label class="ftp-ingredient-notes">Observações<input name="ing-observacoes" maxlength="300" value="${escaparHtml(item.observacoes || "")}"></label><section class="ftp-reference-row"><h4>Fatores de correção e cocção</h4><div class="form-grid"><label>FC · referência<select name="ing-ref-fc"><option value="">Sem referência de FC</option></select><input name="ing-fc-manual" type="number" min="0.001" step="0.001" inputmode="decimal" placeholder="FC manual" aria-label="FC manual"></label><label>FCy · referência<select name="ing-ref-ic"><option value="">Sem referência de FCy</option></select><input name="ing-fcy-manual" type="number" min="0.001" step="0.001" inputmode="decimal" placeholder="FCy manual" aria-label="FCy manual"></label></div><p class="ftp-reference-summary" data-reference-summary aria-live="polite"></p></section><button type="button" class="button button-small button-danger-ghost" data-remove-ingredient>Remover ingrediente</button></div>`;
  const categorias = CATEGORIAS_FICHA.map((item) => `<option ${dados.categoria === item ? "selected" : ""}>${item}</option>`).join("");
  abrirModal(ficha ? "Editar ficha técnica" : "Nova ficha técnica", `<form id="form-ftp" class="form-stack ftp-form">
    <section class="ftp-form-section"><h3>Identificação e rendimento</h3><div class="form-grid"><label>Nome da preparação *<input name="nome" required maxlength="120" value="${escaparHtml(dados.nome || "")}"></label><label>Categoria *<select name="categoria" required><option value="">Selecione</option>${categorias}</select></label></div><label>Descrição<textarea name="descricao" rows="2" maxlength="1200">${escaparHtml(dados.descricao || "")}</textarea></label><div class="form-grid"><label>Unidade da porção<select name="pesoUnidade">${opcoesUnidadePorcao}</select></label><label>Porções da receita *<input name="porcoesPlanejadas" type="number" min="1" step="1" required value="${escaparHtml(dados.porcoesPlanejadas ?? 0)}"></label><label>Peso da porção<input name="pesoPorcao" type="number" min="0" step="0.1" value="${escaparHtml(dados.pesoPorcao || "")}"></label><label>Rendimento final (calculado)<input name="rendimentoFinal" type="number" min="0" step="0.1" readonly value="${escaparHtml(dados.rendimentoFinal || "")}"><small>Porções × peso da porção; se vazio, soma os pesos líquidos e aplica os FCy selecionados.</small></label></div><div class="form-grid"><label>Pré-preparo (min)<input name="tempoPrePreparo" type="number" min="0" step="1" value="${escaparHtml(dados.tempoPrePreparo || 0)}"></label><label>Preparo (min)<input name="tempoPreparo" type="number" min="0" step="1" value="${escaparHtml(dados.tempoPreparo || 0)}"></label><label>Responsável técnico<input name="responsavelTecnico" maxlength="120" value="${escaparHtml(dados.responsavelTecnico || contexto.usuario.nome || "")}"></label><label>Status<select name="status"><option value="inativa" ${dados.status === "inativa" ? "selected" : ""}>Inativa</option><option value="ativa" ${dados.status !== "inativa" ? "selected" : ""}>Ativa</option></select></label></div><label>Equipamentos e utensílios<textarea name="equipamentos" rows="2" maxlength="1000">${escaparHtml(dados.equipamentos || "")}</textarea></label></section>
    <section class="ftp-form-section"><div class="panel-heading"><div><h3>Ingredientes, FC e FCy</h3><p>Ao escolher o alimento, os fatores correspondentes são buscados nas tabelas. PB e PL permanecem editáveis.</p></div><button type="button" class="button button-small button-secondary" id="adicionar-ingrediente">＋ Ingrediente</button></div><div id="ftp-ingredients">${(dados.ingredientes?.length ? dados.ingredientes : [{}]).map(ingredienteHtml).join("")}</div></section>
    <section class="ftp-form-section"><h3>Modo de preparo</h3><label>Etapas<textarea name="modoPreparo" rows="5" maxlength="5000" placeholder="Descreva as etapas em sequência">${escaparHtml(dados.modoPreparo || "")}</textarea></label><label>Armazenamento, conservação e cuidados higiênico-sanitários<textarea name="orientacoes" rows="3" maxlength="1500">${escaparHtml(dados.orientacoes || "")}</textarea></label></section>
    <section class="ftp-form-section"><h3>Informação nutricional por porção</h3><p class="muted">Preencha somente valores de fonte conhecida. Campos vazios permanecem sem informação.</p><div class="form-grid ftp-nutrition">${[["energiaKcal","Energia (kcal)"],["carboidratos","Carboidratos (g)"],["proteinas","Proteínas (g)"],["lipidios","Lipídios (g)"],["fibras","Fibras (g)"],["sodio","Sódio (mg)"]].map(([chave, rotulo]) => `<label>${rotulo}<input type="number" name="nutri-${chave}" min="0" step="0.01" value="${escaparHtml(dados.nutricional?.[chave] ?? "")}"></label>`).join("")}</div><label>Origem dos dados nutricionais<input name="nutricionalFonte" maxlength="300" value="${escaparHtml(dados.nutricionalFonte || "")}" placeholder="Tabela, rótulo ou cálculo documentado"></label></section>
    <div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-ftp">Cancelar</button><button type="submit" class="button button-primary">Salvar ficha técnica</button></div>
  </form>`);
  const form = document.getElementById("form-ftp");
  const ingredients = form.querySelector("#ftp-ingredients");
  const campoPorcoes = form.querySelector('[name="porcoesPlanejadas"]');
  const campoPesoPorcao = form.querySelector('[name="pesoPorcao"]');
  const campoUnidadePorcao = form.querySelector('[name="pesoUnidade"]');
  const campoRendimento = form.querySelector('[name="rendimentoFinal"]');
  let unidadePorcaoAtual = campoUnidadePorcao.value || "g";
  const atualizarRendimento = () => {
    const porcoes = Number(campoPorcoes.value);
    const pesoPorcao = Number(campoPesoPorcao.value);
    let rendimento = null;
    const unidadeRendimento = campoUnidadePorcao.value || "g";
    if (porcoes > 0 && pesoPorcao > 0) {
      rendimento = porcoes * pesoPorcao;
    } else {
      const linhas = [...ingredients.children];
      const itens = linhas.map((linha) => ({
        linha,
        pesoLiquido: Number(linha.querySelector('[name="ing-pl"]').value),
        unidade: linha.querySelector('[name="ing-unidade"]').value
      }));
      if (itens.length && itens.every((item) => item.pesoLiquido > 0 && item.unidade)) {
        try {
          rendimento = itens.reduce((total, item) => {
            const linha = item.linha;
            const referencia = referencias.ic.find((ref) => ref.id === linha.querySelector('[name="ing-ref-ic"]').value);
            const indiceCoccao = Number(referencia?.indiceCoccao || linha.querySelector('[name="ing-fcy-manual"]').value || 1);
            if (!Number.isFinite(indiceCoccao) || indiceCoccao <= 0) throw new Error("FCy incompleto");
            return total + converterUnidade(item.pesoLiquido * indiceCoccao, item.unidade, unidadeRendimento, unidadesCatalogadas);
          }, 0);
        } catch {
          rendimento = null;
        }
      }
    }
    campoRendimento.value = rendimento === null ? "" : String(Number(rendimento.toFixed(1)));
  };
  const resolverUnidadeAlimento = (alimento) => {
    const disponivel = (valor) => unidadesFicha.find((unidade) => String(unidade).toLocaleLowerCase("pt-BR") === String(valor || "").trim().toLocaleLowerCase("pt-BR"));
    const unidadeCadastrada = disponivel(alimento?.unidade);
    if (unidadeCadastrada) return unidadeCadastrada;
    const unidadeNoNome = String(alimento?.nome || "").match(/\(([^()]+)\)\s*$/)?.[1];
    return disponivel(unidadeNoNome) || "g";
  };
  const atualizarUnidade = (linha, manter = false) => {
    if (!manter) {
      const alimentoId = linha.querySelector('[name="ing-alimento"]').value;
      const alimento = alimentos.find((item) => item.id === alimentoId);
      linha.querySelector('[name="ing-unidade"]').value = resolverUnidadeAlimento(alimento);
      linha.querySelector('[name="ing-unidade-preco"]').value = linha.querySelector('[name="ing-unidade"]').value;
    }
  };
  const configurarReferencias = (linha, item = {}, manter = true) => {
    const alimentoId = linha.querySelector('[name="ing-alimento"]').value;
    const alimentoNome = alimentos.find((alimento) => alimento.id === alimentoId)?.nome || "";
    const selectFC = linha.querySelector('[name="ing-ref-fc"]');
    const selectIC = linha.querySelector('[name="ing-ref-ic"]');
    const campoFCManual = linha.querySelector('[name="ing-fc-manual"]');
    const campoFCyManual = linha.querySelector('[name="ing-fcy-manual"]');
    const associacao = referencias.associacoes?.get(alimentoId);
    const idFC = manter ? (item.fcReferencia?.id || associacao?.fcReferenciaId || selectFC.value) : (associacao?.fcReferenciaId || "");
    const idIC = manter ? (item.icReferencia?.id || associacao?.fcyReferenciaId || selectIC.value) : (associacao?.fcyReferenciaId || "");
    selectFC.innerHTML = `<option value="">Sem FC na tabela</option>${opcoesReferencia(referencias.fc, alimentoNome, idFC, "fc")}`;
    selectIC.innerHTML = `<option value="">Sem FCy na tabela</option>${opcoesReferencia(referencias.ic, alimentoNome, idIC, "fcy")}`;
    if (idFC) selectFC.value = idFC;
    if (idIC) selectIC.value = idIC;
    campoFCManual.value = item.fcManual ?? "";
    campoFCyManual.value = item.fcyManual ?? "";
    const resumo = linha.querySelector("[data-reference-summary]");
    const atualizarResumo = () => {
      const fcRef = referencias.fc.find((ref) => ref.id === selectFC.value);
      const fcyRef = referencias.ic.find((ref) => ref.id === selectIC.value);
      campoFCManual.hidden = Boolean(fcRef);
      campoFCyManual.hidden = Boolean(fcyRef);
      resumo.textContent = [fcRef ? `FC ${Number(fcRef.fatorCorrecao).toFixed(2)} · ${fcRef.metodo || "referência"}` : campoFCManual.value ? `FC manual ${Number(campoFCManual.value).toFixed(3)}` : "FC calculado por PB ÷ PL", fcyRef ? `FCy ${Number(fcyRef.indiceCoccao).toFixed(2)} · ${fcyRef.metodo || "referência"}` : campoFCyManual.value ? `FCy manual ${Number(campoFCyManual.value).toFixed(3)}` : "FCy padrão 1,00"].join("  |  ");
      atualizarRendimento();
    };
    [selectFC, selectIC, campoFCManual, campoFCyManual].forEach((campo) => {
      campo.addEventListener("change", atualizarResumo);
      campo.addEventListener("input", atualizarResumo);
    });
    atualizarResumo();
  };
  [...ingredients.children].forEach((linha, indice) => {
    const item = dados.ingredientes?.[indice];
    if (item?.alimentoId) linha.querySelector('[name="ing-alimento"]').value = item.alimentoId;
    const alimentoDaLinha = alimentos.find((alimento) => alimento.id === linha.querySelector('[name="ing-alimento"]').value);
    const unidadeSalva = unidadesFicha.find((unidade) => String(unidade).toLocaleLowerCase("pt-BR") === String(item?.unidade || "").trim().toLocaleLowerCase("pt-BR"));
    const unidadeIngrediente = unidadeSalva || resolverUnidadeAlimento(alimentoDaLinha);
    const unidadePrecoSalva = unidadesFicha.find((unidade) => String(unidade).toLocaleLowerCase("pt-BR") === String(item?.unidadePreco || "").trim().toLocaleLowerCase("pt-BR"));
    linha.querySelector('[name="ing-unidade"]').value = unidadeIngrediente;
    linha.querySelector('[name="ing-unidade-preco"]').value = unidadePrecoSalva || unidadeIngrediente;
    linha.querySelector('[name="ing-alimento"]').addEventListener("change", () => { atualizarUnidade(linha); configurarReferencias(linha, {}, false); });
    configurarReferencias(linha, item || {}, true);
    linha.querySelector("[data-remove-ingredient]").addEventListener("click", () => { if (ingredients.children.length <= 1) return mostrarToast("A ficha precisa de pelo menos um ingrediente.", "erro"); linha.remove(); atualizarRendimento(); });
  });
  [campoPorcoes, campoPesoPorcao].forEach((campo) => {
    campo.addEventListener("input", atualizarRendimento);
    campo.addEventListener("change", atualizarRendimento);
  });
  campoUnidadePorcao.addEventListener("change", () => {
    const novaUnidade = campoUnidadePorcao.value;
    if (!novaUnidade || novaUnidade === unidadePorcaoAtual) return;
    const unidadeAnterior = unidadePorcaoAtual;
    if (campoPesoPorcao.value !== "") {
      try {
        const convertido = converterUnidade(Number(campoPesoPorcao.value), unidadeAnterior, novaUnidade, unidadesCatalogadas);
        campoPesoPorcao.value = String(Number(convertido.toFixed(6)));
      } catch {
        campoPesoPorcao.value = "0";
        campoRendimento.value = "0";
        unidadePorcaoAtual = novaUnidade;
        mostrarToast(`Não há conversão cadastrada entre ${unidadeAnterior} e ${novaUnidade}. Peso e rendimento foram zerados.`, "erro");
        return;
      }
    }
    unidadePorcaoAtual = novaUnidade;
    atualizarRendimento();
  });
  ingredients.addEventListener("input", atualizarRendimento);
  ingredients.addEventListener("change", atualizarRendimento);
  atualizarRendimento();
  requestAnimationFrame(atualizarRendimento);
  form.querySelector("#adicionar-ingrediente").addEventListener("click", () => {
    if (ingredients.children.length >= 100) return mostrarToast("Uma ficha pode ter até 100 ingredientes.", "erro");
    const temp = document.createElement("div"); temp.innerHTML = ingredienteHtml(); const linha = temp.firstElementChild; ingredients.append(linha);
    linha.querySelector('[name="ing-alimento"]').addEventListener("change", () => { atualizarUnidade(linha); configurarReferencias(linha, {}, false); });
    configurarReferencias(linha, {}, false);
    linha.querySelector("[data-remove-ingredient]").addEventListener("click", () => { if (ingredients.children.length <= 1) return mostrarToast("A ficha precisa de pelo menos um ingrediente.", "erro"); linha.remove(); atualizarRendimento(); });
    atualizarRendimento();
  });
  form.querySelector("#cancelar-ftp").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault(); if (!formularioValido(form)) return;
    const dadosForm = dadosDoFormulario(form);
    dadosForm.rendimentoUnidade = dadosForm.pesoUnidade;
    const linhasIngrediente = [...ingredients.children];
    dadosForm.ingredientes = linhasIngrediente.map((linha) => {
      const alimentoId = linha.querySelector('[name="ing-alimento"]').value;
      const alimento = alimentos.find((item) => item.id === alimentoId);
      const pesoBruto = Number(linha.querySelector('[name="ing-pb"]').value);
      const pesoLiquido = Number(linha.querySelector('[name="ing-pl"]').value);
      const fcReferencia = referencias.fc.find((ref) => ref.id === linha.querySelector('[name="ing-ref-fc"]').value);
      const icReferencia = referencias.ic.find((ref) => ref.id === linha.querySelector('[name="ing-ref-ic"]').value);
      const fcManual = fcReferencia ? null : Number(linha.querySelector('[name="ing-fc-manual"]').value) || null;
      const fcyManual = icReferencia ? null : Number(linha.querySelector('[name="ing-fcy-manual"]').value) || null;
      const fcValorUsado = fcReferencia?.fatorCorrecao ?? fcManual ?? (pesoBruto > 0 && pesoLiquido > 0 ? calcularFatorCorrecao(pesoBruto, pesoLiquido) : null);
      const icValorUsado = icReferencia?.indiceCoccao ?? fcyManual;
      const unidade = linha.querySelector('[name="ing-unidade"]').value;
      return {
        alimentoId, alimentoNome: alimento?.nome || "", unidade,
        pesoBruto, pesoLiquido, unidadePreco: linha.querySelector('[name="ing-unidade-preco"]').value,
        precoUnitario: linha.querySelector('[name="ing-preco"]').value, observacoes: linha.querySelector('[name="ing-observacoes"]').value,
        fcManual, fcyManual,
        fcReferencia: fcReferencia ? snapshotReferencia("fc", fcReferencia) : null, icReferencia: icReferencia ? snapshotReferencia("ic", icReferencia) : null,
        fcMedido: null, icMedido: null,
        fcUtilizado: fcValorUsado ? { origem: fcReferencia ? "referencia" : "ficha", valor: fcValorUsado, ...(fcReferencia ? { referenciaId: fcReferencia.id } : {}) } : { origem: "ficha" },
        icUtilizado: icValorUsado ? { origem: "referencia", valor: icValorUsado, referenciaId: icReferencia.id } : { origem: "ficha" }
      };
    });
    dadosForm.nutricional = Object.fromEntries(["energiaKcal", "carboidratos", "proteinas", "lipidios", "fibras", "sodio"].map((key) => [key, dadosForm[`nutri-${key}`]]));
    const botao = form.querySelector('[type="submit"]'); definirCarregando(botao, true);
    try { await salvarFichaTecnica(ficha?.id || "", dadosForm, contexto.usuario); fecharModal(); mostrarToast("Ficha técnica salva."); await renderizar(container, contexto); }
    catch (erro) { mostrarToast(erro.message, "erro"); }
    finally { definirCarregando(botao, false); }
  });
}

function visualizarFicha(ficha, unidadesCatalogo) {
  if (!ficha) return;
  const calculo = calcularFicha(ficha, unidadesCatalogo);
  const nutri = ficha.nutricional || {};
  const por100 = String(ficha.pesoUnidade || "").toLocaleLowerCase("pt-BR") === "g" && Number(ficha.pesoPorcao) > 0
    ? Object.fromEntries(Object.entries(nutri).map(([chave, valor]) => [chave, valor === null ? null : Number(valor) * 100 / Number(ficha.pesoPorcao)]))
    : null;
  const historico = (ficha.historico || []).map((item) => `<li>Versão ${Number(item.versao || 0)} · ${escaparHtml(item.alteradoEm || "")} · ${escaparHtml(item.alteradoPor || "Usuário")}</li>`).join("");
  abrirModal(ficha.nome, `<article class="ftp-print" id="ftp-print"><header class="ftp-print-header"><strong>SIGUAN· Sistema de Gestão da UAN</strong><span>${escaparHtml(ficha.codigo || "")}</span></header><h1>${escaparHtml(ficha.nome)}</h1><p>${escaparHtml(ficha.categoria || "")} · ${escaparHtml(ficha.descricao || "")}</p><div class="ftp-detail-grid"><span>Porções planejadas<strong>${formatarQuantidade(ficha.porcoesPlanejadas)}</strong></span><span>Porções pelo rendimento<strong>${formatarQuantidade(calculo.numeroPorcoes)}</strong></span><span>Rendimento<strong>${formatarQuantidade(ficha.rendimentoFinal)} ${escaparHtml(ficha.rendimentoUnidade || "")}</strong></span><span>Peso da porção<strong>${formatarQuantidade(ficha.pesoPorcao)} ${escaparHtml(ficha.pesoUnidade || "")}</strong></span><span>Peso bruto total<strong>${calculo.pesoBrutoTotal === null ? "Unidades incompatíveis" : `${formatarQuantidade(calculo.pesoBrutoTotal)} ${escaparHtml(ficha.ingredientes?.[0]?.unidade || "")}`}</strong></span><span>Peso líquido total<strong>${calculo.pesoLiquidoTotal === null ? "Unidades incompatíveis" : `${formatarQuantidade(calculo.pesoLiquidoTotal)} ${escaparHtml(ficha.ingredientes?.[0]?.unidade || "")}`}</strong></span><span>Tempo total<strong>${Number(ficha.tempoPrePreparo || 0) + Number(ficha.tempoPreparo || 0)} min</strong></span><span>Custo total<strong>R$ ${moeda(calculo.custoTotal)}</strong></span><span>Custo por porção<strong>R$ ${moeda(calculo.custoPorPorcao)}</strong></span><span>Custo por kg / L<strong>${calculo.custoPorKgLitro === null ? "—" : `R$ ${moeda(calculo.custoPorKgLitro)}`}</strong></span><span>FC médio<strong>${calculo.fatorCorrecaoMedio ? calculo.fatorCorrecaoMedio.toFixed(3) : "—"}</strong></span><span>FCy médio<strong>${calculo.indiceCoccao ? calculo.indiceCoccao.toFixed(3) : "—"}</strong></span></div><h2>Ingredientes</h2><div class="table-wrap"><table class="data-table"><thead><tr><th>Alimento</th><th>PB</th><th>PL</th><th>FC</th><th>Preço/un.</th><th>Custo</th></tr></thead><tbody>${calculo.ingredientes.map((item) => `<tr><td>${escaparHtml(item.alimentoNome || "")}</td><td>${formatarQuantidade(item.pesoBruto)} ${escaparHtml(item.unidade)}</td><td>${formatarQuantidade(item.pesoLiquido)} ${escaparHtml(item.unidade)}</td><td>${item.fatorCorrecao ? item.fatorCorrecao.toFixed(3) : "—"}</td><td>R$ ${moeda(item.precoUnitario)} / ${escaparHtml(item.unidadePreco)}</td><td>R$ ${moeda(item.custoTotal)}</td></tr>`).join("")}</tbody></table></div><h2>Modo de preparo</h2><p class="ftp-preserve-lines">${escaparHtml(ficha.modoPreparo || "Não informado")}</p><h2>Equipamentos e orientações</h2><p class="ftp-preserve-lines">${escaparHtml([ficha.equipamentos, ficha.orientacoes].filter(Boolean).join("\n\n") || "Não informado")}</p><h2>Informação nutricional por porção</h2><p>Energia: ${fmtNutri(nutri.energiaKcal, "kcal")} · Carboidratos: ${fmtNutri(nutri.carboidratos, "g")} · Proteínas: ${fmtNutri(nutri.proteinas, "g")} · Lipídios: ${fmtNutri(nutri.lipidios, "g")} · Fibras: ${fmtNutri(nutri.fibras, "g")} · Sódio: ${fmtNutri(nutri.sodio, "mg")}</p>${por100 ? `<h3>Estimativa matemática por 100 g da porção informada</h3><p>Energia: ${fmtNutri(por100.energiaKcal, "kcal")} · Carboidratos: ${fmtNutri(por100.carboidratos, "g")} · Proteínas: ${fmtNutri(por100.proteinas, "g")} · Lipídios: ${fmtNutri(por100.lipidios, "g")} · Fibras: ${fmtNutri(por100.fibras, "g")} · Sódio: ${fmtNutri(por100.sodio, "mg")}</p>` : ""}<small>Origem: ${escaparHtml(ficha.nutricionalFonte || "Não informada")}. Responsável técnico: ${escaparHtml(ficha.responsavelTecnico || "Não informado")}.</small><h2>Histórico de versões</h2><ul>${historico || "<li>Versão inicial</li>"}</ul><footer>Versão ${Number(ficha.versao || 1)} · Elaborada ${escaparHtml(ficha.dataElaboracao || "")} · Atualizada ${escaparHtml(formatarDataHora(ficha.updatedAt))}</footer></article><div class="modal-actions ftp-screen-actions"><button type="button" class="button button-secondary" id="fechar-ftp-detalhe">Fechar</button><button type="button" class="button button-primary" id="imprimir-ficha">Imprimir / salvar PDF</button></div>`);
  document.getElementById("fechar-ftp-detalhe").addEventListener("click", fecharModal);
  document.getElementById("imprimir-ficha").addEventListener("click", () => window.print());
}

function abrirPlanejamento(fichas, alimentos, lotes, unidadesCatalogo, contexto, container) {
  if (!temPermissao(contexto.perfil, "ftp_plan")) return mostrarToast("Você não tem permissão para planejar produção.", "erro");
  const ativas = fichas.filter((item) => item.status === "ativa");
  if (!ativas.length) return mostrarToast("Cadastre ou ative uma ficha técnica antes de planejar.", "erro");
  abrirModal("Planejar produção", `<form id="form-planejar-ftp" class="form-stack"><p class="info-note">A previsão consulta o saldo disponível, mas não altera o estoque. Confirme a produção separadamente para registrar consumo real.</p><label>Ficha técnica<select name="fichaId" required><option value="">Selecione</option>${ativas.map((ficha) => `<option value="${escaparHtml(ficha.id)}">${escaparHtml(ficha.nome)}</option>`).join("")}</select></label><label>Quantidade desejada de porções<input name="porcoes" type="number" min="1" step="1" required></label><div id="previsao-ftp"></div><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-planejamento">Cancelar</button><button type="submit" class="button button-primary">Salvar planejamento</button></div></form>`);
  const form = document.getElementById("form-planejar-ftp");
  const fichaSelect = form.elements.fichaId; const porcoesInput = form.elements.porcoes; const preview = form.querySelector("#previsao-ftp");
  let atual = null;
  const desenhar = () => {
    const ficha = ativas.find((item) => item.id === fichaSelect.value);
    if (!ficha || !porcoesInput.value) { preview.innerHTML = ""; atual = null; return; }
    try {
      atual = calcularPlanejamento(ficha, porcoesInput.value, lotes, alimentos, unidadesCatalogo);
      preview.innerHTML = `<div class="ftp-plan-preview"><strong>Necessidade para ${formatarQuantidade(atual.porcoesDesejadas)} porções</strong><div class="table-wrap"><table class="data-table"><thead><tr><th>Ingrediente</th><th>Necessário</th><th>Disponível</th><th>Comprar</th><th>Status</th></tr></thead><tbody>${atual.ingredientes.map((item) => `<tr><td>${escaparHtml(item.alimentoNome)}</td><td>${formatarQuantidade(item.necessario)} ${escaparHtml(item.unidadeEstoque)}</td><td>${formatarQuantidade(item.disponivel)} ${escaparHtml(item.unidadeEstoque)}</td><td>${formatarQuantidade(item.adquirir)} ${escaparHtml(item.unidadeEstoque)}</td><td>${item.suficiente ? "Suficiente" : "Insuficiente"}</td></tr>`).join("")}</tbody></table></div><p>${atual.pronto ? "Todos os ingredientes estão disponíveis." : "Há ingredientes para comprar ou completar antes da produção."}</p></div>`;
    } catch (erro) { preview.textContent = erro.message; atual = null; }
  };
  fichaSelect.addEventListener("change", desenhar); porcoesInput.addEventListener("input", desenhar);
  form.querySelector("#cancelar-planejamento").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault(); if (!formularioValido(form) || !atual) return;
    const botao = form.querySelector('[type="submit"]'); definirCarregando(botao, true);
    try { await salvarPlanejamento(atual, contexto.usuario); fecharModal(); mostrarToast("Planejamento salvo; o estoque não foi alterado."); await renderizar(container, contexto); }
    catch (erro) { mostrarToast(erro.message, "erro"); } finally { definirCarregando(botao, false); }
  });
}

function montarPlanejamentos(planejamentos, podeConfirmar, perfil, usuarioUid) {
  const pendentes = planejamentos.filter((item) => item.status === "planejada");
  if (!pendentes.length) return '<div class="empty-state compact"><p>Nenhum planejamento aguardando produção.</p></div>';
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Preparação</th><th>Porções</th><th>Data</th><th>Responsável</th><th>Ações</th></tr></thead><tbody>${pendentes.map((item) => {
    const podeExcluir = temPermissao(perfil, "ftp_manage") || (temPermissao(perfil, "ftp_plan") && item.createdBy === usuarioUid);
    return `<tr><td>${escaparHtml(item.fichaNome)}</td><td>${formatarQuantidade(item.porcoesDesejadas)}</td><td>${escaparHtml(formatarDataHora(item.createdAt))}</td><td>${escaparHtml(item.responsavelNome || "—")}</td><td><div class="table-actions">${podeConfirmar ? `<button type="button" class="button button-small button-primary" data-producao="${escaparHtml(item.id)}">Registrar produção real</button>` : ""}${podeExcluir ? `<button type="button" class="button button-small button-danger-ghost" data-excluir-planejamento="${escaparHtml(item.id)}">Excluir</button>` : ""}${!podeConfirmar && !podeExcluir ? "Sem permissão para alterar" : ""}</div></td></tr>`;
  }).join("")}</tbody></table></div>`;
}

function ligarAcoesPlanejamento(container, planejamentos, fichas, alimentos, lotes, unidadesCatalogo, contexto, podeConfirmar) {
  if (podeConfirmar) container.querySelectorAll("[data-producao]").forEach((botao) => botao.addEventListener("click", () => {
    const planejamento = planejamentos.find((item) => item.id === botao.dataset.producao);
    if (!planejamento || planejamento.status !== "planejada") return;
    abrirConfirmacaoProducao(planejamento, fichas.find((item) => item.id === planejamento.fichaId), alimentos, lotes, unidadesCatalogo, contexto, container);
  }));
  container.querySelectorAll("[data-excluir-planejamento]").forEach((botao) => botao.addEventListener("click", async () => {
    const planejamento = planejamentos.find((item) => item.id === botao.dataset.excluirPlanejamento);
    if (!planejamento || planejamento.status !== "planejada") return mostrarToast("Este planejamento já foi produzido ou removido. Atualize a tela.", "erro");
    if (!window.confirm(`Excluir o planejamento de ${planejamento.fichaNome}? O estoque não será alterado.`)) return;
    botao.disabled = true;
    try {
      await excluirPlanejamento(planejamento.id);
      mostrarToast("Planejamento de produção excluído.");
      await renderizar(container, contexto);
    } catch (erro) {
      mostrarToast(erro.message, "erro");
      botao.disabled = false;
    }
  }));
}

function montarProducoes(producoes) {
  if (!producoes.length) return '<div class="empty-state compact"><p>Nenhuma produção foi confirmada.</p></div>';
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Data / preparação</th><th>Porções planejadas</th><th>Produzidas</th><th>Perdas</th><th>Sobras</th><th>Responsável</th><th>Detalhes</th></tr></thead><tbody>${producoes.map((item) => `<tr><td>${escaparHtml(formatarDataHora(item.createdAt))}<small class="cell-subtitle">${escaparHtml(item.fichaNome)}</small></td><td>${formatarQuantidade(item.porcoesPlanejadas)}</td><td>${formatarQuantidade(item.porcoesProduzidas)}</td><td>${formatarQuantidade(item.perdas)}</td><td>${formatarQuantidade(item.sobras)}</td><td>${escaparHtml(item.responsavelNome || "—")}</td><td><button class="button button-small button-secondary" data-ver-producao="${escaparHtml(item.id)}">Ver consumos</button></td></tr>`).join("")}</tbody></table></div>`;
}

function ligarAcoesProducao(container, producoes) {
  container.querySelectorAll("[data-ver-producao]").forEach((botao) => botao.addEventListener("click", () => {
    const producao = producoes.find((item) => item.id === botao.dataset.verProducao);
    if (!producao) return;
    abrirModal(`Produção · ${producao.fichaNome}`, `<p>Registrada em ${escaparHtml(formatarDataHora(producao.createdAt))} por ${escaparHtml(producao.responsavelNome || "Usuário")}.</p><div class="table-wrap"><table class="data-table"><thead><tr><th>Ingrediente</th><th>Previsto</th><th>Consumo real</th><th>Diferença</th></tr></thead><tbody>${(producao.consumos || []).map((item) => `<tr><td>${escaparHtml(item.alimentoNome)} ${escaparHtml(item.unidade)}</td><td>${formatarQuantidade(item.quantidadePlanejada)}</td><td>${formatarQuantidade(item.quantidadeReal)}</td><td>${formatarQuantidade(item.diferenca)}</td></tr>`).join("")}</tbody></table></div><p class="info-note">Movimentações de estoque registradas: ${(producao.movimentoIds || []).length}. Saídas concluídas em transação única.</p><div class="modal-actions"><button type="button" class="button button-secondary" id="fechar-detalhe-producao">Fechar</button></div>`);
    document.getElementById("fechar-detalhe-producao").addEventListener("click", fecharModal);
  }));
}

function abrirConfirmacaoProducao(planejamento, ficha, alimentos, lotes, unidadesCatalogo, contexto, container) {
  if (!temPermissao(contexto.perfil, "movimentacoes_create")) return mostrarToast("Você não tem permissão para confirmar a produção e baixar estoque.", "erro");
  if (!ficha) return mostrarToast("A ficha original não foi encontrada.", "erro");
  const escala = Number(planejamento.escala || 1);
  const itens = ficha.ingredientes.map((item) => {
    const alimento = alimentos.find((produto) => produto.id === item.alimentoId);
    const unidadeEstoque = alimento?.unidade || item.unidade;
    return { alimentoId: item.alimentoId, alimentoNome: alimento?.nome || item.alimentoNome, unidade: unidadeEstoque, quantidadePlanejada: converterUnidade(item.pesoBruto * escala, item.unidade, unidadeEstoque, unidadesCatalogo) };
  });
  abrirModal("Confirmar produção realizada", `<form id="form-confirmar-producao" class="form-stack"><p class="info-note">Informe o consumo real por ingrediente. A confirmação registra cada saída nos lotes por validade e grava perdas, sobras e responsável.</p><div class="table-wrap"><table class="data-table"><thead><tr><th>Ingrediente</th><th>Previsto</th><th>Consumo real *</th></tr></thead><tbody>${itens.map((item, indice) => `<tr><td>${escaparHtml(item.alimentoNome)} (${escaparHtml(item.unidade)})<input type="hidden" name="producao-alimento" value="${escaparHtml(item.alimentoId)}"><input type="hidden" name="producao-nome" value="${escaparHtml(item.alimentoNome)}"><input type="hidden" name="producao-unidade" value="${escaparHtml(item.unidade)}"></td><td>${formatarQuantidade(item.quantidadePlanejada)}</td><td><input name="producao-quantidade" type="number" min="0" step="0.001" required value="${item.quantidadePlanejada}"></td></tr>`).join("")}</tbody></table></div><div class="form-grid"><label>Porções produzidas<input name="porcoesProduzidas" type="number" min="0" step="1" required value="${planejamento.porcoesDesejadas}"></label><label>Perdas (porções)<input name="perdas" type="number" min="0" step="1" value="0"></label><label>Sobras (porções)<input name="sobras" type="number" min="0" step="1" value="0"></label></div><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-confirmar-producao">Cancelar</button><button type="submit" class="button button-primary">Confirmar e baixar estoque</button></div></form>`);
  const form = document.getElementById("form-confirmar-producao");
  form.querySelector("#cancelar-confirmar-producao").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault(); if (!formularioValido(form)) return;
    const quantidades = [...form.querySelectorAll('[name="producao-quantidade"]')];
    const consumos = itens.map((item, indice) => ({ ...item, quantidadeReal: quantidades[indice].value }));
    const perdas = { porcoesProduzidas: form.elements.porcoesProduzidas.value, perdas: form.elements.perdas.value, sobras: form.elements.sobras.value };
    const botao = form.querySelector('[type="submit"]'); definirCarregando(botao, true);
    try { await confirmarProducao({ ...planejamento, id: planejamento.id }, consumos, lotes, perdas, contexto.usuario); fecharModal(); mostrarToast("Produção registrada e estoque atualizado nos lotes."); await renderizar(container, contexto); }
    catch (erro) { mostrarToast(erro.message, "erro"); } finally { definirCarregando(botao, false); }
  });
}

function normalizarUnidade(unidade, disponiveis = []) { const chave = String(unidade || "").trim().toLocaleLowerCase("pt-BR"); return disponiveis.find((item) => String(item).toLocaleLowerCase("pt-BR") === chave) || "g"; }
function opcoesReferencia(referencias, nomeAlimento, selecionadoId = "", tipo = "fc") {
  if (!nomeAlimento) return "";
  const chaveNome = normalizarTexto(nomeAlimento);
  const palavras = (valor) => normalizarTexto(valor).split(/\s+/).filter((palavra) => palavra.length > 2);
  const alvo = new Set(palavras(chaveNome));
  const candidatos = referencias.map((item) => {
    const nome = normalizarTexto(item.nome);
    const termos = palavras(nome);
    const comuns = termos.filter((termo) => alvo.has(termo)).length;
    const cobertura = comuns / Math.max(1, Math.min(termos.length, alvo.size));
    return { item, exato: nome === chaveNome, cobertura };
  }).filter(({ item, exato, cobertura }) => (item.id === selecionadoId || exato || cobertura >= 0.67) && (item.status === "ativo" || item.id === selecionadoId))
    .sort((a, b) => Number(b.exato) - Number(a.exato) || b.cobertura - a.cobertura);
  const associado = candidatos.find((candidato) => candidato.item.id === selecionadoId);
  const melhores = associado ? [associado] : candidatos.filter((candidato) => candidato.exato || candidato.cobertura === candidatos[0]?.cobertura);
  const encontrados = melhores.length ? melhores : candidatos;
  if (!selecionadoId && encontrados.length === 1) selecionadoId = encontrados[0].item.id;
  return encontrados
    .map(({ item }) => {
      const valor = tipo === "fc" ? item.fatorCorrecao : item.indiceCoccao;
      return `<option value="${escaparHtml(item.id)}" ${item.id === selecionadoId ? "selected" : ""}>${Number(valor).toFixed(2)}${item.metodo ? ` · ${escaparHtml(item.metodo)}` : ""} · ${escaparHtml(item.nome)}${item.status === "inativo" ? " · inativa" : ""}</option>`;
    }).join("");
}
function snapshotReferencia(tipo, item) {
  const comum = { id: item.id, nome: item.nome, categoria: item.categoria, metodo: item.metodo };
  return tipo === "fc"
    ? { ...comum, pesoBruto: item.pesoBruto, pesoLiquido: item.pesoLiquido, fatorCorrecao: item.fatorCorrecao }
    : { ...comum, pesoAntes: item.pesoAntes, pesoDepois: item.pesoDepois, indiceCoccao: item.indiceCoccao };
}
function fmtNutri(valor, unidade) { return valor === null || valor === undefined || valor === "" ? "Não informado" : `${formatarQuantidade(valor)} ${unidade}`; }
function moeda(valor) { return new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(valor || 0)); }
