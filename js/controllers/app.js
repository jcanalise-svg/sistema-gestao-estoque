/* Inicialização, sessão, navegação e carregamento das páginas do sistema. */
import { observarAutenticacao, buscarPerfil, criarPerfilFuncionario, sair } from "../models/auth.js";
import { inicializarLogin, abrirTrocaSenha } from "./login.js";
import { abrirPerfil } from "./perfil.js";
import { mostrarToast } from "../views/toast.js";
import { inicializarNotificacoesValidade, encerrarNotificacoesValidade } from "../models/notificacoesValidade.js";
import { aplicarAvatarLocal } from "../utils/avatars.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { podeAdministrarEquipe, podeAcessarRota, temPermissao } from "../utils/permissoes.js";
import { PERFIL, ROTAS_POR_ID, STATUS_USUARIO } from "../config.js";
import * as fluxograma from "./fluxograma.js";
const elementos = {
  login: document.getElementById("login-screen"),
  pendente: document.getElementById("pending-screen"),
  bloqueado: document.getElementById("blocked-screen"),
  app: document.getElementById("app-shell"),
  pagina: document.getElementById("page-container"),
  titulo: document.getElementById("page-heading")
};
let usuarioAtual = null;
let perfilAtual = null;
let autenticacaoEmAndamento = false;
let paginaAtual = "painel-modulos";

// Mantém o mapa de ações em dia quando uma tela adiciona controles sem navegar.
new MutationObserver(() => {
  if (paginaAtual !== "fluxograma") fluxograma.registrarTela(paginaAtual, elementos.pagina);
}).observe(elementos.pagina, { childList: true, subtree: true });
// Rotas adicionadas ao menu durante a sessão entram no fluxograma imediatamente.
new MutationObserver(() => {
  if (paginaAtual === "fluxograma") void navegar("fluxograma");
}).observe(document.querySelector(".side-nav"), { childList: true, subtree: true });

inicializarLogin({
  antesDeAutenticar: () => { autenticacaoEmAndamento = true; },
  aoAutenticar: async (usuario) => {
    await tratarUsuario(usuario);
  },
  aoFinalizarTentativa: () => { autenticacaoEmAndamento = false; }
});

observarAutenticacao(async (usuario) => {
  if (autenticacaoEmAndamento) return;
  if (!usuario) { encerrarNotificacoesValidade(); mostrarTela("login"); usuarioAtual = null; perfilAtual = null; return; }
  try { await tratarUsuario(usuario); }
  catch (erro) { mostrarToast(erro.message, "erro"); }
});

document.getElementById("logout-button").addEventListener("click", efetuarSaida);
document.getElementById("change-password-button").addEventListener("click",()=>abrirTrocaSenha(usuarioAtual));
document.getElementById("developer-team-button").addEventListener("click", () => { void abrirEquipeDesenvolvedora(); });
document.getElementById("profile-button").addEventListener("click", () => {
  if (usuarioAtual && perfilAtual) void abrirPerfil(usuarioAtual, perfilAtual);
});
document.getElementById("pending-logout").addEventListener("click", efetuarSaida);
document.getElementById("blocked-logout").addEventListener("click", efetuarSaida);
document.addEventListener("click", (evento) => {
  const botao = evento.target.closest("[data-page]");
  if (botao) void navegar(botao.dataset.page);
});
document.addEventListener("sigu:navigate", (evento) => void navegar(evento.detail));

async function abrirEquipeDesenvolvedora() {
  if (!perfilAtual || !usuarioAtual) return;
  const dialogo = document.createElement("dialog");
  dialogo.className = "modal";
  dialogo.setAttribute("aria-labelledby", "developer-team-title");
  dialogo.innerHTML = '<div class="modal-header"><h2 id="developer-team-title">Equipe desenvolvedora</h2><button type="button" class="button button-secondary button-small" data-close-developers>Fechar</button></div><div class="modal-content" id="developer-team-content"><div class="page-loading">Carregando equipe desenvolvedora...</div></div>';
  document.body.append(dialogo);
  const fechar = () => { dialogo.close(); dialogo.remove(); };
  dialogo.querySelector("[data-close-developers]").addEventListener("click", fechar);
  dialogo.addEventListener("click", (evento) => { if (evento.target === dialogo) fechar(); });
  dialogo.showModal();
  try {
    const { listarEquipeDesenvolvedora } = await import("../models/equipeDesenvolvedora.js");
    const integrantes = await listarEquipeDesenvolvedora();
    const conteudo = dialogo.querySelector("#developer-team-content");
    conteudo.innerHTML = integrantes.length
      ? `<ul class="developer-team-list">${integrantes.map((integrante) => `<li><strong>${escaparHtml(integrante.nome || "Nome não informado")} <span class="developer-team-role">(${escaparHtml(integrante.funcao || "Função não informada")})</span></strong></li>`).join("")}</ul>`
      : '<div class="empty-state"><span>♙</span><p>Nenhum integrante da equipe desenvolvedora foi cadastrado.</p></div>';
  } catch (erro) {
    dialogo.querySelector("#developer-team-content").innerHTML = `<div class="error-state"><h3>Não foi possível carregar a equipe</h3><p>${escaparHtml(erro.message)}</p></div>`;
  }
}

