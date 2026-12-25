import { salvarAlimento } from "../models/alimentos.js";
import { criarLote } from "../models/lotes.js";
import { listarOpcoesCatalogo } from "../models/catalogos.js";
import { lerPlanilhaEstoque, lerPlanilhaCatalogo } from "../utils/planilhaEstoque.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { dataParaInput } from "../utils/datas.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { temPermissao } from "../utils/permissoes.js";

export async function abrirImportacaoPlanilha(alimentos, lotes, contexto, aoConcluir) {
  if (!temPermissao(contexto.perfil, "alimentos_create") || !temPermissao(contexto.perfil, "estoque_lote_create")) {
    mostrarToast("Importar a planilha exige permissão para cadastrar alimentos e lotes.", "erro");
    return;
  }

  let categorias;
  try {
    categorias = temPermissao(contexto.perfil, "catalogos_view")
      ? await listarOpcoesCatalogo("categorias")
      : ["Outros"];
  } catch (erro) {
    mostrarToast(erro.message, "erro");
    return;
  }
  if (!categorias.includes("Outros")) categorias.push("Outros");
  categorias.sort((a, b) => a.localeCompare(b, "pt-BR"));

  abrirModal("Importar planilha de estoque", `
    <form id="form-importar-estoque" class="form-stack">
      <p class="muted">Importa arquivos Excel (.xlsx/.xls) ou CSV com as colunas Produto, Un., Lote, Data de Fabricação, Data de Validade e Estoque Inicial. Produtos já cadastrados serão reutilizados; os dados existentes não serão sobrescritos.</p>
      <label for="arquivo-importar-estoque">Arquivo da planilha</label>
      <input id="arquivo-importar-estoque" type="file" accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel" required>
      <label for="categoria-importar-estoque">Categoria para produtos novos</label>
      <select id="categoria-importar-estoque">${categorias.map((categoria) => `<option value="${escaparHtml(categoria)}" ${categoria === "Outros" ? "selected" : ""}>${escaparHtml(categoria)}</option>`).join("")}</select>
      <p class="info-note">A primeira aba será lida. Esta importação registra lotes e saldo inicial. Linhas com apenas produto e unidade serão ignoradas; use “Importar catálogo de alimentos” na tela Alimentos para cadastrar produtos sem estoque.</p>
      <div id="resultado-importar-estoque" aria-live="polite"></div>
      <div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-importar-estoque">Cancelar</button><button type="button" class="button button-secondary" id="analisar-importar-estoque">Analisar planilha</button><button type="button" class="button button-primary" id="confirmar-importar-estoque" hidden>Importar dados</button></div>
    </form>`);

  const arquivoInput = document.getElementById("arquivo-importar-estoque");
  const categoriaInput = document.getElementById("categoria-importar-estoque");
  const resultado = document.getElementById("resultado-importar-estoque");
  const analisar = document.getElementById("analisar-importar-estoque");
  const confirmar = document.getElementById("confirmar-importar-estoque");
  let plano = [];

  document.getElementById("cancelar-importar-estoque").addEventListener("click", fecharModal);
  analisar.addEventListener("click", async () => {
    analisar.disabled = true;
    confirmar.hidden = true;
    resultado.innerHTML = '<p class="muted">Lendo arquivo e conferindo os dados...</p>';
    try {
      const registros = await lerPlanilhaEstoque(arquivoInput.files[0]);
      plano = prepararPlano(registros, alimentos, lotes);
      resultado.innerHTML = montarPrevia(plano);
      const prontas = plano.filter((item) => item.statusImportavel).length;
      confirmar.hidden = prontas === 0;
      confirmar.textContent = `Importar ${prontas} linha(s)`;
    } catch (erro) {
      plano = [];
      resultado.innerHTML = `<p class="error-state">${escaparHtml(erro.message)}</p>`;
    } finally {
      analisar.disabled = false;
    }
  });

  confirmar.addEventListener("click", async () => {
    const linhasImportaveis = plano.filter((item) => item.statusImportavel);
    if (!linhasImportaveis.length) return;
    confirmar.disabled = true;
    analisar.disabled = true;
    confirmar.textContent = "Importando…";
    resultado.innerHTML = '<p class="muted">Gravando produtos, lotes e movimentos no Firestore...</p>';
    const criados = { alimentos: 0, lotes: 0 };
    const falhas = [];
    const alimentosCriados = new Map();
    const categoria = categoriaInput.value;
    const dataEntrada = dataParaInput(new Date());

    for (const item of linhasImportaveis) {
      let acaoAtual = "Cadastrar alimentos";
      try {
        let alimentoId = item.alimentoExistente?.id || alimentosCriados.get(item.chaveProduto);
        if (!alimentoId) {
          acaoAtual = "Cadastrar alimentos";
          alimentoId = await salvarAlimento({ nome: item.nome, categoria, unidade: item.unidade, estoqueMinimo: 0 }, contexto.usuario);
          alimentosCriados.set(item.chaveProduto, alimentoId);
          criados.alimentos += 1;
        }
        if (item.criarLote) {
          acaoAtual = "Cadastrar lote e saldo inicial";
          await criarLote({
            alimentoId,
            lote: item.lote,
            dataFabricacao: item.dataFabricacao,
            validade: item.validade,
            quantidade: item.quantidade ?? 0,
            fornecedor: "",
            dataEntrada
          }, contexto.usuario);
          criados.lotes += 1;
        }
      } catch (erro) {
        const detalhe = erro.message?.includes("Você não tem permissão para esta operação")
          ? `Permissão “${acaoAtual}” não liberada. Peça ao Gestor para habilitá-la em Equipe.`
          : erro.message;
        falhas.push(`Linha ${item.linha}: ${detalhe}`);
      }
    }

    if (falhas.length) {
      resultado.innerHTML = `<p class="info-note">Importação concluída com ${criados.alimentos} alimento(s) e ${criados.lotes} lote(s). ${falhas.length} linha(s) falharam.</p><ul class="import-error-list">${falhas.slice(0, 20).map((falha) => `<li>${escaparHtml(falha)}</li>`).join("")}</ul>`;
      if (falhas.length > 20) resultado.insertAdjacentHTML("beforeend", `<p class="muted">Mais ${falhas.length - 20} erro(s) não exibidos.</p>`);
      confirmar.disabled = false;
      analisar.disabled = true;
      confirmar.hidden = true;
      mostrarToast(`Importação parcial: ${criados.alimentos} alimento(s), ${criados.lotes} lote(s), ${falhas.length} falha(s).`, "erro");
      await aoConcluir();
      return;
    }

    fecharModal();
    mostrarToast(`Importação concluída: ${criados.alimentos} alimento(s) e ${criados.lotes} lote(s).`);
    await aoConcluir();
  });
}

