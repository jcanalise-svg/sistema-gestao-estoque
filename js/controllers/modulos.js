import { escaparHtml } from "../utils/sanitizar.js";
import { temPermissao } from "../utils/permissoes.js";

const ROTAS_ESTOQUE = [
  ["estoque-por-lote", "estoque_view"], ["conferencia-recebimento", "recebimentos_view"],
  ["alimentos", "alimentos_view"], ["movimentacoes", "movimentacoes_view"],
  ["relatorios", "relatorios_view"]
];

export async function renderizar(container, contexto) {
  const modulos = [];
  const rotaEstoque = ROTAS_ESTOQUE.find(([, permissao]) => temPermissao(contexto.perfil, permissao))?.[0];
  if (rotaEstoque) modulos.push({ id: rotaEstoque, nome: "Controle de Estoque", descricao: "Alimentos, lotes, recebimentos, movimentações e relatórios conforme seu acesso.", icone: "▤", cor: "stock" });
  if (temPermissao(contexto.perfil, "ftp_view")) modulos.push({ id: "fichas-tecnicas", nome: "Fichas Técnicas de Preparação", descricao: "Padronize preparações, consulte custos e organize a produção.", icone: "▧", cor: "ftp" });
  if (temPermissao(contexto.perfil, "cardapios_view")) modulos.push({ id: "planejamento-cardapios", nome: "Planejamento de Cardápios", descricao: "Organize refeições usando fichas autorizadas, sem gerar baixas de estoque.", icone: "▦", cor: "menus" });
  if (temPermissao(contexto.perfil, "catalogos_view")) modulos.push({ id: "cadastros", nome: "Categorias e unidades", descricao: "Consulte e mantenha as categorias e unidades autorizadas para os cadastros de alimentos.", icone: "▣", cor: "catalogs" });
  container.innerHTML = `<section class="module-home-heading"><span class="eyebrow">SIGUAN· SISTEMA DE GESTÃO DA UAN</span><h2>Módulos autorizados</h2><p>Entre em uma área de trabalho. Cada módulo mantém sua interface e utiliza dados compartilhados somente quando necessário.</p></section>${modulos.length ? `<section class="module-card-grid">${modulos.map((modulo) => `<article class="module-card module-card-${modulo.cor}"><span class="module-card-icon" aria-hidden="true">${modulo.icone}</span><h3>${escaparHtml(modulo.nome)}</h3><p>${escaparHtml(modulo.descricao)}</p><button type="button" class="button button-primary" data-page="${modulo.id}">Abrir módulo</button></article>`).join("")}</section>` : '<section class="empty-state panel"><span>♙</span><h3>Nenhum módulo liberado</h3><p>Solicite ao Gestor da UAN a liberação dos módulos necessários.</p></section>'}<section class="module-integration-note"><strong>Integração entre módulos</strong><span>O planejamento consulta dados das fichas e do estoque de acordo com as permissões. Planejar não movimenta saldos; movimentações reais permanecem registradas no módulo de estoque.</span></section>`;
}