async function tratarUsuario(usuario) {
  encerrarNotificacoesValidade();
  usuarioAtual = usuario;
  let perfil = await buscarPerfil(usuario.uid);
  // Contas sem perfil entram como funcionários pendentes, sem permissões.
  if (!perfil) {
    perfil = await criarPerfilFuncionario(usuario);
  }
  if (!perfil) {
    await sair();
    throw new Error("Não foi possível criar o perfil desta conta.");
  }
  if (perfil.status === STATUS_USUARIO.pendente) { perfilAtual = perfil; mostrarTela("pendente"); return; }
  if (perfil.status !== STATUS_USUARIO.aprovado) {
    perfilAtual = perfil;
    document.getElementById("blocked-title").textContent = perfil.status === STATUS_USUARIO.bloqueado ? "Acesso bloqueado" : "Cadastro não aprovado";
    document.getElementById("blocked-message").textContent = perfil.status === STATUS_USUARIO.bloqueado ? "Seu acesso foi bloqueado pelo Gestor da UAN. Entre em contato para mais informações." : "Sua solicitação não foi aprovada. Entre em contato com o Gestor da UAN.";
    mostrarTela("bloqueado"); return;
  }
  if (![PERFIL.chefe, PERFIL.funcionario].includes(perfil.role)) throw new Error("Perfil de usuário inválido.");
  perfilAtual = perfil;
  fluxograma.resetarFluxograma();
  preencherDadosUsuario();
  configurarNavegacao();
  mostrarTela("app");
  const primeiraPagina = paginaPermitidaInicial();
  if (primeiraPagina) await navegar(primeiraPagina);
  else elementos.pagina.innerHTML = '<div class="error-state"><h3>Nenhuma permissão disponível</h3><p>Solicite ao Gestor da UAN a liberação de pelo menos um módulo do sistema.</p></div>';
  inicializarNotificacoesValidade(usuario, perfil);
  // Dados de demonstração só são inseridos por iniciativa explícita do Gestor.
  if (perfil.role === PERFIL.chefe && new URLSearchParams(location.search).get("seed") === "1") {
    try { const modulo = await import("../../seed.js"); await modulo.popularDadosIniciais(usuario); mostrarToast("Dados de demonstração inseridos."); }
    catch (erro) { mostrarToast(erro.message, "erro"); }
  }
}

function preencherDadosUsuario() {
  const nome = perfilAtual.nome || usuarioAtual.email || "Usuário";
  const cargo = perfilAtual.role === PERFIL.chefe ? "Gestor" : (perfilAtual.cargo || "Administrador");
  const nomeComCargo = `${nome} (${cargo})`;
  document.getElementById("user-name").textContent = nomeComCargo;
  document.getElementById("topbar-user-name").textContent = nomeComCargo;
  document.getElementById("developer-team-button").hidden = perfilAtual.status !== STATUS_USUARIO.aprovado;
  document.getElementById("user-role").textContent = cargo;
  aplicarAvatarLocal(usuarioAtual.uid);
}

