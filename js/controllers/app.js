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

const telas = {
  "visao-geral": visaoGeral,
  alimentos,
  "estoque-por-lote": estoquePorLote,
  "conferencia-recebimento": conferenciaRecebimento,
  movimentacoes,
  funcionarios,
  cadastros,
  relatorios,
  desenvolvedores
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
let paginaAtual = "visao-geral";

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
document.querySelectorAll("[data-page]").forEach((botao) => botao.addEventListener("click", () => navegar(botao.dataset.page)));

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
  document.getElementById("user-role").textContent = perfilAtual.role === PERFIL.chefe ? "Gestor" : (perfilAtual.cargo || "Funcionário");
  aplicarAvatarLocal(usuarioAtual.uid);
}

function configurarNavegacao() {
  document.querySelectorAll("[data-manager-only]").forEach((item) => item.classList.toggle("hidden", !podeAdministrarEquipe(perfilAtual)));
  document.querySelectorAll("[data-permission]").forEach((item) => {
    item.classList.toggle("hidden", !temPermissao(perfilAtual, item.dataset.permission));
  });
}

function paginaPermitidaInicial() {
  if (temPermissao(perfilAtual, "dashboard_view")) return "visao-geral";
  const primeira = Object.entries(PERMISSOES_TELAS).find(([, permissao]) => temPermissao(perfilAtual, permissao));
  return primeira?.[0] || null;
}

async function navegar(pagina) {
  if (!telas[pagina] || !perfilAtual) return;
  if (["funcionarios", "desenvolvedores"].includes(pagina) && !podeAdministrarEquipe(perfilAtual)) return mostrarToast("A gestão da equipe é exclusiva do Gestor.", "erro");
  const permissao = PERMISSOES_TELAS[pagina];
  if (permissao && !temPermissao(perfilAtual, permissao)) return mostrarToast("Você não tem permissão para acessar esta tela.", "erro");
  paginaAtual = pagina;
  document.querySelectorAll("[data-page]").forEach((botao) => botao.classList.toggle("is-active", botao.dataset.page === pagina));
  elementos.titulo.textContent = PAGINAS[pagina] || "Gestão de Estoque";
  elementos.pagina.innerHTML = '<div class="page-loading">Carregando tela...</div>';
  try {
    const contexto = { usuario: { ...usuarioAtual, nome: perfilAtual.nome }, perfil: perfilAtual };
    await telas[pagina].renderizar(elementos.pagina, contexto);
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




