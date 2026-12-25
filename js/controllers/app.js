/* Inicialização, sessão, navegação e carregamento das páginas do sistema. */
import { observarAutenticacao, buscarPerfil, criarPerfilFuncionario, sair } from "../models/auth.js";
import { inicializarLogin, abrirTrocaSenha } from "./login.js";
import { abrirPerfil } from "./perfil.js";
import { mostrarToast } from "../views/toast.js";
import { inicializarNotificacoesValidade, encerrarNotificacoesValidade } from "../models/notificacoesValidade.js";
import { aplicarAvatarLocal } from "../utils/avatars.js";
import { podeAdministrarEquipe, PERMISSOES_TELAS, temPermissao } from "../utils/permissoes.js";
import { PAGINAS, PERFIL, STATUS_USUARIO } from "../config.js";
import * as visaoGeral from "./visaoGeral.js";
import * as alimentos from "./alimentos.js";
import * as estoquePorLote from "./estoquePorLote.js";
import * as conferenciaRecebimento from "./conferenciaRecebimento.js";
import * as movimentacoes from "./movimentacoes.js";
import * as funcionarios from "./funcionarios.js";
import * as relatorios from "./relatorios.js";
import * as cadastros from "./catalogos.js";
import * as desenvolvedores from "./desenvolvedores.js";
import * as fluxograma from "./fluxograma.js";
import * as fichasTecnicas from "./fichasTecnicas.js";
import * as modulos from "./modulos.js";
import * as cardapios from "./planejamentoCardapios.js";
import * as referenciasFTP from "./referenciasFTP.js";

const telas = {
  "painel-modulos": modulos,
  "visao-geral": visaoGeral,
  alimentos,
  "estoque-por-lote": estoquePorLote,
  "conferencia-recebimento": conferenciaRecebimento,
  movimentacoes,
  funcionarios,
  cadastros,
  relatorios,
  desenvolvedores,
  fluxograma,
  "fichas-tecnicas": fichasTecnicas,
  "planejamento-cardapios": cardapios,
  "referencias-ftp": referenciasFTP
};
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
document.getElementById("profile-button").addEventListener("click", () => {
  if (usuarioAtual && perfilAtual) void abrirPerfil(usuarioAtual, perfilAtual);
});
document.getElementById("pending-logout").addEventListener("click", efetuarSaida);
document.getElementById("blocked-logout").addEventListener("click", efetuarSaida);
document.addEventListener("click", (evento) => {
  const botao = evento.target.closest("[data-page]");
  if (botao) void navegar(botao.dataset.page);
});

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
  document.getElementById("user-name").textContent = nome;
  document.getElementById("topbar-user-name").textContent = nome;
  document.getElementById("user-role").textContent = perfilAtual.role === PERFIL.chefe ? "Gestor" : (perfilAtual.cargo || "Administrador");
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
  const moduloEstoque = ["alimentos_view", "estoque_view", "recebimentos_view", "movimentacoes_view", "catalogos_view", "relatorios_view"].some((chave) => temPermissao(perfilAtual, chave));
  const moduloFichas = temPermissao(perfilAtual, "ftp_view") || temPermissao(perfilAtual, "ftp_referencias_view");
  const moduloGestao = podeAdministrarEquipe(perfilAtual);
  document.querySelectorAll("[data-module-label]").forEach((item) => {
    const modulo = item.dataset.moduleLabel;
    const permitido = modulo === "estoque" ? moduloEstoque
      : modulo === "ftp" ? moduloFichas
        : modulo === "cardapios" ? temPermissao(perfilAtual, "cardapios_view")
          : modulo === "gestao" ? moduloGestao
            : modulo === "sistema" ? fluxograma.temAcessoFluxograma(perfilAtual) : false;
    item.classList.toggle("hidden", !permitido || modulo !== moduloDaPagina(paginaAtual));
  });
  document.querySelectorAll("[data-module]").forEach((item) => {
    const modulo = item.dataset.module;
    const permitidoNoModulo = modulo === "estoque" ? moduloEstoque
      : modulo === "ftp" ? moduloFichas
        : modulo === "cardapios" ? temPermissao(perfilAtual, "cardapios_view")
          : modulo === "gestao" ? moduloGestao
            : modulo === "sistema" ? fluxograma.temAcessoFluxograma(perfilAtual) : false;
    const permitidoNaTela = !item.dataset.permission || temPermissao(perfilAtual, item.dataset.permission);
    const permitido = permitidoNoModulo && permitidoNaTela;
    item.classList.toggle("hidden", !permitido || modulo !== moduloDaPagina(paginaAtual));
  });
  document.querySelectorAll("[data-global-page]").forEach((item) => {
    const permitido = item.dataset.globalPage === "fluxograma" ? fluxograma.temAcessoFluxograma(perfilAtual)
      : item.dataset.globalPage === "gestao" ? moduloGestao : false;
    item.classList.toggle("hidden", !permitido);
  });
  elementos.app.classList.toggle("module-landing", paginaAtual === "painel-modulos");
}

function moduloDaPagina(pagina) {
  if (["alimentos", "estoque-por-lote", "conferencia-recebimento", "movimentacoes", "cadastros", "relatorios"].includes(pagina)) return "estoque";
  if (["fichas-tecnicas", "referencias-ftp"].includes(pagina)) return "ftp";
  if (pagina === "planejamento-cardapios") return "cardapios";
  if (["funcionarios", "desenvolvedores"].includes(pagina)) return "gestao";
  if (pagina === "fluxograma") return "sistema";
  return "inicio";
}

function paginaPermitidaInicial() {
  return "painel-modulos";
}

async function navegar(pagina) {
  if (!telas[pagina] || !perfilAtual) return;
  if (pagina === "fluxograma" && !fluxograma.temAcessoFluxograma(perfilAtual)) return mostrarToast("Você não tem permissão para visualizar o fluxograma.", "erro");
  if (["funcionarios", "desenvolvedores"].includes(pagina) && !podeAdministrarEquipe(perfilAtual)) return mostrarToast("A gestão da equipe é exclusiva do Gestor.", "erro");
  const permissao = PERMISSOES_TELAS[pagina];
  if (permissao && !temPermissao(perfilAtual, permissao)) return;
  paginaAtual = pagina;
  configurarNavegacao();
  document.querySelectorAll("[data-page]").forEach((botao) => botao.classList.toggle("is-active", botao.dataset.page === pagina));
  elementos.titulo.textContent = PAGINAS[pagina] || "Gestão de Estoque";
  elementos.pagina.innerHTML = '<div class="page-loading">Carregando tela...</div>';
  try {
    const contexto = { usuario: { ...usuarioAtual, nome: perfilAtual.nome }, perfil: perfilAtual };
    await telas[pagina].renderizar(elementos.pagina, contexto);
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




