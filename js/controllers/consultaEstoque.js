import { listarAlimentos } from "../models/alimentos.js";
import { listarLotes, listarMovimentacoes } from "../models/lotes.js";
import { listarConferenciasNota, listarNotasEntrada } from "../models/notasEntrada.js";
import { temPermissao } from "../utils/permissoes.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { formatarQuantidade } from "../utils/formatacao.js";
import { diasAte, formatarData } from "../utils/datas.js";

const CONSULTAS = [
  { id: "alimentos", titulo: "Consultar alimento", descricao: "Encontre alimentos por nome ou categoria e veja unidade, estoque mínimo e saldo.", icone: "◈", permissoes: ["alimentos_view"] },
  { id: "lotes", titulo: "Consultar lote", descricao: "Veja alimento, fornecedor, quantidade e datas do lote.", icone: "▤", permissoes: ["estoque_view"] },
  { id: "movimentacoes", titulo: "Consultar movimentações", descricao: "Consulte entradas, saídas e ajustes por período e responsável.", icone: "↕", permissoes: ["movimentacoes_view"] },
  { id: "recebimentos", titulo: "Consultar recebimentos", descricao: "Veja notas, fornecedores e situação da conferência.", icone: "▣", permissoes: ["recebimentos_view"] },
  { id: "validade", titulo: "Consultar validade", descricao: "Localize lotes vencidos ou próximos do vencimento.", icone: "◷", permissoes: ["estoque_view"] },
  { id: "estoque-baixo", titulo: "Consultar estoque baixo", descricao: "Encontre alimentos no mínimo ou abaixo do estoque mínimo.", icone: "⚠", permissoes: ["estoque_view", "alimentos_view"] },
  { id: "historico", titulo: "Histórico de alimento", descricao: "Consulte o histórico por alimento, lote e período.", icone: "▥", permissoes: ["movimentacoes_view"] }
];

export async function renderizar(container, contexto) {
  container.innerHTML = '<div class="page-loading">Carregando consultas…</div>';
  try {
    const disponiveis = CONSULTAS.filter((consulta) => consulta.permissoes.some((chave) => temPermissao(contexto.perfil, chave)));
    const [alimentos, lotes, movimentos, notas] = await Promise.all([
      temPermissao(contexto.perfil, "alimentos_view") ? listarAlimentos() : Promise.resolve([]),
      temPermissao(contexto.perfil, "estoque_view") ? listarLotes() : Promise.resolve([]),
      temPermissao(contexto.perfil, "movimentacoes_view") ? listarMovimentacoes() : Promise.resolve([]),
      temPermissao(contexto.perfil, "recebimentos_view") ? listarNotasEntrada() : Promise.resolve([])
    ]);
    container.innerHTML = `<section class="page-toolbar"><div><h2>Consulta de estoque</h2><p>Escolha o tipo de informação que deseja localizar. Esta área é somente para consulta.</p></div></section><section class="module-card-grid">${disponiveis.map((consulta) => `<article class="module-card module-card-stock"><span class="module-card-icon" aria-hidden="true">${consulta.icone}</span><h3>${escaparHtml(consulta.titulo)}</h3><p>${escaparHtml(consulta.descricao)}</p><button type="button" class="button button-primary" data-consulta="${consulta.id}">Abrir consulta</button></article>`).join("")}</section>`;
    container.querySelectorAll("[data-consulta]").forEach((botao) => botao.addEventListener("click", async () => {
      const tipo = botao.dataset.consulta;
      if (tipo === "alimentos") renderizarConsultaAlimentos(container, alimentos, contexto);
      else if (tipo === "lotes") renderizarConsultaLotes(container, alimentos, lotes, contexto);
      else if (tipo === "movimentacoes") renderizarConsultaMovimentacoes(container, alimentos, lotes, movimentos, contexto);
      else if (tipo === "historico") renderizarConsultaHistorico(container, alimentos, lotes, movimentos, contexto);
      else if (tipo === "recebimentos") await renderizarConsultaRecebimentos(container, notas, lotes, contexto);
      else if (tipo === "validade") renderizarConsultaValidade(container, alimentos, lotes, contexto);
      else if (tipo === "estoque-baixo") renderizarConsultaEstoqueBaixo(container, alimentos, lotes, contexto);
    }));
  } catch (erro) {
    container.innerHTML = `<section class="error-state"><h3>Não foi possível carregar as consultas</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-retry>Tentar novamente</button></section>`;
    container.querySelector("[data-retry]")?.addEventListener("click", () => renderizar(container, contexto));
  }
}

