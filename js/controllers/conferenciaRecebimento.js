import { listarNotasEntrada, listarConferenciasNota, criarNotaEntrada, registrarConferencia, concluirNotaEntrada } from "../models/notasEntrada.js";
import { listarAlimentos } from "../models/alimentos.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { formatarQuantidade, formatarDataHora } from "../utils/formatacao.js";
import { formatarData, dataParaInput } from "../utils/datas.js";
import { ordenarAlfabeticamente } from "../utils/ordenacao.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { definirCarregando, formularioValido } from "../views/formularios.js";
import { temPermissao } from "../utils/permissoes.js";

export async function renderizar(container, contexto) {
  container.innerHTML = '<div class="page-loading">Carregando notas de entrada...</div>';
  try {
    const [notas, alimentos] = await Promise.all([listarNotasEntrada(), listarAlimentos()]);
    const mapaAlimentos = new Map(alimentos.map((alimento) => [alimento.id, alimento]));
    const podeCriarNota = temPermissao(contexto.perfil, "recebimentos_create");
    const podeConferir = temPermissao(contexto.perfil, "recebimentos_conferir");
    const podeEncerrar = temPermissao(contexto.perfil, "recebimentos_encerrar");
    container.innerHTML = `<section class="page-toolbar"><div><h2>Conferência de recebimento</h2><p>A quantidade da nota não altera o estoque. Somente o que for aceito na conferência entra como lote.</p></div>${podeCriarNota ? '<button id="nova-nota-entrada" class="button button-primary">＋ Registrar nota</button>' : ""}</section>
      <section class="flow-steps" aria-label="Etapas da conferência"><article><strong>1. Nota</strong><span>Registre fornecedor, data e quantidades previstas sem movimentar o estoque.</span></article><article><strong>2. Conferência</strong><span>Informe o que chegou e o que foi aceito; registre lote e divergências.</span></article><article><strong>3. Estoque</strong><span>Somente a quantidade aceita cria lote e movimentação, juntos e de forma atômica.</span></article></section>
      <section class="panel"><div class="filter-row filter-wrap"><label class="search-field"><span>⌕</span><input id="busca-nota-entrada" type="search" placeholder="Buscar nota ou fornecedor" aria-label="Buscar notas"></label><label class="filter-date" for="filtro-status-nota">Situação<select id="filtro-status-nota"><option value="">Todas</option><option value="aguardando">Aguardando</option><option value="parcial">Parciais</option><option value="concluida">Concluídas</option></select></label><span class="result-count">${notas.length} nota(s)</span></div><div id="tabela-notas-entrada"></div></section>`;

    const busca = container.querySelector("#busca-nota-entrada");
    const filtroStatus = container.querySelector("#filtro-status-nota");
    const renderTabela = () => {
      const termo = busca.value.trim().toLocaleLowerCase("pt-BR");
      const lista = ordenarAlfabeticamente(notas.filter((nota) =>
        (!termo || `${nota.numeroNota} ${nota.fornecedor}`.toLocaleLowerCase("pt-BR").includes(termo))
        && (!filtroStatus.value || nota.status === filtroStatus.value)
      ), (nota) => `${nota.fornecedor} ${nota.numeroNota}`);
      container.querySelector("#tabela-notas-entrada").innerHTML = montarTabela(lista, mapaAlimentos, podeConferir, podeEncerrar);
      container.querySelectorAll("[data-detalhar-nota]").forEach((botao) => botao.addEventListener("click", () => {
        const nota = notas.find((registro) => registro.id === botao.dataset.detalharNota);
        void mostrarDetalhes(nota, mapaAlimentos).catch((erro) => mostrarToast(erro.message, "erro"));
      }));
      if (podeConferir) container.querySelectorAll("[data-conferir-nota]").forEach((botao) => botao.addEventListener("click", () => abrirFormularioConferencia(notas.find((nota) => nota.id === botao.dataset.conferirNota), mapaAlimentos, contexto, container)));
      if (podeEncerrar) container.querySelectorAll("[data-concluir-nota]").forEach((botao) => botao.addEventListener("click", () => abrirFormularioConclusao(notas.find((nota) => nota.id === botao.dataset.concluirNota), contexto, container)));
    };
    busca.addEventListener("input", renderTabela);
    filtroStatus.addEventListener("change", renderTabela);
    container.querySelector("#nova-nota-entrada")?.addEventListener("click", () => abrirFormularioNota(alimentos, contexto, container));
    renderTabela();
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Erro ao carregar as notas</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-retry>Tentar novamente</button></div>`;
    container.querySelector("[data-retry]")?.addEventListener("click", () => renderizar(container, contexto));
  }
}

function montarTabela(notas, mapaAlimentos, podeConferir, podeEncerrar) {
  if (!notas.length) return '<div class="empty-state"><span>▤</span><p>Nenhuma nota de entrada cadastrada.</p></div>';
  const rows = notas.map((nota) => {
    const quantidadePrevista = nota.itens.reduce((total, item) => total + Number(item.quantidadePrevista || 0), 0);
    const quantidadeRecebida = nota.itens.reduce((total, item) => total + Number(item.quantidadeRecebida || 0), 0);
    const quantidadeAceita = nota.itens.reduce((total, item) => total + Number(item.quantidadeAceita || 0), 0);
    const status = statusNota(nota.status);
    const acoes = [
      `<button class="button button-small button-secondary" data-detalhar-nota="${escaparHtml(nota.id)}">Detalhes</button>`,
      nota.status !== "concluida" ? `${podeConferir && nota.itens.length ? `<button class="button button-small button-primary" data-conferir-nota="${escaparHtml(nota.id)}">Conferir entrega</button>` : ""}${podeEncerrar ? `<button class="button button-small button-secondary" data-concluir-nota="${escaparHtml(nota.id)}">Encerrar</button>` : ""}` : ""
    ].join("");
    return `<tr><td><strong>${escaparHtml(nota.numeroNota || "Sem número")}</strong><small class="cell-subtitle">${formatarData(nota.dataNota)}</small></td><td>${escaparHtml(nota.fornecedor || "—")}</td><td><span class="status-pill ${status.classe}">${status.rotulo}</span></td><td>${nota.itens.length}<small class="cell-subtitle">${escaparHtml(nota.itens.map((item) => mapaAlimentos.get(item.alimentoId)?.nome || item.alimentoNome).join(", ") || "Nenhum alimento adicionado")}</small></td><td>${formatarQuantidade(quantidadePrevista)}</td><td>${formatarQuantidade(quantidadeRecebida)}</td><td>${formatarQuantidade(quantidadeAceita)}</td><td><div class="table-actions">${acoes}</div></td></tr>`;
  });
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Nota / data</th><th>Fornecedor</th><th>Situação</th><th>Itens</th><th>Previsto</th><th>Recebido</th><th>Aceito</th><th>Ações</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

function abrirFormularioNota(alimentos, contexto, container) {
  if (!temPermissao(contexto.perfil, "recebimentos_create")) return mostrarToast("Você não tem permissão para registrar notas.", "erro");
  const alimentosOrdenados = ordenarAlfabeticamente(alimentos, (alimento) => alimento.nome);
  abrirModal("Registrar nota de entrada", `<form id="form-nota-entrada" class="form-stack">
    <div class="form-grid"><div><label for="nota-numero">Número da nota *</label><input id="nota-numero" name="numeroNota" maxlength="80" required></div><div><label for="nota-data">Data da nota</label><input id="nota-data" name="dataNota" type="date" value="${dataParaInput(new Date())}"></div></div>
    <label for="nota-fornecedor">Fornecedor</label><input id="nota-fornecedor" name="fornecedor" maxlength="120">
    <label for="nota-observacao">Observação (opcional)</label><textarea id="nota-observacao" name="observacao" maxlength="500" rows="2"></textarea>
    <div class="form-separator"></div><div class="panel-heading"><div><h3>Itens previstos</h3><p>Escolha produtos cadastrados em Alimentos. Um alimento já adicionado não aparece nas outras linhas.</p></div><button type="button" class="button button-secondary button-small" id="adicionar-item-nota">＋ Item</button></div>
    <div id="linhas-nota-entrada" class="receiving-lines"></div>
    <p class="info-note">Deixe os itens vazios para registrar a nota sem alimentos previstos. O estoque só recebe a quantidade confirmada na conferência.</p>
    <div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-nota-entrada">Cancelar</button><button type="submit" class="button button-primary">Salvar nota</button></div>
  </form>`);
  const form = document.getElementById("form-nota-entrada");
  const linhas = form.querySelector("#linhas-nota-entrada");
  const botaoAdicionar = form.querySelector("#adicionar-item-nota");
  const atualizarOpcoesAlimento = () => {
    const selects = [...linhas.querySelectorAll(".nota-alimento")];
    const selecionados = new Set(selects.map((select) => select.value).filter(Boolean));
    selects.forEach((select) => {
      const valorAtual = select.value;
      const opcoes = alimentosOrdenados
        .filter((alimento) => !selecionados.has(alimento.id) || alimento.id === valorAtual)
        .map((alimento) => `<option value="${escaparHtml(alimento.id)}">${escaparHtml(alimento.nome)} (${escaparHtml(alimento.unidade)})</option>`)
        .join("");
      select.innerHTML = `<option value="">Selecione</option>${opcoes}`;
      select.value = valorAtual;
    });
    botaoAdicionar.disabled = selects.length >= 200
      || !alimentosOrdenados.some((alimento) => !selecionados.has(alimento.id));
  };
  const adicionarLinha = () => {
    const linha = document.createElement("div");
    linha.className = "receiving-line";
    linha.innerHTML = `<div><label>Alimento</label><select class="nota-alimento"><option value="">Selecione</option></select></div><div><label>Quantidade prevista</label><input class="nota-quantidade" type="number" min="0.001" step="0.001"></div><button type="button" class="button button-danger-ghost button-small remover-item-nota" aria-label="Remover item">Remover</button>`;
    linha.querySelector(".nota-alimento").addEventListener("change", atualizarOpcoesAlimento);
    linha.querySelector(".remover-item-nota").addEventListener("click", () => {
      linha.remove();
      atualizarOpcoesAlimento();
    });
    linhas.append(linha);
    atualizarOpcoesAlimento();
  };
  adicionarLinha();
  botaoAdicionar.addEventListener("click", adicionarLinha);
  form.querySelector("#cancelar-nota-entrada").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formularioValido(form)) return;
    const itens = [];
    for (const linha of linhas.querySelectorAll(".receiving-line")) {
      const alimentoId = linha.querySelector(".nota-alimento").value;
      const quantidadeTexto = linha.querySelector(".nota-quantidade").value;
      if (!alimentoId && !quantidadeTexto) continue;
      const quantidadePrevista = Number(quantidadeTexto);
      const alimento = alimentos.find((item) => item.id === alimentoId);
      if (!alimento || !Number.isFinite(quantidadePrevista) || quantidadePrevista <= 0 || quantidadePrevista > 1000000000) {
        mostrarToast("Em cada item iniciado, selecione um alimento e informe uma quantidade maior que zero.", "erro");
        return;
      }
      itens.push({ alimentoId: alimento.id, alimentoNome: alimento.nome, quantidadePrevista });
    }
    const botao = form.querySelector('[type="submit"]');
    definirCarregando(botao, true);
    try {
      await criarNotaEntrada(Object.fromEntries(new FormData(form)), itens, contexto.usuario);
      fecharModal();
      mostrarToast(itens.length
        ? "Nota registrada. O estoque permanece inalterado até a conferência."
        : "Nota registrada sem itens; não será possível conferir essa nota.");
      await renderizar(container, contexto);
    } catch (erro) {
      mostrarToast(erro.message, "erro");
    } finally {
      definirCarregando(botao, false);
    }
  });
}

function abrirFormularioConferencia(nota, mapaAlimentos, contexto, container) {
  if (!temPermissao(contexto.perfil, "recebimentos_conferir")) return mostrarToast("Você não tem permissão para conferir recebimentos.", "erro");
  if (!nota || nota.status === "concluida") return;
  const linhas = nota.itens.map((item, indice) => {
    const alimento = mapaAlimentos.get(item.alimentoId);
    const previsto = Number(item.quantidadePrevista || 0);
    const recebido = Number(item.quantidadeRecebida || 0);
    const restante = Math.max(0, previsto - recebido);
    return `<article class="receiving-item">
      <div class="receiving-item-heading"><strong>${escaparHtml(alimento?.nome || item.alimentoNome)}</strong><span>Nota: ${formatarQuantidade(previsto)} ${escaparHtml(alimento?.unidade || "")} · Recebido antes: ${formatarQuantidade(recebido)} · Falta: ${formatarQuantidade(restante)}</span></div>
      <div class="form-grid"><div><label for="conf-recebida-${indice}">Recebido agora *</label><input id="conf-recebida-${indice}" class="conf-recebida" type="number" min="0" step="0.001" value="0" required></div><div><label for="conf-aceita-${indice}">Aceito para o estoque *</label><input id="conf-aceita-${indice}" class="conf-aceita" type="number" min="0" step="0.001" value="0" required></div></div>
      <div class="form-grid"><div><label for="conf-lote-${indice}">Identificação do lote (opcional)</label><input id="conf-lote-${indice}" class="conf-lote" maxlength="80"></div><div><label for="conf-fabricacao-${indice}">Fabricação (opcional)</label><input id="conf-fabricacao-${indice}" class="conf-fabricacao" type="date"></div></div>
      <div class="form-grid"><div><label for="conf-validade-${indice}">Validade (opcional)</label><input id="conf-validade-${indice}" class="conf-validade" type="date"></div><div><label for="conf-motivo-${indice}">Motivo da diferença (obrigatório se houver divergência)</label><input id="conf-motivo-${indice}" class="conf-motivo" maxlength="300"></div></div>
    </article>`;
  }).join("");
  abrirModal(`Conferir nota ${nota.numeroNota || "sem número"}`, `<form id="form-conferencia-entrada" class="form-stack">
    <p class="info-note">Informe quanto chegou e quanto foi aceito. É permitido aceitar quantidade acima da nota; rejeitados ou não entregues não entram no estoque. Preencha o motivo quando houver diferença.</p>
    ${linhas}
    <div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-conferencia">Cancelar</button><button type="submit" class="button button-primary">Confirmar conferência</button></div>
  </form>`);
  const form = document.getElementById("form-conferencia-entrada");
  form.querySelectorAll(".conf-recebida").forEach((input) => input.addEventListener("input", () => {
    const aceita = input.closest(".receiving-item").querySelector(".conf-aceita");
    aceita.max = input.value || "0";
  }));
  form.querySelector("#cancelar-conferencia").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formularioValido(form)) return;
    const linhasConferencia = [...form.querySelectorAll(".receiving-item")].map((linha, indice) => ({
      itemId: String(indice),
      alimentoId: nota.itens[indice].alimentoId,
      quantidadeRecebida: linha.querySelector(".conf-recebida").value,
      quantidadeAceita: linha.querySelector(".conf-aceita").value,
      lote: linha.querySelector(".conf-lote").value,
      dataFabricacao: linha.querySelector(".conf-fabricacao").value,
      validade: linha.querySelector(".conf-validade").value,
      observacao: linha.querySelector(".conf-motivo").value
    }));
    const botao = form.querySelector('[type="submit"]');
    definirCarregando(botao, true);
    try {
      const resultado = await registrarConferencia(nota.id, linhasConferencia, contexto.usuario, nota.conferenciasCount);
      fecharModal();
      mostrarToast(`${resultado.lotesCriados} lote(s) criado(s) com a quantidade aceita.`);
      await renderizar(container, contexto);
    } catch (erro) {
      mostrarToast(erro.message, "erro");
    } finally {
      definirCarregando(botao, false);
    }
  });
}

function abrirFormularioConclusao(nota, contexto, container) {
  if (!temPermissao(contexto.perfil, "recebimentos_encerrar")) return mostrarToast("Você não tem permissão para encerrar notas.", "erro");
  if (!nota || nota.status === "concluida") return;
  abrirModal(`Encerrar nota ${nota.numeroNota}`, `<form id="form-encerrar-nota" class="form-stack">
    <p class="info-note">Ao encerrar, não será possível registrar novas entregas. As quantidades faltantes ficarão registradas como não entregues.</p>
    <label for="motivo-encerramento">Motivo do encerramento *</label><textarea id="motivo-encerramento" name="motivo" maxlength="300" required></textarea>
    <div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-encerramento">Cancelar</button><button type="submit" class="button button-danger">Encerrar nota</button></div>
  </form>`);
  const form = document.getElementById("form-encerrar-nota");
  form.querySelector("#cancelar-encerramento").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formularioValido(form)) return;
    const botao = form.querySelector('[type="submit"]');
    definirCarregando(botao, true);
    try {
      await concluirNotaEntrada(nota.id, form.elements.motivo.value, contexto.usuario);
      fecharModal();
      mostrarToast("Nota encerrada. O estoque não foi alterado.");
      await renderizar(container, contexto);
    } catch (erro) {
      mostrarToast(erro.message, "erro");
    } finally {
      definirCarregando(botao, false);
    }
  });
}

async function mostrarDetalhes(nota, mapaAlimentos) {
  if (!nota) return;
  const conferencias = await listarConferenciasNota(nota.id);
  const itens = nota.itens.map((item) => `<tr><td>${escaparHtml(mapaAlimentos.get(item.alimentoId)?.nome || item.alimentoNome)}</td><td>${formatarQuantidade(item.quantidadePrevista)}</td><td>${formatarQuantidade(item.quantidadeRecebida)}</td><td>${formatarQuantidade(item.quantidadeAceita)}</td><td>${formatarQuantidade(Math.max(0, item.quantidadePrevista - item.quantidadeRecebida))}</td></tr>`).join("");
  const eventos = conferencias.map((conferencia) => `<article class="receiving-history"><strong>${formatarDataHora(conferencia.createdAt)} · ${escaparHtml(conferencia.responsavelNome)}</strong>${conferencia.itens.map((item) => `<p>${escaparHtml(item.alimentoNome)}: recebido ${formatarQuantidade(item.quantidadeRecebida)}, aceito ${formatarQuantidade(item.quantidadeAceita)}${item.observacao ? ` · ${escaparHtml(item.observacao)}` : ""}</p>`).join("")}</article>`).join("");
  abrirModal(`Nota ${nota.numeroNota || "sem número"} · ${nota.fornecedor || "sem fornecedor"}`, `<p class="info-note">Data da nota: ${formatarData(nota.dataNota)}. Situação: ${statusNota(nota.status).rotulo}.</p>
    <div class="table-wrap"><table class="data-table"><thead><tr><th>Alimento</th><th>Previsto</th><th>Recebido</th><th>Aceito</th><th>Faltante</th></tr></thead><tbody>${itens || '<tr><td colspan="5">Nenhum item previsto.</td></tr>'}</tbody></table></div>
    ${nota.observacao ? `<p><strong>Observação:</strong> ${escaparHtml(nota.observacao)}</p>` : ""}
    ${nota.observacaoFechamento ? `<p><strong>Motivo do encerramento:</strong> ${escaparHtml(nota.observacaoFechamento)}</p>` : ""}
    <h3>Histórico de conferências</h3>${eventos || '<p class="muted">Nenhuma entrega conferida.</p>'}
    <div class="modal-actions"><button class="button button-secondary" id="fechar-detalhe-nota">Fechar</button></div>`);
  document.getElementById("fechar-detalhe-nota").addEventListener("click", fecharModal);
}

function statusNota(status) {
  if (status === "concluida") return { rotulo: "Concluída", classe: "status-ok" };
  if (status === "parcial") return { rotulo: "Parcial", classe: "status-warning" };
  return { rotulo: "Aguardando", classe: "status-blocked" };
}
