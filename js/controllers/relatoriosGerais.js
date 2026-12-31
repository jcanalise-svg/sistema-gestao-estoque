import { temPermissao } from "../utils/permissoes.js";
import { escaparHtml } from "../utils/sanitizar.js";

export function renderizar(container, contexto) {
  const podeVerEstoque = temPermissao(contexto.perfil, "estoque_view");
  const podeVerRelatorios = temPermissao(contexto.perfil, "relatorios_view");
  const opcoes = [
    { titulo: "Controle de Estoque", descricao: "Alimentos, lotes, recebimentos, movimentações e relatórios conforme seu acesso.", icone: "▤", cor: "stock", visivel: podeVerEstoque || podeVerRelatorios, rota: "relatorios" },
    { titulo: "Fichas Técnicas de Preparação", descricao: "Padronize preparações, consulte custos e organize a produção.", icone: "▧", cor: "ftp", visivel: temPermissao(contexto.perfil, "ftp_view") },
    { titulo: "Planejamento de Cardápios", descricao: "Organize refeições usando fichas autorizadas, sem gerar baixas de estoque.", icone: "▦", cor: "menus", visivel: temPermissao(contexto.perfil, "cardapios_view") },
    { titulo: "Tabela TACO", descricao: "Consulte a composição nutricional dos alimentos e associe referências aos cadastros do SIGUAN.", icone: "▤", cor: "catalogs", visivel: temPermissao(contexto.perfil, "catalogos_view") }
  ].filter((item) => item.visivel);

  container.innerHTML = `<section class="module-home-heading"><span class="eyebrow">SIGUAN· RELATÓRIOS</span><h2>Relatórios</h2><p>Selecione a área cujos dados deseja consultar.</p></section>${opcoes.length ? `<section class="module-card-grid">${opcoes.map((item) => `<article class="module-card module-card-${item.cor}"><span class="module-card-icon" aria-hidden="true">${item.icone}</span><h3>${escaparHtml(item.titulo)}</h3><p>${escaparHtml(item.descricao)}</p>${item.rota ? `<button type="button" class="button button-primary" data-page="${item.rota}">Abrir módulo</button>` : ""}</article>`).join("")}</section>` : '<section class="empty-state panel"><h3>Nenhum relatório disponível</h3><p>Solicite ao Gestor a permissão de relatórios.</p></section>'}`;
}
