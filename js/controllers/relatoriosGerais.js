import { temPermissao } from "../utils/permissoes.js";
import { escaparHtml } from "../utils/sanitizar.js";

export function renderizar(container, contexto) {
  const podeVerEstoque = temPermissao(contexto.perfil, "estoque_view");
  const podeVerRelatorios = temPermissao(contexto.perfil, "relatorios_view");
  const opcoes = [
    { id: "relatorios", titulo: "Controle de Estoque", descricao: "Posição, estoque baixo, validade, movimentações, recebimentos e histórico de alimentos.", icone: "▤", cor: "stock", visivel: podeVerEstoque || podeVerRelatorios }
  ].filter((item) => item.visivel);

  container.innerHTML = `<section class="module-home-heading"><span class="eyebrow">SIGUAN· RELATÓRIOS</span><h2>Relatórios</h2><p>Selecione a área cujos dados deseja consultar.</p></section>${opcoes.length ? `<section class="module-card-grid">${opcoes.map((item) => `<article class="module-card module-card-${item.cor}"><span class="module-card-icon" aria-hidden="true">${item.icone}</span><h3>${escaparHtml(item.titulo)}</h3><p>${escaparHtml(item.descricao)}</p><button type="button" class="button button-primary" data-page="${item.id}">Ver opções</button></article>`).join("")}</section>` : '<section class="empty-state panel"><h3>Nenhum relatório disponível</h3><p>Solicite ao Gestor a permissão de relatórios.</p></section>'}`;
}
