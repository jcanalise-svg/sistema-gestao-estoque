import { importarReferenciasFTP, listarReferenciasFTP, salvarReferenciaFTP } from "../models/referenciasFTP.js";
import { calcularFatorCorrecao, calcularIndiceCoccao, lerArquivoReferencias, normalizarReferencia, normalizarTexto, prepararImportacaoReferencias } from "../utils/referenciasFTP.js";
import { baixarModeloReferenciaFTP } from "../utils/modeloPlanilha.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { formatarQuantidade } from "../utils/formatacao.js";
import { temPermissao } from "../utils/permissoes.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { definirCarregando, formularioValido } from "../views/formularios.js";

export async function renderizar(container, contexto) {
  if (!temPermissao(contexto.perfil, "ftp_referencias_view")) {
    container.replaceChildren();
    return;
  }
  container.innerHTML = '<div class="page-loading">Carregando tabelas de referência…</div>';
  try {
    const [fatores, indices] = await Promise.all([listarReferenciasFTP("fc"), listarReferenciasFTP("ic")]);
    const estado = { tipo: "fc", fatores, indices };
    desenhar(container, estado, contexto);
    ligar(container, estado, contexto);
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Erro ao carregar referências</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-tentar-referencias>Atualizar tela</button></div>`;
    container.querySelector("[data-tentar-referencias]")?.addEventListener("click", () => renderizar(container, contexto));
  }
}

function desenhar(container, estado, contexto) {
  const podeEditar = temPermissao(contexto.perfil, "ftp_referencias_manage");
  const registros = estado.tipo === "fc" ? estado.fatores : estado.indices;
  const categorias = [...new Set(registros.map((item) => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  container.innerHTML = `<section class="page-toolbar"><div><h2>Tabelas de referência de FC e IC</h2><p>Valores bibliográficos separados das medições e dos valores usados nas fichas. Nenhum valor de referência vem pré-carregado.</p></div>${podeEditar ? `<div class="toolbar-actions"><button type="button" class="button button-secondary" id="modelo-referencia">⇩ Baixar modelo ${estado.tipo.toUpperCase()}</button><button type="button" class="button button-secondary" id="importar-referencias">⇧ Importar ${estado.tipo.toUpperCase()}</button><button type="button" class="button button-primary" id="nova-referencia">＋ Novo ${estado.tipo.toUpperCase()}</button></div>` : ""}</section>
    <section class="info-note"><strong>Rastreabilidade:</strong> cada registro exige fonte bibliográfica, ano, categoria, método e massas usadas no cálculo. Fontes distintas permanecem como registros separados.</section>
    <section class="reference-tab-row" role="tablist" aria-label="Tabelas de referência"><button type="button" class="button ${estado.tipo === "fc" ? "button-primary" : "button-secondary"}" data-reference-tab="fc" role="tab" aria-selected="${estado.tipo === "fc"}">Fatores de correção (${estado.fatores.length})</button><button type="button" class="button ${estado.tipo === "ic" ? "button-primary" : "button-secondary"}" data-reference-tab="ic" role="tab" aria-selected="${estado.tipo === "ic"}">Índices de cocção (${estado.indices.length})</button></section>
    <section class="panel"><div class="filter-row filter-wrap"><label class="search-field"><span>⌕</span><input id="busca-referencia" type="search" placeholder="Buscar alimento, método ou fonte" aria-label="Buscar referência"></label><label class="filter-date">Categoria<select id="categoria-referencia"><option value="">Todas</option>${categorias.map((categoria) => `<option>${escaparHtml(categoria)}</option>`).join("")}</select></label><label class="checkbox-row"><input id="incluir-referencias-inativas" type="checkbox"><span>Incluir inativas</span></label></div><div id="lista-referencias">${montarTabela(registros, estado.tipo, podeEditar)}</div></section>`;
}

function montarTabela(registros, tipo, podeEditar) {
  if (!registros.length) return `<div class="empty-state"><span>◉</span><p>A tabela de ${tipo.toUpperCase()} está vazia. Importe uma fonte bibliográfica verificada ou adicione um registro documentado.</p></div>`;
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Alimento / categoria</th><th>${tipo === "fc" ? "Pré-preparo" : "Cocção"}</th><th>${tipo === "fc" ? "PB / PL / FC" : "Antes / depois / IC"}</th><th>Fonte / ano</th><th>Observações</th><th>Status / ações</th></tr></thead><tbody>${registros.map((item) => `<tr class="${item.status === "inativo" ? "reference-inactive-row" : ""}"><td><strong>${escaparHtml(item.nome)}</strong><small class="cell-subtitle">${escaparHtml(item.categoria)}</small></td><td>${escaparHtml(item.metodo)}</td><td>${tipo === "fc" ? `${formatarQuantidade(item.pesoBruto)} / ${formatarQuantidade(item.pesoLiquido)} · <strong>${Number(item.fatorCorrecao).toFixed(4)}</strong>` : `${formatarQuantidade(item.pesoAntes)} / ${formatarQuantidade(item.pesoDepois)} · <strong>${Number(item.indiceCoccao).toFixed(4)}</strong>`}</td><td>${escaparHtml(item.fonte)}<small class="cell-subtitle">${item.ano}</small></td><td>${escaparHtml(item.observacoes || "—")}</td><td><span class="status-pill ${item.status === "ativo" ? "status-ok" : "status-blocked"}">${item.status === "ativo" ? "Ativo" : "Inativo"}</span>${podeEditar ? `<div class="table-actions"><button type="button" class="button button-small button-secondary" data-editar-referencia="${escaparHtml(item.id)}">Editar</button><button type="button" class="button button-small button-secondary" data-alterar-referencia="${escaparHtml(item.id)}">${item.status === "ativo" ? "Inativar" : "Ativar"}</button></div>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
}

function ligar(container, estado, contexto) {
  container.querySelectorAll("[data-reference-tab]").forEach((botao) => botao.addEventListener("click", () => {
    estado.tipo = botao.dataset.referenceTab; desenhar(container, estado, contexto); ligar(container, estado, contexto);
  }));
  const filtrar = () => {
    const registros = estado.tipo === "fc" ? estado.fatores : estado.indices;
    const termo = normalizarTexto(container.querySelector("#busca-referencia").value);
    const categoria = container.querySelector("#categoria-referencia").value;
    const inativas = container.querySelector("#incluir-referencias-inativas").checked;
    const lista = registros.filter((item) => (inativas || item.status === "ativo") && (!categoria || categoria === item.categoria)
      && normalizarTexto(`${item.nome} ${item.metodo} ${item.fonte} ${item.ano}`).includes(termo));
    container.querySelector("#lista-referencias").innerHTML = montarTabela(lista, estado.tipo, temPermissao(contexto.perfil, "ftp_referencias_manage"));
    ligarAcoes(container, estado, contexto);
  };
  container.querySelector("#busca-referencia").addEventListener("input", filtrar);
  container.querySelector("#categoria-referencia").addEventListener("change", filtrar);
  container.querySelector("#incluir-referencias-inativas").addEventListener("change", filtrar);
  container.querySelector("#modelo-referencia")?.addEventListener("click", async () => {
    try { await baixarModeloReferenciaFTP(estado.tipo); } catch (erro) { mostrarToast(erro.message, "erro"); }
  });
  container.querySelector("#importar-referencias")?.addEventListener("click", () => abrirImportacao(estado.tipo, estado, contexto, container));
  container.querySelector("#nova-referencia")?.addEventListener("click", () => abrirEditor(estado.tipo, null, estado, contexto, container));
  ligarAcoes(container, estado, contexto);
}

function ligarAcoes(container, estado, contexto) {
  if (!temPermissao(contexto.perfil, "ftp_referencias_manage")) return;
  const registros = estado.tipo === "fc" ? estado.fatores : estado.indices;
  container.querySelectorAll("[data-editar-referencia]").forEach((button) => button.addEventListener("click", () => abrirEditor(estado.tipo, registros.find((item) => item.id === button.dataset.editarReferencia), estado, contexto, container)));
  container.querySelectorAll("[data-alterar-referencia]").forEach((button) => button.addEventListener("click", async () => {
    const item = registros.find((registro) => registro.id === button.dataset.alterarReferencia);
    if (!item) return;
    try {
      await salvarReferenciaFTP(estado.tipo, item.id, { ...item, status: item.status === "ativo" ? "inativo" : "ativo" }, contexto.usuario);
      mostrarToast(item.status === "ativo" ? "Referência inativada; o histórico foi mantido." : "Referência ativada.");
      await renderizar(container, contexto);
    } catch (erro) { mostrarToast(erro.message, "erro"); }
  }));
}

function abrirEditor(tipo, item, estado, contexto, container) {
  if (!temPermissao(contexto.perfil, "ftp_referencias_manage")) return mostrarToast("Você não tem permissão para editar referências.", "erro");
  const fc = tipo === "fc";
  abrirModal(item ? `Editar referência de ${tipo.toUpperCase()}` : `Nova referência de ${tipo.toUpperCase()}`, `<form id="form-referencia-ftp" class="form-stack"><p class="info-note">Informe uma fonte bibliográfica verificável. ${fc ? "O FC será calculado como PB ÷ PL." : "O IC será calculado como peso após ÷ peso antes da cocção."}</p><div class="form-grid"><label>Nome do alimento *<input name="nome" required maxlength="120" value="${escaparHtml(item?.nome || "")}"></label><label>Categoria *<input name="categoria" required maxlength="80" value="${escaparHtml(item?.categoria || "")}"></label><label>${fc ? "Peso bruto de referência *" : "Peso antes da cocção *"}<input name="massa-antes" type="number" min="0.000001" step="any" required value="${escaparHtml(fc ? item?.pesoBruto ?? "" : item?.pesoAntes ?? "")}"></label><label>${fc ? "Peso líquido de referência *" : "Peso após a cocção *"}<input name="massa-depois" type="number" min="0.000001" step="any" required value="${escaparHtml(fc ? item?.pesoLiquido ?? "" : item?.pesoDepois ?? "")}"></label><label>${fc ? "Método de pré-preparo *" : "Método de cocção *"}<input name="metodo" required maxlength="240" value="${escaparHtml(item?.metodo || "")}"></label><label>Fonte bibliográfica *<input name="fonte" required maxlength="500" value="${escaparHtml(item?.fonte || "")}" placeholder="Autor, título, edição, página ou DOI"></label><label>Ano da publicação *<input name="ano" type="number" min="1500" max="3000" step="1" required value="${escaparHtml(item?.ano || "")}"></label></div><p id="calculo-referencia" class="info-note">Informe as duas massas para calcular ${fc ? "FC" : "IC"}.</p><label>Observações / condições de utilização<textarea name="observacoes" rows="3" maxlength="1000">${escaparHtml(item?.observacoes || "")}</textarea></label>${item ? `<section class="reference-history"><strong>Histórico de alterações (${(item.historico || []).length})</strong><ul>${(item.historico || []).slice().reverse().map((registro) => `<li>${escaparHtml(registro)}</li>`).join("") || "<li>Registro inicial.</li>"}</ul></section>` : ""}<div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-referencia-ftp">Cancelar</button><button type="submit" class="button button-primary">Salvar referência</button></div></form>`);
  const form = document.getElementById("form-referencia-ftp");
  const mostrarCalculo = () => {
    const antes = Number(form.elements["massa-antes"].value); const depois = Number(form.elements["massa-depois"].value);
    const output = form.querySelector("#calculo-referencia");
    try {
      if (antes <= 0 || depois <= 0) throw new Error("Informe as duas massas para calcular.");
      const valor = fc ? calcularFatorCorrecao(antes, depois) : calcularIndiceCoccao(antes, depois);
      output.textContent = `${fc ? "FC" : "IC"} calculado: ${valor.toFixed(6)}`;
    } catch (erro) { output.textContent = erro.message; }
  };
  form.elements["massa-antes"].addEventListener("input", mostrarCalculo);
  form.elements["massa-depois"].addEventListener("input", mostrarCalculo);
  mostrarCalculo();
  form.querySelector("#cancelar-referencia-ftp").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (event) => {
    event.preventDefault(); if (!formularioValido(form)) return;
    const values = Object.fromEntries(new FormData(form));
    const dados = { nome: values.nome, categoria: values.categoria, metodo: values.metodo, fonte: values.fonte, ano: values.ano, observacoes: values.observacoes };
    if (fc) { dados.pesoBruto = values["massa-antes"]; dados.pesoLiquido = values["massa-depois"]; }
    else { dados.pesoAntes = values["massa-antes"]; dados.pesoDepois = values["massa-depois"]; }
    const button = form.querySelector('[type="submit"]'); definirCarregando(button, true);
    try { await salvarReferenciaFTP(tipo, item?.id || "", { ...dados, status: item?.status }, contexto.usuario); fecharModal(); mostrarToast("Referência salva com histórico."); await renderizar(container, contexto); }
    catch (erro) { mostrarToast(erro.message, "erro"); } finally { definirCarregando(button, false); }
  });
}

function abrirImportacao(tipo, estado, contexto, container) {
  if (!temPermissao(contexto.perfil, "ftp_referencias_manage")) return mostrarToast("Você não tem permissão para importar referências.", "erro");
  const tabela = tipo === "fc" ? "Fator de Correção" : "Índice de Cocção";
  abrirModal(`Importar ${tabela}`, `<form id="form-importar-referencias" class="form-stack"><p class="muted">Importe Excel (.xlsx/.xls), CSV ou JSON estruturado. A prévia identifica erros e duplicatas. Cada linha precisa informar fonte e ano; os valores são calculados pelas massas.</p><label>Arquivo da tabela<input id="arquivo-referencias-ftp" type="file" accept=".xlsx,.xls,.csv,.json,application/json,text/csv" required></label><label class="checkbox-row"><input id="atualizar-referencias-existentes" type="checkbox" checked><span>Atualizar registros com mesma fonte, método e ano sem criar duplicatas</span></label><div id="resultado-referencias-ftp" aria-live="polite"></div><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-importar-referencias">Cancelar</button><button type="button" class="button button-secondary" id="analisar-referencias-ftp">Analisar arquivo</button><button type="button" class="button button-primary" id="confirmar-referencias-ftp" hidden>Confirmar importação</button></div></form>`);
  const file = document.getElementById("arquivo-referencias-ftp"); const result = document.getElementById("resultado-referencias-ftp");
  const analyze = document.getElementById("analisar-referencias-ftp"); const confirm = document.getElementById("confirmar-referencias-ftp");
  const update = document.getElementById("atualizar-referencias-existentes"); let plan = [];
  document.getElementById("cancelar-importar-referencias").addEventListener("click", fecharModal);
  analyze.addEventListener("click", async () => {
    analyze.disabled = true; confirm.hidden = true; result.innerHTML = '<p class="muted">Lendo arquivo e verificando colunas…</p>';
    try {
      const linhas = await lerArquivoReferencias(file.files[0], tipo);
      const existentes = tipo === "fc" ? estado.fatores : estado.indices;
      plan = prepararImportacaoReferencias(tipo, linhas, existentes);
      result.innerHTML = montarPreviaImportacao(plan, tipo, update.checked);
      const prontas = contarImportaveis(plan, update.checked);
      confirm.hidden = prontas === 0; confirm.textContent = `Importar ${prontas} registro(s)`;
    } catch (erro) { plan = []; result.innerHTML = `<p class="error-state">${escaparHtml(erro.message)}</p>`; }
    finally { analyze.disabled = false; }
  });
  update.addEventListener("change", () => {
    if (!plan.length) return;
    result.innerHTML = montarPreviaImportacao(plan, tipo, update.checked);
    const prontas = contarImportaveis(plan, update.checked); confirm.hidden = prontas === 0; confirm.textContent = `Importar ${prontas} registro(s)`;
  });
  confirm.addEventListener("click", async () => {
    const registros = plan.filter((item) => !item.erros.length && !item.duplicadoArquivo && (!item.existente || update.checked)).map((item) => ({ ...item, registro: { ...item.registro, status: item.existente?.status || "ativo" } }));
    if (!registros.length) return;
    confirm.disabled = true; analyze.disabled = true; confirm.textContent = "Importando…";
    try {
      const resumo = await importarReferenciasFTP(tipo, registros, update.checked, contexto.usuario);
      const erros = plan.filter((item) => item.erros.length || item.duplicadoArquivo);
      if (!erros.length) { fecharModal(); mostrarToast(`${resumo.criados} criado(s), ${resumo.atualizados} atualizado(s), ${resumo.ignorados} ignorado(s).`); await renderizar(container, contexto); return; }
      result.innerHTML = `<p class="info-note">Importados: ${resumo.criados} novo(s), ${resumo.atualizados} atualizado(s), ${resumo.ignorados} ignorado(s). ${erros.length} linha(s) precisam de correção ou foram duplicadas.</p>${listaErrosImportacao(erros)}`;
      confirm.hidden = true; analyze.disabled = false;
      mostrarToast("Importação concluída com linhas sinalizadas para revisão."); await renderizarDados(estado, tipo);
    } catch (erro) { result.innerHTML = `<p class="error-state">${escaparHtml(erro.message)}</p>`; confirm.disabled = false; analyze.disabled = false; }
  });
  async function renderizarDados(alvo, kind) {
    try {
      const registros = await listarReferenciasFTP(kind);
      if (kind === "fc") alvo.fatores = registros; else alvo.indices = registros;
    } catch { /* O erro permanece visível junto ao relatório da importação. */ }
  }
}

function montarPreviaImportacao(plan, tipo, atualizar) {
  const prontas = contarImportaveis(plan, atualizar); const erros = plan.filter((item) => item.erros.length).length;
  return `<p class="info-note">${plan.length} linha(s): ${prontas} para importar, ${erros} com erro, ${plan.filter((item) => item.duplicadoArquivo).length} duplicada(s) no arquivo. Valores ${tipo.toUpperCase()} calculados a partir das massas.</p><div class="table-wrap import-preview-wrap"><table class="data-table import-preview"><thead><tr><th>Linha</th><th>Alimento</th><th>Método / fonte</th><th>Valor</th><th>Resultado</th></tr></thead><tbody>${plan.slice(0, 150).map((item) => {
    const data = item.registro || item.dados;
    const valor = item.registro ? (tipo === "fc" ? item.registro.fatorCorrecao : item.registro.indiceCoccao) : null;
    const status = item.erros.length ? item.erros.join(" ") : item.duplicadoArquivo ? "Duplicata repetida no arquivo; ignorada." : item.existente ? atualizar ? "Registro existente; será atualizado e auditado." : "Registro existente; será ignorado." : "Novo registro.";
    return `<tr><td>${item.linha}</td><td>${escaparHtml(data?.nome || "")}</td><td>${escaparHtml(`${data?.metodo || ""} · ${data?.fonte || ""} (${data?.ano || "—"})`)}</td><td>${valor === null ? "—" : Number(valor).toFixed(6)}</td><td>${escaparHtml(status)}</td></tr>`;
  }).join("")}</tbody></table></div>${plan.length > 150 ? '<p class="muted">A prévia mostra as primeiras 150 linhas; a análise abrange todas.</p>' : ""}${listaErrosImportacao(plan.filter((item) => item.erros.length || item.duplicadoArquivo))}`;
}
function listaErrosImportacao(erros) {
  if (!erros.length) return "";
  return `<details class="reference-import-errors"><summary>Relatório de erros e duplicatas (${erros.length})</summary><ul>${erros.slice(0, 200).map((item) => `<li>Linha ${item.linha}: ${escaparHtml(item.erros.join(" ") || "Registro duplicado no arquivo.")}</li>`).join("")}</ul></details>`;
}
function contarImportaveis(plan, atualizar) {
  return plan.filter((item) => !item.erros.length && !item.duplicadoArquivo && (!item.existente || atualizar)).length;
}
