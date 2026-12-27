import { excluirReferenciasFTP, importarReferenciasFTP, listarReferenciasFTP, salvarReferenciaFTP } from "../models/referenciasFTP.js";
import { listarAlimentosParaAssociacao } from "../models/alimentos.js";
import { excluirAssociacaoReferenciaFTP, listarAssociacoesReferenciasFTP, salvarAssociacaoReferenciaFTP } from "../models/associacoesReferenciasFTP.js";
import { calcularFatorCorrecao, calcularIndiceCoccao, lerArquivoReferencias, normalizarReferencia, normalizarTexto, prepararImportacaoReferencias } from "../utils/referenciasFTP.js";
import { baixarModeloReferenciaFTP } from "../utils/modeloPlanilha.js";
import { REFERENCIAS_BASE_UAN } from "../utils/referenciasBaseUAN.js";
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
    const estado = { tipo: "fc", aba: "tabelas", fatores, indices, alimentos: [], associacoes: new Map() };
    desenhar(container, estado, contexto);
    ligar(container, estado, contexto);
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Erro ao carregar referências</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-tentar-referencias>Atualizar tela</button></div>`;
    container.querySelector("[data-tentar-referencias]")?.addEventListener("click", () => renderizar(container, contexto));
  }
}

function desenhar(container, estado, contexto) {
  const podeEditar = temPermissao(contexto.perfil, "ftp_referencias_manage");
  if (estado.aba === "associacoes") return desenharAssociacoes(container, estado);
  const registros = estado.tipo === "fc" ? estado.fatores : estado.indices;
  const sigla = estado.tipo === "fc" ? "FC" : "FCy";
  const categorias = [...new Set(registros.map((item) => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  container.innerHTML = `<section class="page-toolbar"><div><h2>Tabelas de referência de FC e FCy</h2><p>Consulte grupo alimentar, alimento, apresentação ou preparo e o fator de referência. Os valores internos podem ser validados nas condições da UAN.</p></div>${podeEditar ? `<div class="toolbar-actions"><button type="button" class="button button-secondary" id="carregar-base-uan">Carregar tabela interna da UAN</button><button type="button" class="button button-secondary" id="modelo-referencia">⇩ Baixar modelo ${sigla}</button><button type="button" class="button button-secondary" id="importar-referencias">⇧ Importar ${sigla}</button><button type="button" class="button button-primary" id="nova-referencia">＋ Novo ${sigla}</button><button type="button" class="button button-danger-ghost" id="excluir-todos-referencias" ${registros.length ? "" : "disabled"}>Excluir todos os ${sigla}</button></div>` : ""}</section>
    <section class="info-note"><strong>FC:</strong> peso bruto ÷ peso líquido. <strong>FCy:</strong> peso cozido ÷ peso líquido antes da cocção. Referências e medições da UAN permanecem separadas; fonte, ano e massas podem ser informados quando disponíveis.</section>
    <section class="reference-tab-row" role="tablist" aria-label="Tabelas de referência"><button type="button" class="button ${estado.tipo === "fc" ? "button-primary" : "button-secondary"}" data-reference-tab="fc" role="tab" aria-selected="${estado.tipo === "fc"}">FATORES DE CORREÇÃO (FC) (${estado.fatores.length})</button><button type="button" class="button ${estado.tipo === "ic" ? "button-primary" : "button-secondary"}" data-reference-tab="ic" role="tab" aria-selected="${estado.tipo === "ic"}">TABELA DE FATORES DE COCÇÃO (FCy) (${estado.indices.length})</button>${podeEditar ? '<button type="button" class="button button-secondary" data-associations-tab>ASSOCIAR AOS ALIMENTOS</button>' : ""}</section>
    <section class="panel"><div class="filter-row filter-wrap"><label class="search-field"><span>⌕</span><input id="busca-referencia" type="search" placeholder="Buscar alimento, método ou fonte" aria-label="Buscar referência"></label><label class="filter-date">Categoria<select id="categoria-referencia"><option value="">Todas</option>${categorias.map((categoria) => `<option>${escaparHtml(categoria)}</option>`).join("")}</select></label><label class="checkbox-row"><input id="incluir-referencias-inativas" type="checkbox"><span>Incluir inativas</span></label></div><div id="lista-referencias">${montarTabela(registros, estado.tipo, podeEditar)}</div></section>`;
}

function desenharAssociacoes(container, estado) {
  const alimentos = filtrarAlimentosAssociacao(estado);
  container.innerHTML = `<section class="page-toolbar"><div><h2>ASSOCIAR REFERÊNCIAS AOS ALIMENTOS</h2><p>Escolha FC, FCy ou os dois para cada alimento. Você pode deixar alimentos sem associação.</p></div></section><section class="reference-tab-row" role="tablist" aria-label="Tabelas de referência"><button type="button" class="button button-secondary" data-reference-tab="fc">FATORES DE CORREÇÃO (FC) (${estado.fatores.length})</button><button type="button" class="button button-secondary" data-reference-tab="ic">TABELA DE FATORES DE COCÇÃO (FCy) (${estado.indices.length})</button><button type="button" class="button button-primary" data-associations-tab>ASSOCIAR AOS ALIMENTOS</button></section><section class="panel"><div class="filter-row filter-wrap"><label class="search-field"><span>⌕</span><input id="busca-alimento-associacao" type="search" placeholder="Buscar alimento cadastrado" aria-label="Buscar alimento cadastrado" value="${escaparHtml(estado.buscaAssociacao || "")}"></label><span class="result-count">${estado.alimentos.length} alimento(s)</span></div><div id="lista-associacoes">${montarTabelaAssociacoes(estado, alimentos)}</div></section>`;
}

function filtrarAlimentosAssociacao(estado) {
  const termo = normalizarTexto(estado.buscaAssociacao || "");
  return estado.alimentos.filter((item) => normalizarTexto(`${item.nome} ${item.categoria || ""} ${item.unidade || ""}`).includes(termo));
}

function montarTabelaAssociacoes(estado, alimentos) {
  if (!alimentos.length) {
    const mensagem = estado.alimentos.length
      ? "Nenhum alimento cadastrado corresponde à busca."
      : "Não há alimentos cadastrados neste banco SIGUAN para associar. Cadastre ou importe os alimentos no módulo Controle de Estoque.";
    const acaoAlimentos = !estado.alimentos.length && estado.podeAbrirAlimentos
      ? '<button type="button" class="button button-secondary" data-abrir-alimentos>Abrir Alimentos</button>'
      : "";
    return `<div class="empty-state"><span>◉</span><p>${mensagem}</p>${acaoAlimentos}</div>`;
  }
  const opcoes = (referencias, tipo, selecionada) => {
    const campoValor = tipo === "fc" ? "fatorCorrecao" : "indiceCoccao";
    return `<option value="">Sem associação</option>${referencias.filter((item) => item.status === "ativo" || item.id === selecionada).map((item) => `<option value="${escaparHtml(item.id)}" ${item.id === selecionada ? "selected" : ""}>${escaparHtml(item.categoria)} · ${escaparHtml(item.nome)}${item.metodo ? ` · ${escaparHtml(item.metodo)}` : ""} · ${Number(item[campoValor]).toFixed(2)}${item.status === "inativo" ? " · inativa" : ""}</option>`).join("")}`;
  };
  return `<div class="table-wrap"><table class="data-table association-table"><thead><tr><th>Alimento cadastrado</th><th>Referência FC</th><th>Referência FCy</th><th>Ações</th></tr></thead><tbody>${alimentos.map((alimento) => {
    const associacao = estado.associacoes.get(alimento.id) || {};
    const associada = Boolean(associacao.fcReferenciaId || associacao.fcyReferenciaId);
    return `<tr data-associacao-row="${escaparHtml(alimento.id)}"><td><strong>${escaparHtml(alimento.nome)}</strong><small class="cell-subtitle">${escaparHtml(alimento.categoria || "")} · ${escaparHtml(alimento.unidade || "")}${alimento.ativo === false ? " · Inativo" : ""}</small></td><td><select name="associacao-fc" aria-label="Referência FC para ${escaparHtml(alimento.nome)}" ${associada ? "disabled" : ""}>${opcoes(estado.fatores, "fc", associacao.fcReferenciaId || "")}</select></td><td><select name="associacao-fcy" aria-label="Referência FCy para ${escaparHtml(alimento.nome)}" ${associada ? "disabled" : ""}>${opcoes(estado.indices, "ic", associacao.fcyReferenciaId || "")}</select></td><td><button type="button" class="button button-small ${associada ? "button-secondary" : "button-primary"}" data-toggle-associacao="${escaparHtml(alimento.id)}" aria-pressed="${associada}">${associada ? "Desassociar" : "Associar"}</button></td></tr>`;
  }).join("")}</tbody></table></div>`;
}

function montarTabela(registros, tipo, podeEditar) {
  if (!registros.length) return `<div class="empty-state"><span>◉</span><p>A tabela de ${tipo === "fc" ? "FC" : "FCy"} está vazia. Carregue os valores internos da UAN ou cadastre uma referência.</p></div>`;
  const fator = tipo === "fc" ? "fatorCorrecao" : "indiceCoccao";
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Grupo alimentar</th><th>Alimento</th><th>Apresentação / preparação</th><th>${tipo === "fc" ? "FC" : "FCy"}</th><th>Ações</th></tr></thead><tbody>${registros.map((item) => `<tr><td>${escaparHtml(item.categoria)}</td><td><strong>${escaparHtml(item.nome)}</strong></td><td>${escaparHtml(item.metodo || "—")}</td><td><strong>${Number(item[fator]).toFixed(2)}</strong>${item.pesoBruto && item.pesoLiquido ? `<small class="cell-subtitle">PB ${formatarQuantidade(item.pesoBruto)} / PL ${formatarQuantidade(item.pesoLiquido)}</small>` : ""}${item.pesoAntes && item.pesoDepois ? `<small class="cell-subtitle">Antes ${formatarQuantidade(item.pesoAntes)} / depois ${formatarQuantidade(item.pesoDepois)}</small>` : ""}</td><td>${podeEditar ? `<div class="table-actions"><button type="button" class="button button-small button-secondary" data-editar-referencia="${escaparHtml(item.id)}">Editar</button><button type="button" class="button button-small ${item.status === "ativo" ? "button-primary" : "button-secondary"}" data-alterar-referencia="${escaparHtml(item.id)}" aria-pressed="${item.status === "ativo"}">${item.status === "ativo" ? "Ativo" : "Inativo"}</button><button type="button" class="button button-small button-danger-ghost" data-excluir-referencia="${escaparHtml(item.id)}">Excluir</button></div>` : ""}</td></tr>`).join("")}</tbody></table></div>`;
}