function prepararPlano(registros, alimentos, lotes) {
  const alimentosPorNome = new Map(alimentos.map((alimento) => [normalizar(alimento.nome), alimento]));
  const chavesLotes = new Set();
  const nomesAlimentos = new Map(alimentos.map((alimento) => [alimento.id, alimento.nome]));
  const nomesNovos = new Map();
  for (const lote of lotes) {
    const chaveProduto = nomesAlimentos.get(lote.alimentoId);
    if (!chaveProduto) continue;
    chavesLotes.add(chaveLote(normalizar(chaveProduto), lote.lote, lote.dataFabricacao, lote.validade, lote.quantidade));
  }

  return registros.map((registro) => {
    const chaveProduto = normalizar(registro.nome);
    const alimentoExistente = alimentosPorNome.get(chaveProduto) || nomesNovos.get(chaveProduto) || null;
    const erros = [...registro.erros];
    if (nomesNovos.has(chaveProduto) && normalizar(nomesNovos.get(chaveProduto).unidade) !== normalizar(registro.unidade)) {
      erros.push("Este produto aparece com unidades diferentes na planilha.");
    }
    const criarAlimento = !alimentosPorNome.has(chaveProduto) && !nomesNovos.has(chaveProduto);
    if (criarAlimento && !erros.length) nomesNovos.set(chaveProduto, { unidade: registro.unidade });
    const unidadeDiferente = alimentoExistente && normalizar(alimentoExistente.unidade) !== normalizar(registro.unidade);
    const criarLote = registro.temDadosLote;
    let duplicado = false;
    if (criarLote && !erros.length) {
      const chave = chaveLote(chaveProduto, registro.lote, registro.dataFabricacao, registro.validade, registro.quantidade ?? 0);
      duplicado = chavesLotes.has(chave);
      chavesLotes.add(chave);
    }
    const status = erros.length
      ? `Corrigir: ${erros.join(" ")}`
      : duplicado
        ? "Lote já cadastrado; será ignorado."
      : !criarLote
        ? "Sem dados de lote; use Importar catálogo de alimentos."
        : criarAlimento
          ? criarLote ? "Novo alimento e lote" : "Novo alimento"
          : criarLote ? unidadeDiferente ? "Produto existente; unidade atual será mantida" : "Produto existente; novo lote"
            : "Produto já cadastrado; sem alterações";
    return {
      ...registro,
      chaveProduto,
      alimentoExistente: alimentosPorNome.get(chaveProduto) || null,
      criarAlimento,
      criarLote: Boolean(criarLote && !duplicado),
      statusImportavel: !erros.length && criarLote && !duplicado,
      status
    };
  });
}

function chaveLote(chaveProduto, identificacao, fabricacao, validade, quantidade) {
  const codigo = normalizar(identificacao);
  return codigo
    ? `${chaveProduto}|lote:${codigo}`
    : `${chaveProduto}|sem-lote:${fabricacao || ""}|${validade || ""}|${quantidade}`;
}

function normalizar(valor) {
  return String(valor ?? "").trim().normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}

function montarPrevia(plano) {
  const importaveis = plano.filter((item) => item.statusImportavel).length;
  const erros = plano.filter((item) => item.erros.length).length;
  const ignoradas = plano.length - importaveis - erros;
  const exibidos = plano.slice(0, 100);
  return `<p class="info-note">${plano.length} linha(s) reconhecida(s), ${importaveis} pronta(s) para importar, ${ignoradas} ignorada(s), ${erros} com erro. Produtos existentes não serão alterados. Lotes repetidos serão ignorados.</p>
    ${plano.length > exibidos.length ? `<p class="muted">Prévia das primeiras ${exibidos.length} linhas; a importação considera todas.</p>` : ""}
    <div class="table-wrap import-preview-wrap"><table class="data-table import-preview"><thead><tr><th>Linha</th><th>Produto</th><th>Un.</th><th>Lote</th><th>Fabricação</th><th>Validade</th><th>Estoque</th><th>Resultado</th></tr></thead><tbody>${exibidos.map((item) => `<tr><td>${item.linha}</td><td>${escaparHtml(item.nome)}</td><td>${escaparHtml(item.unidade)}</td><td>${escaparHtml(item.lote || "—")}</td><td>${escaparHtml(item.dataFabricacao || "—")}</td><td>${escaparHtml(item.validade || "—")}</td><td>${item.quantidade ?? "—"}</td><td>${escaparHtml(item.status)}</td></tr>`).join("")}</tbody></table></div>`;
}
