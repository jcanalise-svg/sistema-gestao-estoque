import { escaparHtml } from "../utils/sanitizar.js";
import { podeAcessarRota, temPermissao } from "../utils/permissoes.js";
import { CARTOES_MODULOS, ROTAS_POR_ID } from "../config.js";

export async function renderizar(container, contexto) {
  const modulos = CARTOES_MODULOS.flatMap((cartao) => {
    const autorizado = cartao.acesso?.every((chave) => temPermissao(contexto.perfil, chave))
      ?? cartao.acessoAlguma?.some((chave) => temPermissao(contexto.perfil, chave));
    if (!autorizado) return [];
    const rotas = cartao.rotas
      ? cartao.rotas.filter((id) => podeAcessarRota(contexto.perfil, ROTAS_POR_ID[id]))
      : [];
    const rota = cartao.rota || rotas[0];
    return rota ? [{ ...cartao, rota, rotas }] : [];
  });

  container.innerHTML = `<section class="module-home-heading"><span class="eyebrow">SIGUAN· SISTEMA DE GESTÃO DA UAN</span><h2>Módulos autorizados</h2><p>Entre em uma área de trabalho. Cada módulo mantém sua interface e utiliza dados compartilhados somente quando necessário.</p></section>${modulos.length ? `<section class="module-card-grid">${modulos.map((modulo) => `<article class="module-card module-card-${modulo.cor}"><span class="module-card-icon" aria-hidden="true">${modulo.icone}</span><h3>${escaparHtml(modulo.nome)}</h3><p>${escaparHtml(modulo.descricao)}</p><button type="button" class="button button-primary" data-page="${modulo.rota}">Abrir módulo</button></article>`).join("")}</section>` : '<section class="empty-state panel"><span>♙</span><h3>Nenhum módulo liberado</h3><p>Solicite ao Gestor da UAN a liberação dos módulos necessários.</p></section>'}<section class="module-integration-note"><strong>Integração entre módulos</strong><span>O planejamento consulta dados das fichas e do estoque de acordo com as permissões. Planejar não movimenta saldos; movimentações reais permanecem registradas no módulo de estoque.</span></section>`;
}