function renderizarConsultaAlimentos(container, alimentos, contexto) {
  const categorias = [...new Set(alimentos.map((item) => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  container.innerHTML = `<section class="page-toolbar"><div><h2>Consultar alimentos</h2><p>Filtre por nome do alimento ou categoria.</p></div><button class="button button-secondary" id="voltar-consultas">Voltar às consultas</button></section><section class="panel"><div class="filter-row filter-wrap"><label class="search-field"><span>⌕</span><input id="consulta-nome" type="search" placeholder="Nome do alimento" aria-label="Buscar pelo nome"></label><label>Categoria<select id="consulta-categoria"><option value="" selected>Selecione categoria</option><option value="todos">Todos</option>${categorias.map((item) => `<option value="${escaparHtml(item)}">${escaparHtml(item)}</option>`).join("")}</select></label><span class="result-count" id="consulta-contagem"></span></div><div id="consulta-tabela"></div></section>`;
  const atualizar = () => {
    const termo = normalizar(container.querySelector("#consulta-nome").value);
    const categoria = container.querySelector("#consulta-categoria").value;
    const categoriaSelecionada = Boolean(categoria);
    const temFiltro = Boolean(termo || categoriaSelecionada);
    const filtrados = temFiltro ? alimentos.filter((item) => (!termo || normalizar(item.nome).startsWith(termo)) && (!categoria || categoria === "todos" || item.categoria === categoria)).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")) : [];
    container.querySelector("#consulta-contagem").textContent = temFiltro ? `${filtrados.length} alimento(s)` : "Selecione um filtro";
    container.querySelector("#consulta-tabela").innerHTML = temFiltro
      ? tabela(["Alimento", "Categoria", "Unidade", "Estoque mínimo"], filtrados.map((item) => [item.nome, item.categoria || "—", item.unidade || "—", `${formatarQuantidade(item.estoqueMinimo)} ${item.unidade || ""}`]))
      : '<div class="empty-state compact"><p>Digite o nome ou selecione uma categoria para consultar.</p></div>';
  };
  container.querySelector("#consulta-nome").addEventListener("input", atualizar);
  container.querySelector("#consulta-categoria").addEventListener("change", atualizar);
  container.querySelector("#voltar-consultas").addEventListener("click", () => renderizar(container, contexto));
  atualizar();
}

function renderizarConsultaLotes(container, alimentos, lotes, contexto) {
  const categorias = [...new Set(alimentos.map((item) => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  container.innerHTML = `<section class="page-toolbar"><div><h2>Consultar lotes</h2><p>Filtre pelo nome do alimento, categoria ou situação da validade.</p></div><button class="button button-secondary" id="voltar-consultas">Voltar às consultas</button></section><section class="panel"><div class="filter-row filter-wrap"><label>Lote<input id="consulta-lote-codigo" type="search" placeholder="Identificação do lote" aria-label="Buscar pelo início da identificação do lote"></label><label class="search-field"><span>⌕</span><input id="consulta-lote-nome" type="search" placeholder="Nome do alimento" aria-label="Buscar lote pelo nome do alimento"></label><label>Categoria<select id="consulta-lote-categoria"><option value="" selected>Selecione categoria</option><option value="todos">Todos</option>${categorias.map((item) => `<option value="${escaparHtml(item)}">${escaparHtml(item)}</option>`).join("")}</select></label><label>Situação da validade<select id="consulta-lote-validade"><option value="" selected>Selecione Situação de validade</option><option value="todos">Todos</option><option value="vencido">Vencido</option><option value="proximo">Próximo do vencimento</option><option value="dentro">Dentro da validade</option><option value="sem-estoque">Sem estoque</option></select></label><span class="result-count" id="consulta-lote-contagem"></span></div><div id="consulta-lote-tabela"></div></section>`;
  const atualizar = () => {
    const loteTermo = normalizar(container.querySelector("#consulta-lote-codigo").value);
    const termo = normalizar(container.querySelector("#consulta-lote-nome").value);
    const categoria = container.querySelector("#consulta-lote-categoria").value;
    const situacao = container.querySelector("#consulta-lote-validade").value;
    const temFiltro = Boolean(loteTermo || termo || categoria || situacao);
    const filtrados = temFiltro ? lotes.filter((lote) => {
      const alimento = alimentos.find((item) => item.id === lote.alimentoId);
      const dias = diasAte(lote.validade);
      const quantidade = Number(lote.quantidade || 0);
      const bateValidade = !situacao || situacao === "todos"
        || (situacao === "sem-estoque" && quantidade <= 0)
        || (quantidade > 0 && situacao === "vencido" && dias !== null && dias < 0)
        || (quantidade > 0 && situacao === "proximo" && dias !== null && dias >= 0 && dias <= 30)
        || (quantidade > 0 && situacao === "dentro" && dias !== null && dias > 30);
      return (!loteTermo || normalizar(lote.lote).startsWith(loteTermo))
        && (!termo || normalizar(alimento?.nome).startsWith(termo))
        && (!categoria || categoria === "todos" || alimento?.categoria === categoria)
        && bateValidade;
    }).sort((a, b) => {
      const alimentoA = alimentos.find((item) => item.id === a.alimentoId)?.nome || "";
      const alimentoB = alimentos.find((item) => item.id === b.alimentoId)?.nome || "";
      return alimentoA.localeCompare(alimentoB, "pt-BR") || String(a.lote || "").localeCompare(String(b.lote || ""), "pt-BR");
    }) : [];
    container.querySelector("#consulta-lote-contagem").textContent = temFiltro ? `${filtrados.length} lote(s)` : "";
    container.querySelector("#consulta-lote-tabela").innerHTML = temFiltro
      ? tabela(["Lote", "Alimento", "Categoria", "Fornecedor", "Quantidade", "Validade", "Situação"], filtrados.map((lote) => { const alimento = alimentos.find((item) => item.id === lote.alimentoId); const dias = diasAte(lote.validade); const saldoZero = Number(lote.quantidade || 0) <= 0; const status = saldoZero ? "Sem estoque" : dias === null ? "Sem validade" : dias < 0 ? "Vencido" : dias <= 30 ? "Próximo do vencimento" : "Dentro da validade"; return [lote.lote || "—", `<span${saldoZero ? ' class="lot-zero-highlight"' : ""}>${escaparHtml(alimento?.nome || "Alimento removido")}</span>`, alimento?.categoria || "—", lote.fornecedor || "—", `<span${saldoZero ? ' class="lot-zero-highlight"' : ""}>${formatarQuantidade(lote.quantidade)} ${escaparHtml(alimento?.unidade || "")}</span>`, formatarData(lote.validade), status]; }))
      : '<div class="empty-state compact"><p>Digite o nome ou selecione uma categoria ou situação para consultar.</p></div>';
  };
  container.querySelectorAll("#consulta-lote-codigo, #consulta-lote-nome").forEach((campo) => campo.addEventListener("input", atualizar));
  container.querySelector("#consulta-lote-categoria").addEventListener("change", atualizar);
  container.querySelector("#consulta-lote-validade").addEventListener("change", atualizar);
  container.querySelector("#voltar-consultas").addEventListener("click", () => renderizar(container, contexto));
  atualizar();
}

function renderizarConsultaMovimentacoes(container, alimentos, lotes, movimentos, contexto) {
  const responsavelPorUid = new Map();
  for (const movimento of movimentos) {
    if (movimento.responsavelUid && movimento.responsavelNome) responsavelPorUid.set(movimento.responsavelUid, movimento.responsavelNome);
  }
  const nomeResponsavel = (movimento) => movimento.responsavelNome
    || responsavelPorUid.get(movimento.responsavelUid)
    || (movimento.responsavelUid === contexto.usuario.uid ? contexto.perfil.nome : "")
    || "Não informado";
  const nomes = [...new Set(movimentos.map(nomeResponsavel).filter((nome) => nome !== "Não informado"))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  container.innerHTML = `<section class="page-toolbar"><div><h2>Consultar movimentações</h2><p>Filtre por alimento, lote, tipo, responsável e período.</p></div><button class="button button-secondary" id="voltar-consultas">Voltar às consultas</button></section><section class="panel"><div class="filter-row filter-wrap"><label>Lote<input id="consulta-mov-lote" type="search" placeholder="Identificação do lote" aria-label="Buscar pelo início da identificação do lote"></label><label class="search-field"><span>⌕</span><input id="consulta-mov-alimento" type="search" placeholder="Nome do alimento" aria-label="Buscar pelo início do nome do alimento"></label><label>Tipo<select id="consulta-mov-tipo"><option value="" selected>Selecione tipo</option><option value="todos">Todos</option><option value="entrada">Entrada</option><option value="saida">Saída</option><option value="ajuste">Ajuste</option></select></label><label>Responsável<select id="consulta-mov-responsavel"><option value="" selected>Selecione responsável</option><option value="todos">Todos</option>${nomes.map((nome) => `<option value="${escaparHtml(nome)}">${escaparHtml(nome)}</option>`).join("")}</select></label><label>De<input id="consulta-mov-inicio" type="date" aria-label="Data inicial"></label><label>Até<input id="consulta-mov-fim" type="date" aria-label="Data final"></label><span class="result-count" id="consulta-mov-contagem"></span></div><div id="consulta-mov-tabela"></div></section>`;
  const atualizar = () => {
    const termo = normalizar(container.querySelector("#consulta-mov-alimento").value);
    const loteTermo = normalizar(container.querySelector("#consulta-mov-lote").value);
    const tipo = container.querySelector("#consulta-mov-tipo").value;
    const responsavel = container.querySelector("#consulta-mov-responsavel").value;
    const inicio = container.querySelector("#consulta-mov-inicio").value;
    const fim = container.querySelector("#consulta-mov-fim").value;
    const temFiltro = Boolean(termo || loteTermo || tipo || responsavel || inicio || fim);
    const filtrados = temFiltro ? movimentos.filter((movimento) => {
      const alimento = alimentos.find((item) => item.id === movimento.alimentoId);
      const lote = lotes.find((item) => item.id === movimento.loteId);
      const data = movimento.createdAt?.toDate ? movimento.createdAt.toDate() : new Date(movimento.createdAt || 0);
      const dia = Number.isNaN(data.getTime()) ? "" : `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
      return (!termo || normalizar(alimento?.nome).startsWith(termo))
        && (!loteTermo || normalizar(lote?.lote).startsWith(loteTermo))
        && (!tipo || tipo === "todos" || movimento.tipo === tipo)
        && (!responsavel || responsavel === "todos" || nomeResponsavel(movimento) === responsavel)
        && (!inicio || (dia && dia >= inicio))
        && (!fim || (dia && dia <= fim));
    }).sort((a, b) => {
      const dataA = a.createdAt?.toMillis?.() ?? new Date(a.createdAt || 0).getTime();
      const dataB = b.createdAt?.toMillis?.() ?? new Date(b.createdAt || 0).getTime();
      return dataB - dataA;
    }) : [];
    container.querySelector("#consulta-mov-contagem").textContent = temFiltro ? `${filtrados.length} movimentação(ões)` : "";
    container.querySelector("#consulta-mov-tabela").innerHTML = temFiltro
      ? tabela(["Lote", "Alimento", "Data / hora", "Tipo", "Quantidade", "Responsável"], filtrados.map((movimento) => { const alimento = alimentos.find((item) => item.id === movimento.alimentoId); const lote = lotes.find((item) => item.id === movimento.loteId); return [lote?.lote || "—", alimento?.nome || "Alimento removido", formatarDataHoraConsulta(movimento.createdAt), movimento.tipo || "—", formatarQuantidade(movimento.quantidade), nomeResponsavel(movimento)]; }))
      : '<div class="empty-state compact"><p>Digite, selecione um filtro ou informe um período para consultar.</p></div>';
  };
  container.querySelectorAll("#consulta-mov-alimento, #consulta-mov-lote").forEach((campo) => campo.addEventListener("input", atualizar));
  container.querySelectorAll("#consulta-mov-tipo, #consulta-mov-responsavel, #consulta-mov-inicio, #consulta-mov-fim").forEach((campo) => campo.addEventListener("change", atualizar));
  container.querySelector("#voltar-consultas").addEventListener("click", () => renderizar(container, contexto));
  atualizar();
}

function formatarDataHoraConsulta(valor) {
  const data = valor?.toDate ? valor.toDate() : new Date(valor || 0);
  return Number.isNaN(data.getTime()) ? "—" : new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(data);
}

async function renderizarConsultaRecebimentos(container, notas, lotes, contexto) {
  const fornecedores = [...new Set(notas.map((nota) => nota.fornecedor).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const conferencias = [];
  for (const nota of notas) {
    const registros = await listarConferenciasNota(nota.id);
    registros.forEach((registro) => conferencias.push({ ...registro, notaId: nota.id, numeroNota: nota.numeroNota, fornecedor: nota.fornecedor, dataNota: nota.dataNota }));
  }
  const responsaveis = [...new Set(conferencias.map((item) => item.responsavelNome).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  container.innerHTML = `<section class="page-toolbar"><div><h2>Consultar recebimentos</h2><p>Filtre por fornecedor, nota, situação e período.</p></div><button class="button button-secondary" id="voltar-consultas">Voltar às consultas</button></section><section class="panel"><div class="filter-row filter-wrap"><label>Lote<input id="consulta-rec-lote" type="search" placeholder="Identificação do lote"></label><label>Responsável pela conferência<select id="consulta-rec-responsavel"><option value="" selected>Selecione responsável</option><option value="todos">Todos</option>${responsaveis.map((nome) => `<option value="${escaparHtml(nome)}">${escaparHtml(nome)}</option>`).join("")}</select></label><label>Fornecedor<select id="consulta-rec-fornecedor"><option value="" selected>Selecione fornecedor</option><option value="todos">Todos</option>${fornecedores.map((item) => `<option value="${escaparHtml(item)}">${escaparHtml(item)}</option>`).join("")}</select></label><label>Número da nota<input id="consulta-rec-nota" type="search" placeholder="Número da nota"></label><label>Situação<select id="consulta-rec-status"><option value="" selected>Selecione situação</option><option value="todos">Todas</option><option value="aguardando">Aguardando</option><option value="parcial">Parcial</option><option value="concluida">Concluída</option></select></label><label>De<input id="consulta-rec-inicio" type="date"></label><label>Até<input id="consulta-rec-fim" type="date"></label><span class="result-count" id="consulta-rec-contagem"></span></div><div id="consulta-rec-tabela"></div></section>`;
  const atualizar = () => {
    const loteTermo = normalizar(container.querySelector("#consulta-rec-lote").value);
    const responsavel = container.querySelector("#consulta-rec-responsavel").value;
    const fornecedor = container.querySelector("#consulta-rec-fornecedor").value;
    const numero = normalizar(container.querySelector("#consulta-rec-nota").value);
    const status = container.querySelector("#consulta-rec-status").value;
    const inicio = container.querySelector("#consulta-rec-inicio").value;
    const fim = container.querySelector("#consulta-rec-fim").value;
    const temFiltro = Boolean(loteTermo || responsavel || fornecedor || numero || status || inicio || fim);
    const filtradas = temFiltro ? notas.filter((nota) => {
      const data = nota.dataNota || dataInput(nota.createdAt);
      const lotesNota = lotes.filter((lote) => lote.notaId === nota.id);
      return (!loteTermo || lotesNota.some((lote) => normalizar(lote.lote).startsWith(loteTermo)))
        && (!responsavel || responsavel === "todos" || conferencias.some((item) => item.notaId === nota.id && item.responsavelNome === responsavel))
        && (!fornecedor || fornecedor === "todos" || nota.fornecedor === fornecedor)
        && (!numero || normalizar(nota.numeroNota).startsWith(numero))
        && (!status || status === "todos" || nota.status === status)
        && (!inicio || (data && data >= inicio))
        && (!fim || (data && data <= fim));
    }) : [];
    container.querySelector("#consulta-rec-contagem").textContent = temFiltro ? `${filtradas.length} recebimento(s)` : "";
    container.querySelector("#consulta-rec-tabela").innerHTML = temFiltro ? tabela(["Lote", "Data", "Fornecedor", "Nota", "Situação", "Responsável pela conferência"], filtradas.map((nota) => { const lotesNota = lotes.filter((lote) => lote.notaId === nota.id); const responsaveisNota = [...new Set(conferencias.filter((item) => item.notaId === nota.id).map((item) => item.responsavelNome).filter(Boolean))]; return [lotesNota.map((lote) => lote.lote || "—").join(", ") || "—", formatarData(nota.dataNota || nota.createdAt), nota.fornecedor || "—", nota.numeroNota || "—", nota.status || "—", responsaveisNota.join(", ") || "Ainda não conferido"]; })) : '<div class="empty-state compact"><p>Informe um filtro para consultar recebimentos.</p></div>';
  };
  container.querySelectorAll("#consulta-rec-nota, #consulta-rec-lote").forEach((campo) => campo.addEventListener("input", atualizar));
  container.querySelectorAll("#consulta-rec-responsavel, #consulta-rec-fornecedor, #consulta-rec-status, #consulta-rec-inicio, #consulta-rec-fim").forEach((campo) => campo.addEventListener("change", atualizar));
  container.querySelector("#voltar-consultas").addEventListener("click", () => renderizar(container, contexto));
  atualizar();
}

function renderizarConsultaValidade(container, alimentos, lotes, contexto) {
  const categorias = [...new Set(alimentos.map((item) => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  container.innerHTML = `<section class="page-toolbar"><div><h2>Consultar validade</h2><p>Localize lotes por categoria, período e situação.</p></div><button class="button button-secondary" id="voltar-consultas">Voltar às consultas</button></section><section class="panel"><div class="filter-row filter-wrap"><label>Categoria<select id="consulta-val-categoria"><option value="" selected>Selecione categoria</option><option value="todos">Todos</option>${categorias.map((item) => `<option value="${escaparHtml(item)}">${escaparHtml(item)}</option>`).join("")}</select></label><label>Situação<select id="consulta-val-status"><option value="" selected>Selecione situação</option><option value="todos">Todas</option><option value="vencido">Vencido</option><option value="proximo">Próximo do vencimento</option><option value="dentro">Dentro da validade</option><option value="sem-validade">Sem validade</option></select></label><label>De<input id="consulta-val-inicio" type="date"></label><label>Até<input id="consulta-val-fim" type="date"></label><span class="result-count" id="consulta-val-contagem"></span></div><div id="consulta-val-tabela"></div></section>`;
  const atualizar = () => {
    const categoria = container.querySelector("#consulta-val-categoria").value;
    const status = container.querySelector("#consulta-val-status").value;
    const inicio = container.querySelector("#consulta-val-inicio").value;
    const fim = container.querySelector("#consulta-val-fim").value;
    const temFiltro = Boolean(categoria || status || inicio || fim);
    const filtrados = temFiltro ? lotes.filter((lote) => {
      if (Number(lote.quantidade || 0) <= 0) return false;
      const alimento = alimentos.find((item) => item.id === lote.alimentoId);
      const dias = diasAte(lote.validade);
      const situacao = dias === null ? "sem-validade" : dias < 0 ? "vencido" : dias <= 30 ? "proximo" : "dentro";
      return (!categoria || categoria === "todos" || alimento?.categoria === categoria)
        && (!status || status === "todos" || situacao === status)
        && (!inicio || (lote.validade && lote.validade >= inicio))
        && (!fim || (lote.validade && lote.validade <= fim));
    }) : [];
    container.querySelector("#consulta-val-contagem").textContent = temFiltro ? `${filtrados.length} lote(s)` : "";
    container.querySelector("#consulta-val-tabela").innerHTML = temFiltro ? tabela(["Lote", "Alimento", "Categoria", "Data de fabricação", "Data de entrada", "Data de validade", "Situação", "Quantidade"], filtrados.map((lote) => { const alimento = alimentos.find((item) => item.id === lote.alimentoId); const dias = diasAte(lote.validade); const situacao = dias === null ? "Sem validade" : dias < 0 ? "Vencido" : dias <= 30 ? "Próximo do vencimento" : "Dentro da validade"; return [lote.lote || "—", alimento?.nome || "Alimento removido", alimento?.categoria || "—", formatarData(lote.dataFabricacao), formatarData(lote.dataEntrada), formatarData(lote.validade), situacao, `${formatarQuantidade(lote.quantidade)} ${alimento?.unidade || ""}`]; })) : '<div class="empty-state compact"><p>Selecione um filtro para consultar validades.</p></div>';
  };
  container.querySelectorAll("#consulta-val-categoria, #consulta-val-status, #consulta-val-inicio, #consulta-val-fim").forEach((campo) => campo.addEventListener("change", atualizar));
  container.querySelector("#voltar-consultas").addEventListener("click", () => renderizar(container, contexto));
  atualizar();
}

function renderizarConsultaEstoqueBaixo(container, alimentos, lotes, contexto) {
  const categorias = [...new Set(alimentos.map((item) => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  const saldo = new Map();
  lotes.forEach((lote) => saldo.set(lote.alimentoId, (saldo.get(lote.alimentoId) || 0) + Number(lote.quantidade || 0)));
  container.innerHTML = `<section class="page-toolbar"><div><h2>Consultar estoque baixo</h2><p>Alimentos com estoque mínimo configurado e saldo no limite ou abaixo dele.</p></div><button class="button button-secondary" id="voltar-consultas">Voltar às consultas</button></section><section class="panel"><div class="filter-row filter-wrap"><label>Lote<input id="consulta-baixo-lote" type="search" placeholder="Identificação do lote" aria-label="Buscar pelo início da identificação do lote"></label><label class="search-field"><span>⌕</span><input id="consulta-baixo-nome" type="search" placeholder="Nome do alimento" aria-label="Buscar pelo início do nome"></label><label>Categoria<select id="consulta-baixo-categoria"><option value="" selected>Selecione categoria</option><option value="todos">Todos</option>${categorias.map((item) => `<option value="${escaparHtml(item)}">${escaparHtml(item)}</option>`).join("")}</select></label><label>Situação<select id="consulta-baixo-status"><option value="" selected>Selecione situação</option><option value="todos">Todas</option><option value="sem-estoque">Sem estoque</option><option value="abaixo">Abaixo do mínimo</option><option value="no-limite">No mínimo</option></select></label><span class="result-count" id="consulta-baixo-contagem"></span></div><div id="consulta-baixo-tabela"></div></section>`;
  const atualizar = () => {
    const loteTermo = normalizar(container.querySelector("#consulta-baixo-lote").value);
    const termo = normalizar(container.querySelector("#consulta-baixo-nome").value);
    const categoria = container.querySelector("#consulta-baixo-categoria").value;
    const status = container.querySelector("#consulta-baixo-status").value;
    const temFiltro = Boolean(loteTermo || termo || categoria || status);
    const filtrados = temFiltro ? alimentos.filter((item) => {
      const atual = Number(saldo.get(item.id) || 0);
      const minimo = Number(item.estoqueMinimo || 0);
      const situacao = atual === 0 ? "sem-estoque" : atual < minimo ? "abaixo" : atual === minimo ? "no-limite" : "acima";
      const lotesDoAlimento = lotes.filter((lote) => lote.alimentoId === item.id);
      return minimo > 0
        && atual <= minimo
        && (!termo || normalizar(item.nome).startsWith(termo))
        && (!loteTermo || lotesDoAlimento.some((lote) => normalizar(lote.lote).startsWith(loteTermo)))
        && (!categoria || categoria === "todos" || item.categoria === categoria)
        && (!status || status === "todos" || situacao === status);
    }).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")) : [];
    container.querySelector("#consulta-baixo-contagem").textContent = temFiltro ? `${filtrados.length} alimento(s)` : "";
    container.querySelector("#consulta-baixo-tabela").innerHTML = temFiltro
      ? tabela(["Lote", "Alimento", "Categoria", "Saldo", "Mínimo", "Situação"], filtrados.map((item) => { const atual = Number(saldo.get(item.id) || 0); const minimo = Number(item.estoqueMinimo || 0); const lotesDoAlimento = lotes.filter((lote) => lote.alimentoId === item.id); return [lotesDoAlimento.map((lote) => lote.lote || "—").join(", ") || "—", item.nome, item.categoria || "—", `${formatarQuantidade(atual)} ${item.unidade || ""}`, `${formatarQuantidade(minimo)} ${item.unidade || ""}`, atual === 0 ? "Sem estoque" : atual < minimo ? "Abaixo do mínimo" : "No mínimo"]; }))
      : '<div class="empty-state compact"><p>Digite lote ou nome, ou selecione categoria/situação para consultar.</p></div>';
  };
  container.querySelectorAll("#consulta-baixo-nome, #consulta-baixo-lote").forEach((campo) => campo.addEventListener("input", atualizar));
  container.querySelectorAll("#consulta-baixo-categoria, #consulta-baixo-status").forEach((campo) => campo.addEventListener("change", atualizar));
  container.querySelector("#voltar-consultas").addEventListener("click", () => renderizar(container, contexto));
  atualizar();
}

function renderizarConsultaHistorico(container, alimentos, lotes, movimentos, contexto) {
  const categorias = [...new Set(alimentos.map((item) => item.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
  container.innerHTML = `<section class="page-toolbar"><div><h2>Histórico de alimento</h2><p>Consulte movimentações por alimento, categoria e período.</p></div><button class="button button-secondary" id="voltar-consultas">Voltar às consultas</button></section><section class="panel"><div class="filter-row filter-wrap"><label class="search-field"><span>⌕</span><input id="consulta-hist-nome" type="search" placeholder="Nome do alimento" aria-label="Buscar pelo início do nome"></label><label>Categoria<select id="consulta-hist-categoria"><option value="" selected>Selecione categoria</option><option value="todos">Todos</option>${categorias.map((item) => `<option value="${escaparHtml(item)}">${escaparHtml(item)}</option>`).join("")}</select></label><label>Lote<input id="consulta-hist-lote" type="search" placeholder="Identificação do lote"></label><label>De<input id="consulta-hist-inicio" type="date"></label><label>Até<input id="consulta-hist-fim" type="date"></label><span class="result-count" id="consulta-hist-contagem"></span></div><div id="consulta-hist-tabela"></div></section>`;
  const atualizar = () => {
    const termo = normalizar(container.querySelector("#consulta-hist-nome").value);
    const categoria = container.querySelector("#consulta-hist-categoria").value;
    const loteTermo = normalizar(container.querySelector("#consulta-hist-lote").value);
    const inicio = container.querySelector("#consulta-hist-inicio").value;
    const fim = container.querySelector("#consulta-hist-fim").value;
    const temFiltro = Boolean(termo || categoria || loteTermo || inicio || fim);
    const filtrados = temFiltro ? movimentos.filter((movimento) => {
      const alimento = alimentos.find((item) => item.id === movimento.alimentoId);
      const lote = lotes.find((item) => item.id === movimento.loteId);
      const data = movimento.createdAt?.toDate ? movimento.createdAt.toDate() : new Date(movimento.createdAt || 0);
      const dia = Number.isNaN(data.getTime()) ? "" : `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
      return (!termo || normalizar(alimento?.nome).startsWith(termo))
        && (!categoria || categoria === "todos" || alimento?.categoria === categoria)
        && (!loteTermo || normalizar(lote?.lote).startsWith(loteTermo))
        && (!inicio || (dia && dia >= inicio))
        && (!fim || (dia && dia <= fim));
    }).sort((a, b) => (b.createdAt?.toMillis?.() ?? new Date(b.createdAt || 0).getTime()) - (a.createdAt?.toMillis?.() ?? new Date(a.createdAt || 0).getTime())) : [];
    container.querySelector("#consulta-hist-contagem").textContent = temFiltro ? `${filtrados.length} movimentação(ões)` : "";
    container.querySelector("#consulta-hist-tabela").innerHTML = temFiltro ? tabela(["Lote", "Alimento", "Data / hora", "Tipo", "Quantidade", "Responsável"], filtrados.map((movimento) => { const alimento = alimentos.find((item) => item.id === movimento.alimentoId); const lote = lotes.find((item) => item.id === movimento.loteId); return [lote?.lote || "—", alimento?.nome || "Alimento removido", formatarDataHoraConsulta(movimento.createdAt), movimento.tipo || "—", formatarQuantidade(movimento.quantidade), movimento.responsavelNome || "—"]; })) : '<div class="empty-state compact"><p>Informe um filtro para consultar o histórico.</p></div>';
  };
  container.querySelectorAll("#consulta-hist-nome, #consulta-hist-lote").forEach((campo) => campo.addEventListener("input", atualizar));
  container.querySelectorAll("#consulta-hist-categoria, #consulta-hist-inicio, #consulta-hist-fim").forEach((campo) => campo.addEventListener("change", atualizar));
  container.querySelector("#voltar-consultas").addEventListener("click", () => renderizar(container, contexto));
  atualizar();
}

function dataInput(valor) {
  const data = valor?.toDate ? valor.toDate() : new Date(valor || 0);
  return Number.isNaN(data.getTime()) ? "" : `${data.getFullYear()}-${String(data.getMonth() + 1).padStart(2, "0")}-${String(data.getDate()).padStart(2, "0")}`;
}

function mostrarTabela(container, titulo, cabecalhos, linhas) {
  container.innerHTML = `<section class="page-toolbar"><div><h2>${escaparHtml(titulo)}</h2><p>Consulta somente leitura.</p></div><button class="button button-secondary" data-voltar-consultas>Voltar às consultas</button></section><section class="panel">${tabela(cabecalhos, linhas)}</section>`;
  container.querySelector("[data-voltar-consultas]").addEventListener("click", () => document.querySelector('[data-page="consulta-estoque"]')?.click());
}

function tabela(cabecalhos, linhas) {
  if (!linhas.length) return '<div class="empty-state compact"><p>Nenhum registro encontrado.</p></div>';
  return `<div class="table-wrap"><table class="data-table"><thead><tr>${cabecalhos.map((item) => `<th>${escaparHtml(item)}</th>`).join("")}</tr></thead><tbody>${linhas.map((linha) => `<tr>${linha.map((cell) => `<td>${typeof cell === "string" && cell.startsWith("<span") ? cell : escaparHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}

function normalizar(valor) {
  return String(valor || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR");
}