function ligar(container, estado, contexto) {
  container.querySelector("[data-associations-tab]")?.addEventListener("click", async () => {
    if (!temPermissao(contexto.perfil, "ftp_referencias_manage")) return;
    const botao = container.querySelector("[data-associations-tab]");
    if (botao) { botao.disabled = true; botao.textContent = "Carregando alimentos…"; }
    try {
      const [alimentos, associacoes] = await Promise.all([listarAlimentosParaAssociacao(), listarAssociacoesReferenciasFTP()]);
      estado.alimentos = alimentos;
      estado.podeAbrirAlimentos = temPermissao(contexto.perfil, "alimentos_view");
      estado.associacoes = new Map(associacoes.map((item) => [item.alimentoId || item.id, item]));
      estado.aba = "associacoes";
      desenhar(container, estado, contexto);
      ligar(container, estado, contexto);
      container.querySelector("[data-abrir-alimentos]")?.addEventListener("click", () => document.dispatchEvent(new CustomEvent("sigu:navigate", { detail: "alimentos" })));
    } catch (erro) {
      mostrarToast(erro.message, "erro");
      if (botao) { botao.disabled = false; botao.textContent = "ASSOCIAR AOS ALIMENTOS"; }
    }
  });
  container.querySelectorAll("[data-reference-tab]").forEach((botao) => botao.addEventListener("click", () => {
    estado.aba = "tabelas"; estado.tipo = botao.dataset.referenceTab; desenhar(container, estado, contexto); ligar(container, estado, contexto);
  }));
  if (estado.aba === "associacoes") {
    const busca = container.querySelector("#busca-alimento-associacao");
    busca.addEventListener("input", () => {
      estado.buscaAssociacao = busca.value;
      container.querySelector("#lista-associacoes").innerHTML = montarTabelaAssociacoes(estado, filtrarAlimentosAssociacao(estado));
      ligarAcoesAssociacoes(container, estado, contexto);
    });
    ligarAcoesAssociacoes(container, estado, contexto);
    return;
  }
  const filtrar = () => {
    const registros = estado.tipo === "fc" ? estado.fatores : estado.indices;
    const termo = normalizarTexto(container.querySelector("#busca-referencia").value);
    const categoria = container.querySelector("#categoria-referencia").value;
    const inativas = container.querySelector("#incluir-referencias-inativas").checked;
    const lista = registros.filter((item) => (inativas || item.status === "ativo") && (!categoria || categoria === item.categoria)
      && normalizarTexto(`${item.nome} ${item.metodo || ""} ${item.fonte || ""} ${item.ano || ""}`).includes(termo));
    container.querySelector("#lista-referencias").innerHTML = montarTabela(lista, estado.tipo, temPermissao(contexto.perfil, "ftp_referencias_manage"));
    ligarAcoes(container, estado, contexto);
  };
  container.querySelector("#busca-referencia").addEventListener("input", filtrar);
  container.querySelector("#categoria-referencia").addEventListener("change", filtrar);
  container.querySelector("#incluir-referencias-inativas").addEventListener("change", filtrar);
  container.querySelector("#carregar-base-uan")?.addEventListener("click", () => carregarBaseUAN(estado, contexto, container));
  container.querySelector("#modelo-referencia")?.addEventListener("click", async () => {
    try { await baixarModeloReferenciaFTP(estado.tipo); } catch (erro) { mostrarToast(erro.message, "erro"); }
  });
  container.querySelector("#importar-referencias")?.addEventListener("click", () => abrirImportacao(estado.tipo, estado, contexto, container));
  container.querySelector("#nova-referencia")?.addEventListener("click", () => abrirEditor(estado.tipo, null, estado, contexto, container));
  container.querySelector("#excluir-todos-referencias")?.addEventListener("click", async (event) => {
    const botao = event.currentTarget;
    const registros = estado.tipo === "fc" ? estado.fatores : estado.indices;
    if (!registros.length) return;
    const siglaAtual = estado.tipo === "fc" ? "FC" : "FCy";
    if (!window.confirm(`Excluir todos os ${registros.length} registros de ${siglaAtual}? As associações correspondentes também serão removidas.`)) return;
    botao.disabled = true;
    try {
      const quantidade = await excluirReferenciasFTP(estado.tipo, registros.map((item) => item.id), contexto.usuario);
      mostrarToast(`${quantidade} referência(s) de ${siglaAtual} excluída(s).`);
      await renderizar(container, contexto);
    } catch (erro) {
      mostrarToast(erro.message, "erro");
      botao.disabled = false;
    }
  });
  ligarAcoes(container, estado, contexto);
}

