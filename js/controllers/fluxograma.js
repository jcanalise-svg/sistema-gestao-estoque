/* Fluxograma vivo: usa a navegação e as ações que as telas realmente exibem. */
import { escaparHtml } from "../utils/sanitizar.js";
import { podeAdministrarEquipe, temPermissao } from "../utils/permissoes.js";

const acoesPorTela = new Map();
const ROTAS_EXCLUIDAS = new Set(["fluxograma"]);
const ACOES_IGNORADAS = /^(fechar|cancelar|voltar|limpar|tentar novamente|atualizar lista)$/i;

const MODULOS = [
  { id: "visao-geral", nome: "Visão geral", acesso: ["dashboard_view"], acoes: [] },
  { id: "alimentos", nome: "Alimentos", acesso: ["alimentos_view"], acoes: [
    ["Cadastrar alimento", ["alimentos_create"]],
    ["Importar catálogo de alimentos", ["alimentos_view", "alimentos_create"]],
    ["Baixar modelo do catálogo", ["alimentos_view", "alimentos_create"]],
    ["Editar alimento", ["alimentos_edit"]],
    ["Excluir alimento ou limpar cadastro", ["alimentos_delete"]],
    ["Ajustar saldo de um lote", ["alimentos_view", "alimentos_edit", "estoque_ajustar"]]
  ] },
  { id: "estoque-por-lote", nome: "Estoque por lote", acesso: ["estoque_view"], acoes: [
    ["Registrar lote e saldo inicial", ["estoque_view", "estoque_lote_create"]],
    ["Importar planilha de estoque", ["estoque_view", "alimentos_create", "estoque_lote_create"]],
    ["Baixar modelo da planilha de estoque", ["estoque_view", "alimentos_create", "estoque_lote_create"]],
    ["Editar dados do lote", ["estoque_lote_edit"]],
    ["Registrar saída a partir do lote", ["estoque_view", "movimentacoes_create"]],
    ["Ativar alertas de validade", ["estoque_view"]]
  ] },
  { id: "conferencia-recebimento", nome: "Conferência de recebimento", acesso: ["recebimentos_view"], acoes: [
    ["Registrar nota de entrada", ["recebimentos_create"]],
    ["Conferir entrega e registrar quantidade aceita", ["recebimentos_conferir"]],
    ["Encerrar nota", ["recebimentos_encerrar"]]
  ] },
  { id: "movimentacoes", nome: "Movimentações", acesso: ["movimentacoes_view"], acoes: [
    ["Registrar saída", ["movimentacoes_create"]],
    ["Alterar movimentação", ["movimentacoes_edit"]],
    ["Excluir a movimentação mais recente", ["movimentacoes_delete"]],
    ["Exportar movimentações CSV", ["movimentacoes_export"]]
  ] },
  { id: "fichas-tecnicas", nome: "Fichas técnicas e produção", acesso: ["ftp_view"], acoes: [
    ["Criar, editar, duplicar e inativar ficha técnica", ["ftp_manage"]],
    ["Visualizar e imprimir ficha técnica / PDF", ["ftp_view"]],
    ["Planejar porções e consultar disponibilidade", ["ftp_plan"]],
    ["Confirmar produção, registrar consumo real e baixar estoque", ["movimentacoes_create"]]
  ] },
  { id: "planejamento-cardapios", nome: "Planejamento de Cardápios", acesso: ["cardapios_view"], acoes: [
    ["Consultar cardápios e preparações", ["cardapios_view"]],
    ["Criar, editar e inativar planejamento", ["cardapios_manage"]],
    ["Consultar fichas autorizadas sem alterar estoque", ["cardapios_view"]]
  ] },
  { id: "cadastros", nome: "Categorias e unidades", acesso: ["catalogos_view"], acoes: [
    ["Cadastrar categoria ou unidade", ["catalogos_create"]],
    ["Alterar categoria ou unidade", ["catalogos_edit"]],
    ["Excluir categoria ou unidade sem uso", ["catalogos_delete"]]
  ] },
  { id: "relatorios", nome: "Relatórios", acesso: ["relatorios_view"], acoes: [
    ["Baixar Excel do controle de estoque", ["relatorios_export"]],
    ["Baixar Excel completo", ["relatorios_export"]],
    ["Baixar Excel de validade, estoque baixo ou período", ["relatorios_export"]],
    ["Imprimir relatórios", ["relatorios_export"]]
  ] },
  { id: "funcionarios", nome: "Funcionários e permissões", gestor: true, acoes: [
    ["Aprovar, bloquear e configurar acessos de funcionários", [], true]
  ] },
  { id: "desenvolvedores", nome: "Equipe de desenvolvedores", gestor: true, acoes: [
    ["Gerenciar equipe de desenvolvedores", [], true]
  ] }
];

export function registrarTela(pagina, container) {
  if (!pagina || ROTAS_EXCLUIDAS.has(pagina)) return;
  const acoes = [...container.querySelectorAll("button, a[role='button']")]
    .filter((item) => !item.disabled && !item.closest(".modal, dialog"))
    .map((item) => (item.getAttribute("aria-label") || item.textContent || "").replace(/\s+/g, " ").trim())
    .filter((texto) => texto && texto.length <= 70 && !ACOES_IGNORADAS.test(texto));
  acoesPorTela.set(pagina, [...new Set(acoes)].slice(0, 12));
}

export function temAcessoFluxograma(perfil) {
  return podeAdministrarEquipe(perfil) || MODULOS.some((modulo) => !modulo.gestor && modulo.acesso?.every((chave) => temPermissao(perfil, chave)));
}