function configurarNavegacao() {
  document.querySelectorAll("[data-manager-only]").forEach((item) => item.classList.toggle("hidden", !podeAdministrarEquipe(perfilAtual)));
  document.querySelectorAll("[data-permission]").forEach((item) => {
    item.classList.toggle("hidden", !temPermissao(perfilAtual, item.dataset.permission));
  });
  document.querySelectorAll('[data-page="fluxograma"]').forEach((item) => {
    item.classList.toggle("hidden", !fluxograma.temAcessoFluxograma(perfilAtual));
  });
  const moduloEstoque = ["alimentos_view", "estoque_view", "recebimentos_view", "movimentacoes_view", "relatorios_view", "catalogos_view"].some((chave) => temPermissao(perfilAtual, chave));
  const moduloRelatorios = temPermissao(perfilAtual, "relatorios_view") || temPermissao(perfilAtual, "estoque_view");
  const moduloFichas = temPermissao(perfilAtual, "ftp_view") || temPermissao(perfilAtual, "ftp_referencias_view");
  const moduloGestao = podeAdministrarEquipe(perfilAtual);
  const moduloAdministracao = perfilAtual.role === PERFIL.chefe || ["database_backup", "database_restore", "database_delete"].some((chave) => temPermissao(perfilAtual, chave));
  const moduloEstado = { moduloEstoque, moduloFichas, moduloRelatorios, moduloGestao, moduloAdministracao };
  document.querySelectorAll("[data-module-label]").forEach((item) => {
    const modulo = item.dataset.moduleLabel;
    const permitido = moduloAutorizado(modulo, moduloEstado);
    item.classList.toggle("hidden", !permitido || modulo !== moduloDaPagina(paginaAtual));
  });
  document.querySelectorAll("[data-module]").forEach((item) => {
    const modulo = item.dataset.module;
    const permitidoNoModulo = moduloAutorizado(modulo, moduloEstado);
    const permitidoNaTela = item.dataset.modulePermissionAny
      ? item.dataset.modulePermissionAny.split(",").some((chave) => temPermissao(perfilAtual, chave))
      : !item.dataset.permission || temPermissao(perfilAtual, item.dataset.permission);
    const permitido = permitidoNoModulo && permitidoNaTela;
    item.classList.toggle("hidden", !permitido || modulo !== moduloDaPagina(paginaAtual));
  });
  document.querySelectorAll("[data-global-page]").forEach((item) => {
    const permitido = item.dataset.globalPage === "fluxograma" ? fluxograma.temAcessoFluxograma(perfilAtual)
      : item.dataset.globalPage === "gestao" ? moduloGestao
        : item.dataset.globalPage === "administracao" ? moduloAdministracao : false;
    const pertenceAoModuloAtual = !item.closest(".side-nav")
      || (item.dataset.globalPage === "gestao" && (moduloDaPagina(paginaAtual) !== "gestao" || moduloGestao))
      || (item.dataset.globalPage === "fluxograma" && moduloDaPagina(paginaAtual) === "sistema")
      || (item.dataset.globalPage === "administracao" && moduloDaPagina(paginaAtual) === "administracao");
    item.classList.toggle("hidden", !permitido || !pertenceAoModuloAtual);
  });
  elementos.app.classList.toggle("module-landing", paginaAtual === "painel-modulos");
}

function moduloAutorizado(modulo, estado) {
  if (modulo === "estoque") return estado.moduloEstoque;
  if (modulo === "relatorios") return estado.moduloRelatorios;
  if (modulo === "ftp") return estado.moduloFichas;
  if (modulo === "cardapios") return temPermissao(perfilAtual, "cardapios_view");
  if (modulo === "categorias" || modulo === "taco") return temPermissao(perfilAtual, "catalogos_view");
  if (modulo === "gestao") return estado.moduloGestao;
  if (modulo === "administracao") return estado.moduloAdministracao;
  if (modulo === "sistema") return fluxograma.temAcessoFluxograma(perfilAtual);
  return false;
}

function moduloDaPagina(pagina) {
  return ROTAS_POR_ID[pagina]?.grupoNavegacao || "inicio";
}

function paginaPermitidaInicial() {
  return "painel-modulos";
}

async function navegar(pagina) {
  const rota = ROTAS_POR_ID[pagina];
  if (!rota || !perfilAtual) return;
  if (!podeAcessarRota(perfilAtual, rota)) return mostrarToast("Você não tem permissão para abrir esta tela.", "erro");
  paginaAtual = pagina;
  configurarNavegacao();
  document.querySelectorAll("[data-page]").forEach((botao) => botao.classList.toggle("is-active", botao.dataset.page === pagina));
  elementos.titulo.textContent = rota.titulo || "Gestão de Estoque";
  elementos.pagina.innerHTML = '<div class="page-loading">Carregando tela...</div>';
  try {
    const contexto = { usuario: { ...usuarioAtual, nome: perfilAtual.nome }, perfil: perfilAtual };
    const tela = await import(`./${rota.controlador}`);
    await tela.renderizar(elementos.pagina, contexto);
    if (pagina !== "fluxograma") fluxograma.registrarTela(pagina, elementos.pagina);
    elementos.pagina.focus({ preventScroll: true });
  } catch (erro) {
    elementos.pagina.innerHTML = `<div class="error-state"><h3>Não foi possível abrir esta tela</h3><p>${String(erro.message || "Erro inesperado").replace(/[&<>"']/g, "")}</p><button class="button button-secondary" id="tentar-pagina">Tentar novamente</button></div>`;
    elementos.pagina.querySelector("#tentar-pagina")?.addEventListener("click", () => navegar(paginaAtual));
  }
}

function mostrarTela(nome) {
  elementos.login.classList.toggle("hidden", nome !== "login");
  elementos.pendente.classList.toggle("hidden", nome !== "pendente");
  elementos.bloqueado.classList.toggle("hidden", nome !== "bloqueado");
  elementos.app.classList.toggle("hidden", nome !== "app");
}

async function efetuarSaida() {
  encerrarNotificacoesValidade();
  try { await sair(); mostrarTela("login"); usuarioAtual = null; perfilAtual = null; }
  catch (erro) { mostrarToast(erro.message, "erro"); }
}

if ("serviceWorker" in navigator && location.protocol !== "file:") {
  window.addEventListener("load", () => navigator.serviceWorker.register("/sw.js").catch((erro) => console.warn("Service Worker não registrado:", erro)));
}




