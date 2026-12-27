import { associarAlimentoTaco, desassociarAlimentoTaco, importarDadosTaco, listarAlimentosTaco, listarAssociacoesTaco } from "../models/tabelaTaco.js";
import { listarAlimentos } from "../models/alimentos.js";
import { analisarArquivoTaco, FONTE_TACO, NUTRIENTES_TACO } from "../utils/tabelaTaco.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { definirCarregando, formularioValido } from "../views/formularios.js";
import { temPermissao } from "../utils/permissoes.js";

const URL_FONTE_TACO = "https://nepa.unicamp.br/tabela-brasileira-de-composicao-de-alimentos-4a-edicao/";

export async function renderizar(container, contexto) {
  await renderizarTabelaTaco(container, contexto);
}

export async function renderizarTabelaTaco(container, contexto) {
  const podeImportar = temPermissao(contexto.perfil, "catalogos_create");
  const podeAssociar = temPermissao(contexto.perfil, "catalogos_edit");
  container.innerHTML = '<div class="page-loading">Carregando Tabela TACO…</div>';
  try {
    const [alimentosTaco, associacoes, alimentosSiguan] = await Promise.all([
      listarAlimentosTaco(),
      listarAssociacoesTaco(),
      podeAssociar ? listarAlimentos() : Promise.resolve([])
    ]);
    const estado = {
      alimentosTaco,
      alimentosSiguan,
      associacoes: new Map(associacoes.map((item) => [item.tacoId || item.id, item])),
      termo: "",
      podeImportar,
      podeAssociar
    };
    desenhar(container, estado);
    ligar(container, estado, contexto);
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Não foi possível carregar a Tabela TACO</h3><p>${escaparHtml(erro.message)}</p><button type="button" class="button button-secondary" data-retry-taco>Tentar novamente</button></div>`;
    container.querySelector("[data-retry-taco]")?.addEventListener("click", () => renderizarTabelaTaco(container, contexto));
  }
}

function desenhar(container, estado) {
  container.innerHTML = `<section class="taco-toolbar"><label class="search-field"><span>⌕</span><input type="search" id="buscar-taco" placeholder="Pesquisar alimento da TACO" aria-label="Pesquisar alimento pelo nome" value="${escaparHtml(estado.termo)}"></label><div class="toolbar-actions">${estado.podeImportar ? '<button type="button" class="button button-primary" id="importar-dados-taco">⇧ Importar dados TACO</button>' : ""}<a class="button button-secondary" href="${URL_FONTE_TACO}" target="_blank" rel="noopener noreferrer">Fonte oficial</a></div></section><p class="info-note"><strong>Referência independente:</strong> os valores são por 100 g de parte comestível e não alteram os alimentos cadastrados no SIGUAN. Fonte: ${escaparHtml(FONTE_TACO)}</p><p class="result-count" id="resultado-taco-count"></p><div id="tabela-taco">${montarTabela(estado)}</div>`;
}

function montarTabela(estado) {
  const termo = normalizar(estado.termo);
  const itens = estado.alimentosTaco.filter((item) => normalizar(item.nome).includes(termo));
  if (!estado.alimentosTaco.length) {
    return `<div class="empty-state"><span>▤</span><p>A Tabela TACO ainda não foi importada para o banco de dados.</p>${estado.podeImportar ? '<button type="button" class="button button-primary" id="importar-taco-vazio">Importar dados da TACO</button>' : ""}</div>`;
  }
  if (!itens.length) return '<div class="empty-state compact">Nenhum alimento corresponde à pesquisa.</div>';

  return `<div class="table-wrap"><table class="data-table taco-table"><thead><tr><th>Grupo alimentar</th><th>Alimento</th><th>Energia</th><th>Carboidratos</th><th>Proteínas</th><th>Lipídios</th><th>Fibras</th><th>Umidade</th>${estado.podeAssociar ? "<th>Alimento SIGUAN</th>" : ""}<th>Ações</th></tr></thead><tbody>${itens.map((item) => {
    const associacao = estado.associacoes.get(item.id);
    const alimento = estado.alimentosSiguan.find((registro) => registro.id === associacao?.alimentoId);
    const nutrientes = item.nutrientes || {};
    return `<tr><td>${escaparHtml(item.grupo || "—")}</td><td><strong>${escaparHtml(item.nome)}</strong><small class="cell-subtitle">TACO ${escaparHtml(item.codigo)}</small></td><td>${formatarNutriente(nutrientes.energiaKcal, "kcal")}</td><td>${formatarNutriente(nutrientes.carboidratos, "g")}</td><td>${formatarNutriente(nutrientes.proteinas, "g")}</td><td>${formatarNutriente(nutrientes.lipidios, "g")}</td><td>${formatarNutriente(nutrientes.fibras, "g")}</td><td>${formatarNutriente(nutrientes.umidade, "g")}</td>${estado.podeAssociar ? `<td>${escaparHtml(alimento?.nome || (associacao ? "Alimento não encontrado" : "Sem vínculo"))}</td>` : ""}<td><div class="table-actions"><button type="button" class="button button-small button-secondary" data-ver-composicao="${escaparHtml(item.id)}">Composição</button>${estado.podeAssociar ? `<button type="button" class="button button-small ${associacao ? "button-secondary" : "button-primary"}" data-toggle-taco="${escaparHtml(item.id)}" aria-pressed="${Boolean(associacao)}" ${!associacao && !estado.alimentosSiguan.length ? 'disabled title="Cadastre um alimento no SIGUAN antes de associar."' : ""}>${associacao ? "Desassociar" : "Associar"}</button>` : ""}</div></td></tr>`;
  }).join("")}</tbody></table></div>`;
}

function ligar(container, estado, contexto) {
  const atualizarTabela = () => {
    const tabela = container.querySelector("#tabela-taco");
    const contador = container.querySelector("#resultado-taco-count");
    if (!tabela || !contador) return;
    const quantidade = estado.alimentosTaco.filter((item) => normalizar(item.nome).includes(normalizar(estado.termo))).length;
    contador.textContent = `${quantidade} alimento(s)${estado.termo ? ` para “${estado.termo}”` : " na Tabela TACO"}.`;
    tabela.innerHTML = montarTabela(estado);
    ligarAcoesTabela(tabela, estado, contexto, atualizarTabela);
  };
  container.querySelector("#buscar-taco")?.addEventListener("input", (evento) => {
    estado.termo = evento.currentTarget.value;
    atualizarTabela();
  });
  container.querySelector("#importar-dados-taco")?.addEventListener("click", () => abrirImportacaoTaco(estado, contexto, container));
  container.querySelector("#importar-taco-vazio")?.addEventListener("click", () => abrirImportacaoTaco(estado, contexto, container));
  atualizarTabela();
}

function ligarAcoesTabela(tabela, estado, contexto, atualizarTabela) {
  tabela.querySelectorAll("[data-ver-composicao]").forEach((botao) => botao.addEventListener("click", () => {
    const item = estado.alimentosTaco.find((registro) => registro.id === botao.dataset.verComposicao);
    if (item) abrirComposicao(item);
  }));
  tabela.querySelectorAll("[data-toggle-taco]").forEach((botao) => botao.addEventListener("click", async () => {
    const item = estado.alimentosTaco.find((registro) => registro.id === botao.dataset.toggleTaco);
    if (!item || !estado.podeAssociar) return;
    const associacao = estado.associacoes.get(item.id);
    if (associacao) {
      botao.disabled = true;
      try {
        await desassociarAlimentoTaco(item.id);
        estado.associacoes.delete(item.id);
        mostrarToast("Vínculo removido. O alimento TACO e o cadastro SIGUAN foram mantidos.");
        atualizarTabela();
      } catch (erro) {
        mostrarToast(erro.message, "erro");
        botao.disabled = false;
      }
      return;
    }
    abrirModalAssociacao(item, estado, contexto, atualizarTabela);
  }));
}

function abrirComposicao(item) {
  const nutrientes = item.nutrientes || {};
  const linhas = NUTRIENTES_TACO.map((nutriente) => `<tr><th scope="row">${escaparHtml(nutriente.rotulo)}</th><td>${formatarNutriente(nutrientes[nutriente.chave], nutriente.unidade)}</td></tr>`).join("");
  abrirModal(`${item.nome} — TACO`, `<p class="muted">${escaparHtml(item.grupo || "")} · código ${escaparHtml(item.codigo)} · valores por 100 g de parte comestível.</p><div class="table-wrap"><table class="data-table"><thead><tr><th>Componente</th><th>Quantidade</th></tr></thead><tbody>${linhas}</tbody></table></div><p class="muted">${escaparHtml(item.fonte || FONTE_TACO)}</p><div class="modal-actions"><button type="button" class="button button-secondary" id="fechar-composicao-taco">Fechar</button></div>`);
  document.getElementById("fechar-composicao-taco")?.addEventListener("click", fecharModal);
}

function abrirModalAssociacao(item, estado, contexto, atualizarTabela) {
  const opcoes = estado.alimentosSiguan.map((alimento) => `<option value="${escaparHtml(alimento.id)}">${escaparHtml(alimento.nome)} · ${escaparHtml(alimento.categoria || "")}</option>`).join("");
  abrirModal(`Associar ${item.nome}`, `<form id="form-associar-taco" class="form-stack"><p class="muted">Escolha um alimento já cadastrado no SIGUAN. A Tabela TACO continuará como referência independente.</p><label>Alimento SIGUAN<select name="alimentoId" required><option value="">Selecione um alimento</option>${opcoes}</select></label><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-associacao-taco">Cancelar</button><button type="submit" class="button button-primary">Associar</button></div></form>`);
  const form = document.getElementById("form-associar-taco");
  form.querySelector("#cancelar-associacao-taco").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formularioValido(form)) return;
    const botao = form.querySelector('[type="submit"]');
    definirCarregando(botao, true);
    try {
      const alimentoId = new FormData(form).get("alimentoId");
      await associarAlimentoTaco(item.id, alimentoId, contexto.usuario);
      const alimento = estado.alimentosSiguan.find((registro) => registro.id === alimentoId);
      estado.associacoes.set(item.id, { id: item.id, tacoId: item.id, alimentoId });
      fecharModal();
      mostrarToast(`${item.nome} associado a ${alimento?.nome || "alimento SIGUAN"}.`);
      atualizarTabela();
    } catch (erro) {
      mostrarToast(erro.message, "erro");
      definirCarregando(botao, false);
    }
  });
}