export function resetarFluxograma() {
  acoesPorTela.clear();
}

export async function renderizar(container, contexto) {
  const rotas = MODULOS.filter((modulo) => modulo.gestor
    ? podeAdministrarEquipe(contexto.perfil)
    : modulo.acesso.every((chave) => temPermissao(contexto.perfil, chave)))
    .map((modulo) => ({
      ...modulo,
      acoes: modulo.acoes.filter((acao) => acao[2] === true
        ? podeAdministrarEquipe(contexto.perfil)
        : acao[1].every((chave) => temPermissao(contexto.perfil, chave)))
    }));
  const acoesPessoais = [["Editar perfil pessoal", []], ["Alterar senha", []], ["Sair do sistema", []]];
  const nomeUsuario = contexto.perfil.nome || contexto.usuario.nome || contexto.usuario.email || "Usuário";
  const funcaoUsuario = contexto.perfil.role === "chefe" ? "Gestor" : contexto.perfil.cargo || "Administrador";
  const botaoAvisos = document.getElementById("notifications-button");
  const estadoAvisos = temPermissao(contexto.perfil, "estoque_view") && botaoAvisos && !botaoAvisos.hidden
    ? botaoAvisos.getAttribute("aria-label") || "Avisos de validade"
    : "";

  container.innerHTML = `
    <section class="page-toolbar flow-toolbar">
      <div><h2>Fluxograma de telas e ações</h2><p>O diagrama mostra os módulos e as funções liberadas para sua conta. Cada ação aparece somente quando suas permissões permitem usá-la.</p></div>
      <span class="flow-live"><i aria-hidden="true"></i> Permissões aplicadas</span>
    </section>
    <section class="system-flow-user" aria-label="Perfil do usuário atual">
      <span class="system-flow-user-icon" aria-hidden="true">🧑‍⚕️</span>
      <div><small>Usuário desta sessão</small><strong>${escaparHtml(nomeUsuario)}</strong><span>Função: ${escaparHtml(funcaoUsuario)}</span></div>
      ${estadoAvisos ? `<span class="system-flow-user-alert">🔔 ${escaparHtml(estadoAvisos)}</span>` : ""}
    </section>
    <section class="system-flow" aria-label="Fluxograma do sistema">
      <div class="system-flow-start"><span class="system-flow-icon">1</span><div><strong>Entrar no sistema</strong><small>Login e validação da conta</small></div></div>
      <div class="system-flow-connector" aria-hidden="true"></div>
      <div class="system-flow-gate"><span class="system-flow-icon">2</span><div><strong>Verificar acesso</strong><small>Perfil, unidade e permissões definem as telas disponíveis</small></div></div>
      <div class="system-flow-connector" aria-hidden="true"></div>
      <div class="system-flow-module-heading"><span class="system-flow-icon">3</span><div><strong>Usar telas e executar ações permitidas</strong><small>Os botões abaixo levam ao módulo correspondente</small></div></div>
      <div class="system-flow-routes">${rotas.length ? rotas.map((rota) => {
        const acoesVisiveis = [...rota.acoes.map((acao) => acao[0]), ...(acoesPorTela.get(rota.id) || [])];
        const acoes = [...new Set(acoesVisiveis)].filter((acao) => !ACOES_IGNORADAS.test(acao));
        return `<article class="system-flow-route"><button type="button" class="system-flow-route-button" data-flow-go="${escaparHtml(rota.id)}"><span class="system-flow-route-dot" aria-hidden="true">↗</span><strong>${escaparHtml(rota.nome)}</strong><span class="system-flow-route-open">Abrir módulo</span></button>${acoes.length ? `<ul aria-label="Ações permitidas neste módulo">${acoes.map((acao) => `<li><button type="button" class="system-flow-action" data-flow-go="${escaparHtml(rota.id)}">${escaparHtml(acao)}</button></li>`).join("")}</ul>` : '<p class="system-flow-not-seen">Consulta disponível.</p>'}</article>`;
      }).join("") : '<p class="empty-state">Nenhuma tela está liberada para este perfil.</p>'}</div>
      <div class="system-flow-connector" aria-hidden="true"></div>
      <article class="system-flow-route system-flow-account"><strong>Conta pessoal</strong><ul aria-label="Ações pessoais disponíveis">${acoesPessoais.map(([acao]) => `<li><button type="button" class="system-flow-action" data-flow-account="${escaparHtml(acao)}">${escaparHtml(acao)}</button></li>`).join("")}</ul></article>
      <div class="system-flow-connector" aria-hidden="true"></div>
      <div class="system-flow-end"><span class="system-flow-icon">✓</span><div><strong>Dados e histórico</strong><small>As ações permitidas são registradas no Firebase e atualizam os módulos relacionados.</small></div></div>
    </section>
    <p class="system-flow-note">As funções de cadastro, alteração, exclusão, importação e exportação seguem as permissões configuradas pelo Gestor. Controles que dependem de um registro específico, como editar ou excluir uma linha, só aparecem na tela correspondente.</p>`;

  container.querySelectorAll("[data-flow-go]").forEach((botao) => botao.addEventListener("click", () => {
    document.querySelector(`.side-nav [data-page="${CSS.escape(botao.dataset.flowGo)}"]`)?.click();
  }));
  container.querySelectorAll("[data-flow-account]").forEach((botao) => botao.addEventListener("click", () => {
    if (botao.dataset.flowAccount === "Editar perfil pessoal") document.getElementById("profile-button")?.click();
    else if (botao.dataset.flowAccount === "Alterar senha") document.getElementById("change-password-button")?.click();
    else document.getElementById("logout-button")?.click();
  }));
}
