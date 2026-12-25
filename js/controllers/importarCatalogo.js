import { salvarAlimento } from "../models/alimentos.js";
import { listarOpcoesCatalogo } from "../models/catalogos.js";
import { lerPlanilhaCatalogo } from "../utils/planilhaEstoque.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { temPermissao } from "../utils/permissoes.js";
import { CATEGORIAS } from "../config.js";

const ACCEPT = ".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel";

export async function abrirImportacaoCatalogo(alimentos, contexto, aoConcluir) {
  if (!temPermissao(contexto.perfil, "alimentos_create")) {
    mostrarToast("Você não tem permissão para cadastrar alimentos.", "erro");
    return;
  }

  let categorias = [...CATEGORIAS];
  if (temPermissao(contexto.perfil, "catalogos_view")) {
    try { categorias = await listarOpcoesCatalogo("categorias"); }
    catch (erro) { mostrarToast(erro.message, "erro"); return; }
  }
  if (!categorias.includes("Outros")) categorias.push("Outros");
  categorias.sort((a, b) => a.localeCompare(b, "pt-BR"));

  abrirModal("Importar catálogo de alimentos", `
    <form id="form-importar-catalogo" class="form-stack">
      <p class="muted">Importa Excel (.xlsx/.xls) ou CSV com Produto, Un. e, opcionalmente, Categoria e Estoque Mínimo. Esta importação cadastra alimentos; não cria lotes nem altera saldos.</p>
      <label for="arquivo-importar-catalogo">Arquivo da planilha</label>
      <input id="arquivo-importar-catalogo" type="file" accept="${ACCEPT}" required>
      <label for="categoria-padrao-catalogo">Categoria padrão para linhas sem categoria válida</label>
      <select id="categoria-padrao-catalogo">${categorias.map((item) => `<option value="${escaparHtml(item)}" ${item === "Outros" ? "selected" : ""}>${escaparHtml(item)}</option>`).join("")}</select>
      <div id="resultado-importar-catalogo" aria-live="polite"></div>
      <div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-importar-catalogo">Cancelar</button><button type="button" class="button button-secondary" id="analisar-importar-catalogo">Analisar planilha</button><button type="button" class="button button-primary" id="confirmar-importar-catalogo" hidden>Importar alimentos</button></div>
    </form>`);

  const arquivo = document.getElementById("arquivo-importar-catalogo");
  const categoriaPadrao = document.getElementById("categoria-padrao-catalogo");
  const resultado = document.getElementById("resultado-importar-catalogo");
  const analisar = document.getElementById("analisar-importar-catalogo");
  const confirmar = document.getElementById("confirmar-importar-catalogo");
  let plano = [];

  document.getElementById("cancelar-importar-catalogo").addEventListener("click", fecharModal);
  analisar.addEventListener("click", async () => {
    analisar.disabled = true;
    confirmar.hidden = true;
    resultado.innerHTML = '<p class="muted">Lendo a planilha...</p>';
    try {
      const registros = await lerPlanilhaCatalogo(arquivo.files[0]);
      plano = prepararCatalogo(registros, alimentos, categorias);
      resultado.innerHTML = montarPreviaCatalogo(plano);
      const prontas = plano.filter((item) => item.statusImportavel).length;
      confirmar.hidden = prontas === 0;
      confirmar.textContent = `Importar ${prontas} alimento(s)`;
    } catch (erro) {
      plano = [];
      resultado.innerHTML = `<p class="error-state">${escaparHtml(erro.message)}</p>`;
    } finally {
      analisar.disabled = false;
    }
  });

  confirmar.addEventListener("click", async () => {
    const linhas = plano.filter((item) => item.statusImportavel);
    if (!linhas.length) return;
    confirmar.disabled = true;
    analisar.disabled = true;
    confirmar.textContent = "Importando…";
    resultado.innerHTML = '<p class="muted">Salvando alimentos no catálogo. Nenhum lote ou saldo será criado.</p>';
    let criados = 0;
    const falhas = [];
    for (const item of linhas) {
      try {
        await salvarAlimento({
          nome: item.nome,
          unidade: item.unidade,
          categoria: item.categoriaValida || categoriaPadrao.value,
          estoqueMinimo: item.estoqueMinimo
        }, contexto.usuario);
        criados += 1;
      } catch (erro) {
        falhas.push(`Linha ${item.linha}: ${erro.message}`);
      }
    }
    if (falhas.length) {
      resultado.innerHTML = `<p class="info-note">Importação concluída: ${criados} alimento(s) cadastrado(s), ${falhas.length} falha(s). Nenhum lote ou saldo foi criado.</p><ul class="import-error-list">${falhas.slice(0, 20).map((item) => `<li>${escaparHtml(item)}</li>`).join("")}</ul>`;
      confirmar.disabled = false;
      confirmar.hidden = true;
      analisar.disabled = false;
      mostrarToast(`Importação parcial: ${criados} alimento(s), ${falhas.length} falha(s).`, "erro");
      await aoConcluir();
      return;
    }
    fecharModal();
    mostrarToast(`${criados} alimento(s) cadastrado(s) no catálogo, sem alteração de estoque.`);
    await aoConcluir();
  });
}

function prepararCatalogo(registros, alimentos, categorias) {
  const cadastrados = new Set(alimentos.map((item) => normalizar(item.nome)));
  const vistos = new Set();
  return registros.map((item) => {
    const chave = normalizar(item.nome);
    const erros = [...item.erros];
    const existente = cadastrados.has(chave);
    const duplicadoNaPlanilha = vistos.has(chave);
    vistos.add(chave);
    const categoriaValida = item.categoria && categorias.includes(item.categoria) ? item.categoria : "";
    const status = erros.length
      ? `Corrigir: ${erros.join(" ")}`
      : existente
        ? "Já cadastrado; será mantido sem alterações."
        : duplicadoNaPlanilha
          ? "Duplicado na planilha; linha ignorada."
          : item.categoria && !categoriaValida
            ? `Categoria não cadastrada; será usada a categoria padrão. (${item.categoria})`
            : "Novo alimento; sem lote ou saldo.";
    return { ...item, chave, categoriaValida, erros, statusImportavel: !erros.length && !existente && !duplicadoNaPlanilha, status };
  });
}

function montarPreviaCatalogo(plano) {
  const prontas = plano.filter((item) => item.statusImportavel).length;
  const erros = plano.filter((item) => item.erros.length).length;
  const ignoradas = plano.length - prontas - erros;
  const exibidas = plano.slice(0, 100);
  return `<p class="info-note">${plano.length} linha(s), ${prontas} alimento(s) novo(s), ${ignoradas} ignorada(s), ${erros} com erro. Produtos existentes não serão sobrescritos e nenhum saldo será criado.</p>
    <div class="table-wrap import-preview-wrap"><table class="data-table import-preview"><thead><tr><th>Linha</th><th>Produto</th><th>Un.</th><th>Categoria</th><th>Estoque mínimo</th><th>Resultado</th></tr></thead><tbody>${exibidas.map((item) => `<tr><td>${item.linha}</td><td>${escaparHtml(item.nome)}</td><td>${escaparHtml(item.unidade)}</td><td>${escaparHtml(item.categoria || "Categoria padrão")}</td><td>${item.estoqueMinimo}</td><td>${escaparHtml(item.status)}</td></tr>`).join("")}</tbody></table></div>${plano.length > exibidas.length ? `<p class="muted">Prévia das primeiras ${exibidas.length} linhas; a importação considera todas.</p>` : ""}`;
}

function normalizar(valor) {
  return String(valor ?? "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}