async function carregarBaseUAN(estado, contexto, container) {
  if (!temPermissao(contexto.perfil, "ftp_referencias_manage")) return mostrarToast("Você não tem permissão para carregar a tabela interna.", "erro");
  const totalFC = REFERENCIAS_BASE_UAN.filter((item) => item.tipo === "fc").length;
  const totalIC = REFERENCIAS_BASE_UAN.filter((item) => item.tipo === "ic").length;
  if (!window.confirm(`Carregar a tabela interna fornecida pela UAN? Serão analisados ${totalFC} valores de FC e ${totalIC} valores de FCy. Registros iguais já existentes serão ignorados.`)) return;
  const botao = container.querySelector("#carregar-base-uan");
  if (botao) { botao.disabled = true; botao.textContent = "Carregando tabela…"; }
  try {
    const resumos = [];
    for (const tipo of ["fc", "ic"]) {
      const existentes = tipo === "fc" ? estado.fatores : estado.indices;
      const linhas = REFERENCIAS_BASE_UAN.filter((item) => item.tipo === tipo)
        .map((item, indice) => ({ linha: indice + 1, dados: item, erros: [] }));
      const plano = prepararImportacaoReferencias(tipo, linhas, existentes);
      const prontos = plano.filter((item) => !item.erros.length && !item.duplicadoArquivo && !item.existente)
        .map((item) => ({ ...item, registro: { ...item.registro, status: "ativo" } }));
      const resultado = prontos.length
        ? await importarReferenciasFTP(tipo, prontos, false, contexto.usuario)
        : { criados: 0, ignorados: plano.length };
      resumos.push(`${resultado.criados} ${tipo === "fc" ? "FC" : "FCy"} criado(s)`);
    }
    mostrarToast(`Tabela interna carregada: ${resumos.join(", ")}.`);
    await renderizar(container, contexto);
  } catch (erro) {
    mostrarToast(erro.message, "erro");
    if (botao) { botao.disabled = false; botao.textContent = "Carregar tabela interna da UAN"; }
  }
}