function abrirImportacaoTaco(estado, contexto, container) {
  abrirModal("Importar Tabela TACO", `<form id="form-importar-taco" class="form-stack"><p class="muted">Selecione a planilha TACO oficial (.xls/.xlsx) ou um CSV com a mesma estrutura. A importação grava apenas a coleção independente da TACO e atualiza registros pelo código TACO.</p><label>Arquivo da Tabela TACO<input id="arquivo-taco" type="file" accept=".xls,.xlsx,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" required></label><div id="previa-taco" aria-live="polite"></div><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-importacao-taco">Cancelar</button><button type="button" class="button button-secondary" id="analisar-taco">Analisar arquivo</button><button type="button" class="button button-primary" id="confirmar-taco" hidden>Importar dados</button></div></form>`);
  const file = document.getElementById("arquivo-taco");
  const result = document.getElementById("previa-taco");
  const analyze = document.getElementById("analisar-taco");
  const confirm = document.getElementById("confirmar-taco");
  let plan = [];
  document.getElementById("cancelar-importacao-taco").addEventListener("click", fecharModal);
  analyze.addEventListener("click", async () => {
    analyze.disabled = true;
    confirm.hidden = true;
    result.innerHTML = '<p class="muted">Lendo a planilha TACO…</p>';
    try {
      plan = await analisarArquivoTaco(file.files[0]);
      const validos = plan.filter((item) => !item.erros.length);
      const erros = plan.filter((item) => item.erros.length);
      result.innerHTML = `<p class="info-note">${validos.length} alimento(s) pronto(s) para importar; ${erros.length} linha(s) com erro. Os registros com mesmo código TACO serão atualizados.</p>${erros.length ? `<details class="reference-import-errors"><summary>Linhas para revisar (${erros.length})</summary><ul>${erros.slice(0, 100).map((item) => `<li>Linha ${item.linha}: ${escaparHtml(item.erros.join(" "))}</li>`).join("")}</ul></details>` : ""}<p class="muted">Prévia: ${validos.slice(0, 6).map((item) => `${item.codigo} · ${escaparHtml(item.nome)}`).join("; ")}${validos.length > 6 ? `; e mais ${validos.length - 6}` : ""}</p>`;
      confirm.hidden = false;
      confirm.disabled = validos.length === 0;
      confirm.textContent = validos.length ? `Importar ${validos.length} alimento(s)` : "Nenhum registro válido";
    } catch (erro) {
      plan = [];
      result.innerHTML = `<p class="error-state">${escaparHtml(erro.message)}</p>`;
    } finally {
      analyze.disabled = false;
    }
  });
  confirm.addEventListener("click", async () => {
    const validos = plan.filter((item) => !item.erros.length);
    if (!validos.length) return;
    definirCarregando(confirm, true, "Importando…");
    analyze.disabled = true;
    try {
      const resultado = await importarDadosTaco(validos, contexto.usuario);
      fecharModal();
      mostrarToast(`Tabela TACO importada: ${resultado.importados} novos e ${resultado.atualizados} atualizados.`);
      await renderizarTabelaTaco(container, contexto);
    } catch (erro) {
      result.innerHTML = `<p class="error-state">${escaparHtml(erro.message)}</p>`;
      definirCarregando(confirm, false);
      analyze.disabled = false;
    }
  });
}

function formatarNutriente(valor, unidade) {
  if (valor === null || valor === undefined || valor === "") return "—";
  if (typeof valor === "string") return `${escaparHtml(valor)}${unidade ? ` ${unidade}` : ""}`;
  return `${new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 3 }).format(valor)} ${unidade}`;
}

function normalizar(valor) {
  return String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}