function ligarAcoes(container, estado, contexto) {
  if (!temPermissao(contexto.perfil, "ftp_referencias_manage")) return;
  const registros = estado.tipo === "fc" ? estado.fatores : estado.indices;
  container.querySelectorAll("[data-editar-referencia]").forEach((button) => button.addEventListener("click", () => abrirEditor(estado.tipo, registros.find((item) => item.id === button.dataset.editarReferencia), estado, contexto, container)));
  container.querySelectorAll("[data-excluir-referencia]").forEach((button) => button.addEventListener("click", async () => {
    const item = registros.find((registro) => registro.id === button.dataset.excluirReferencia);
    if (!item) return;
    const sigla = estado.tipo === "fc" ? "FC" : "FCy";
    if (!window.confirm(`Excluir esta referência ${sigla} de ${item.nome}? A associação correspondente também será removida.`)) return;
    button.disabled = true;
    try {
      await excluirReferenciasFTP(estado.tipo, [item.id], contexto.usuario);
      mostrarToast(`Referência ${sigla} de ${item.nome} excluída.`);
      await renderizar(container, contexto);
    } catch (erro) {
      mostrarToast(erro.message, "erro");
      button.disabled = false;
    }
  }));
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

function ligarAcoesAssociacoes(container, estado, contexto) {
  container.querySelectorAll("[data-toggle-associacao]").forEach((botao) => botao.addEventListener("click", async () => {
    const alimentoId = botao.dataset.toggleAssociacao;
    const linha = botao.closest("[data-associacao-row]");
    if (!linha || !temPermissao(contexto.perfil, "ftp_referencias_manage")) return;
    const atual = estado.associacoes.get(alimentoId) || {};
    const associada = Boolean(atual.fcReferenciaId || atual.fcyReferenciaId);
    try {
      botao.disabled = true;
      if (associada) {
        await excluirAssociacaoReferenciaFTP(alimentoId);
        estado.associacoes.delete(alimentoId);
        linha.querySelectorAll("select").forEach((select) => { select.value = ""; select.disabled = false; });
        botao.textContent = "Associar";
        botao.classList.remove("button-secondary");
        botao.classList.add("button-primary");
        botao.setAttribute("aria-pressed", "false");
        mostrarToast("Vínculo removido. As referências continuam cadastradas.");
      } else {
        const fcReferenciaId = linha.querySelector('[name="associacao-fc"]').value;
        const fcyReferenciaId = linha.querySelector('[name="associacao-fcy"]').value;
        if (!fcReferenciaId && !fcyReferenciaId) {
          mostrarToast("Selecione FC, FCy ou ambos para associar este alimento.", "erro");
          return;
        }
        await salvarAssociacaoReferenciaFTP(alimentoId, fcReferenciaId, fcyReferenciaId, contexto.usuario);
        estado.associacoes.set(alimentoId, { alimentoId, fcReferenciaId, fcyReferenciaId });
        linha.querySelectorAll("select").forEach((select) => { select.disabled = true; });
        botao.textContent = "Desassociar";
        botao.classList.remove("button-primary");
        botao.classList.add("button-secondary");
        botao.setAttribute("aria-pressed", "true");
        mostrarToast("Referências associadas ao alimento.");
      }
    } catch (erro) {
      mostrarToast(erro.message, "erro");
    } finally {
      botao.disabled = false;
    }
  }));
}

function abrirEditor(tipo, item, estado, contexto, container) {
  if (!temPermissao(contexto.perfil, "ftp_referencias_manage")) return mostrarToast("Você não tem permissão para editar referências.", "erro");
  const fc = tipo === "fc";
  const valorSalvo = fc ? item?.fatorCorrecao : item?.indiceCoccao;
  const sigla = fc ? "FC" : "FCy";
  const camposLegados = item ? `<details><summary>Massas para cálculo e conferência (opcional)</summary><div class="form-grid"><label>${fc ? "Peso bruto (PB)" : "Peso antes da cocção"}<input name="massa-antes" type="number" min="0.000001" step="any" value="${escaparHtml(fc ? item.pesoBruto ?? "" : item.pesoAntes ?? "")}"></label><label>${fc ? "Peso líquido (PL)" : "Peso após a cocção"}<input name="massa-depois" type="number" min="0.000001" step="any" value="${escaparHtml(fc ? item.pesoLiquido ?? "" : item.pesoDepois ?? "")}"></label></div></details><details><summary>Fonte e ano (opcionais)</summary><div class="form-grid"><label>Fonte<input name="fonte" maxlength="500" value="${escaparHtml(item.fonte || "")}"></label><label>Ano<input name="ano" type="number" min="1500" max="3000" step="1" value="${escaparHtml(item.ano || "")}"></label></div></details><label>Observações / condições de utilização<textarea name="observacoes" rows="3" maxlength="1000">${escaparHtml(item.observacoes || "")}</textarea></label>` : "";
  abrirModal(item ? `Editar referência de ${sigla}` : `Nova referência de ${sigla}`, `<form id="form-referencia-ftp" class="form-stack">${item ? `<p class="info-note">Informe o fator exibido na tabela. ${fc ? "Se tiver os pesos, PB ÷ PL calcula e confere o FC." : "Se tiver os pesos, peso após ÷ peso antes calcula e confere o FCy."}</p>` : ""}<div class="form-grid"><label>Grupo alimentar *<input name="categoria" required maxlength="80" value="${escaparHtml(item?.categoria || "")}"></label><label>Alimento *<input name="nome" required maxlength="120" value="${escaparHtml(item?.nome || "")}"></label><label>Apresentação / preparação<input name="metodo" maxlength="240" value="${escaparHtml(item?.metodo || "")}"></label><label>${sigla} *<input name="valor" type="number" min="0.000001" step="any" required value="${escaparHtml(valorSalvo ?? "")}"></label></div>${camposLegados}${item ? `<p id="calculo-referencia" class="info-note">${sigla}: ${valorSalvo ? Number(valorSalvo).toFixed(2) : "informe o fator da tabela"}.</p><section class="reference-history"><strong>Histórico de alterações (${(item.historico || []).length})</strong><ul>${(item.historico || []).slice().reverse().map((registro) => `<li>${escaparHtml(registro)}</li>`).join("") || "<li>Registro inicial.</li>"}</ul></section>` : ""}<div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-referencia-ftp">Cancelar</button><button type="submit" class="button button-primary">Salvar referência</button></div></form>`);
  const form = document.getElementById("form-referencia-ftp");
  if (item) {
    const mostrarCalculo = () => {
      const textoAntes = form.elements["massa-antes"].value; const textoDepois = form.elements["massa-depois"].value;
      const antes = Number(textoAntes); const depois = Number(textoDepois);
      const output = form.querySelector("#calculo-referencia");
      try {
        if (textoAntes || textoDepois) {
          if (!textoAntes || !textoDepois || antes <= 0 || depois <= 0) throw new Error("Informe as duas massas para calcular o fator.");
          const valor = fc ? calcularFatorCorrecao(antes, depois) : calcularIndiceCoccao(antes, depois);
          form.elements.valor.value = String(Number(valor.toFixed(6)));
          output.textContent = `${sigla} calculado pelos pesos: ${valor.toFixed(2)}`;
        } else {
          const valor = Number(form.elements.valor.value);
          output.textContent = Number.isFinite(valor) && valor > 0 ? `${sigla} informado: ${valor.toFixed(2)}` : `Informe o fator ${sigla}.`;
        }
      } catch (erro) { output.textContent = erro.message; }
    };
    form.elements["massa-antes"].addEventListener("input", mostrarCalculo);
    form.elements["massa-depois"].addEventListener("input", mostrarCalculo);
    form.elements.valor.addEventListener("input", mostrarCalculo);
    mostrarCalculo();
  }
  form.querySelector("#cancelar-referencia-ftp").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (event) => {
    event.preventDefault(); if (!formularioValido(form)) return;
    const values = Object.fromEntries(new FormData(form));
    const dados = { ...item, nome: values.nome, categoria: values.categoria, metodo: values.metodo, valor: values.valor };
    if (item) {
      dados.fonte = values.fonte; dados.ano = values.ano; dados.observacoes = values.observacoes;
      if (fc) { dados.pesoBruto = values["massa-antes"]; dados.pesoLiquido = values["massa-depois"]; }
      else { dados.pesoAntes = values["massa-antes"]; dados.pesoDepois = values["massa-depois"]; }
    }
    const button = form.querySelector('[type="submit"]'); definirCarregando(button, true);
    try { await salvarReferenciaFTP(tipo, item?.id || "", { ...dados, status: item?.status }, contexto.usuario); fecharModal(); mostrarToast("Referência salva com histórico."); await renderizar(container, contexto); }
    catch (erro) { mostrarToast(erro.message, "erro"); } finally { definirCarregando(button, false); }
  });
}

function abrirImportacao(tipo, estado, contexto, container) {
  if (!temPermissao(contexto.perfil, "ftp_referencias_manage")) return mostrarToast("Você não tem permissão para importar referências.", "erro");
  const tabela = tipo === "fc" ? "Fator de Correção (FC)" : "Fator de Cocção (FCy)";
  abrirModal(`Importar ${tabela}`, `<form id="form-importar-referencias" class="form-stack"><p class="muted">Importe Excel (.xlsx/.xls), CSV ou JSON. O arquivo deve conter grupo alimentar, alimento, apresentação/preparação e fator. A prévia mostra os registros prontos e os erros encontrados.</p><label>Arquivo da tabela<input id="arquivo-referencias-ftp" type="file" accept=".xlsx,.xls,.csv,.json,application/json,text/csv" required></label><label class="checkbox-row"><input type="checkbox" id="atualizar-referencias-existentes" checked><span>Atualizar referências já cadastradas que correspondam à linha importada</span></label><div id="resultado-referencias-ftp" aria-live="polite"></div><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-importar-referencias">Cancelar</button><button type="button" class="button button-secondary" id="analisar-referencias-ftp">Analisar arquivo</button><button type="button" class="button button-primary" id="confirmar-referencias-ftp" hidden>Confirmar importação</button></div></form>`);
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
      confirm.hidden = false;
      confirm.disabled = prontas === 0;
      confirm.title = prontas === 0 ? "Corrija os erros da prévia para importar registros." : "";
      confirm.textContent = prontas === 0 ? "Confirmar importação" : `Importar ${prontas} registro(s)`;
    } catch (erro) { plan = []; result.innerHTML = `<p class="error-state">${escaparHtml(erro.message)}</p>`; }
    finally { analyze.disabled = false; }
  });
  update.addEventListener("change", () => {
    if (!plan.length) return;
    result.innerHTML = montarPreviaImportacao(plan, tipo, update.checked);
    const prontas = contarImportaveis(plan, update.checked);
    confirm.hidden = false;
    confirm.disabled = prontas === 0;
    confirm.title = prontas === 0 ? "Corrija os erros da prévia para importar registros." : "";
    confirm.textContent = prontas === 0 ? "Confirmar importação" : `Importar ${prontas} registro(s)`;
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
  return `<p class="info-note">${plan.length} linha(s): ${prontas} para importar, ${erros} com erro, ${plan.filter((item) => item.duplicadoArquivo).length} duplicada(s) no arquivo.</p><div class="table-wrap import-preview-wrap"><table class="data-table import-preview"><thead><tr><th>Linha</th><th>Alimento</th><th>Método / fonte</th><th>Valor</th><th>Resultado</th></tr></thead><tbody>${plan.slice(0, 150).map((item) => {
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
