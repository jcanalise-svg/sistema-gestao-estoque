/* Lembretes de vencimento locais, verificados enquanto o app está em execução. */
import { listarAlimentos } from "./alimentos.js";
import { listarLotes } from "./lotes.js";
import { diasAte, formatarData } from "../utils/datas.js";
import { mostrarToast } from "../views/toast.js";
import { compararAlfabeticamente } from "../utils/ordenacao.js";
import { temPermissao } from "../utils/permissoes.js";

const DIAS_LEMBRETE = [7, 3, 1];
const CHAVE_PREFERENCIAS = "uan-alertas-validade:";
const INTERVALO_VERIFICACAO = 6 * 60 * 60 * 1000;
const TEMPO_RETENCAO = 100 * 24 * 60 * 60 * 1000;
const botao = document.getElementById("notifications-button");

let usuarioAtual = null;
let perfilAtual = null;
let temporizador = null;
let verificacaoEmAndamento = false;

function suportado() {
  return "Notification" in window && "serviceWorker" in navigator && window.isSecureContext;
}

function podeVerEstoque() {
  return temPermissao(perfilAtual, "estoque_view");
}

function lerPreferencias(uid) {
  try {
    const dados = JSON.parse(localStorage.getItem(`${CHAVE_PREFERENCIAS}${uid}`) || "{}");
    const enviados = dados.enviados && typeof dados.enviados === "object" ? dados.enviados : {};
    const limite = Date.now() - TEMPO_RETENCAO;
    for (const [chave, data] of Object.entries(enviados)) {
      if (!Number.isFinite(Date.parse(data)) || Date.parse(data) < limite) delete enviados[chave];
    }
    return { ativo: dados.ativo === true, enviados };
  } catch {
    return { ativo: false, enviados: {} };
  }
}

function salvarPreferencias(uid, preferencias) {
  try { localStorage.setItem(`${CHAVE_PREFERENCIAS}${uid}`, JSON.stringify(preferencias)); }
  catch (erro) { console.warn("Não foi possível salvar a preferência de notificações:", erro); }
}

function atualizarBotao() {
  if (!botao) return;
  if (suportado() && Notification.permission === "denied") {
    botao.hidden = true;
    return;
  }
  botao.hidden = !podeVerEstoque();
  const label = botao.querySelector(".notification-label");
  if (!suportado()) {
    botao.disabled = true;
    botao.title = "Este navegador não oferece notificações para este app.";
    botao.setAttribute("aria-label", botao.title);
    if (label) label.textContent = "Avisos indisponíveis";
    return;
  }

  botao.disabled = false;
  const permissao = Notification.permission;
  const ativo = Boolean(usuarioAtual?.uid && lerPreferencias(usuarioAtual.uid).ativo && permissao === "granted");
  const texto = permissao === "denied" ? "Avisos bloqueados" : ativo ? "Avisos ativos" : "Ativar avisos";
  botao.title = permissao === "denied" ? "Permita notificações nas configurações do navegador." : ativo ? "Desativar lembretes de validade" : "Ativar lembretes de validade enquanto o app estiver aberto";
  botao.setAttribute("aria-label", texto);
  botao.setAttribute("aria-pressed", String(ativo));
  if (label) label.textContent = texto;
}

function pararVerificacao() {
  if (temporizador) window.clearInterval(temporizador);
  temporizador = null;
}

function iniciarVerificacao() {
  pararVerificacao();
  void verificarValidades();
  temporizador = window.setInterval(verificarValidades, INTERVALO_VERIFICACAO);
}

export function inicializarNotificacoesValidade(usuario, perfil) {
  pararVerificacao();
  usuarioAtual = usuario;
  perfilAtual = perfil;
  if (botao) botao.hidden = !podeVerEstoque();
  atualizarBotao();

  if (usuarioAtual?.uid && podeVerEstoque() && suportado() && Notification.permission === "granted" && lerPreferencias(usuarioAtual.uid).ativo) {
    iniciarVerificacao();
  }
}

export function encerrarNotificacoesValidade() {
  pararVerificacao();
  usuarioAtual = null;
  perfilAtual = null;
  if (botao) botao.hidden = true;
}

async function verificarValidades() {
  const uid = usuarioAtual?.uid;
  if (!uid || !podeVerEstoque() || !suportado() || Notification.permission !== "granted" || verificacaoEmAndamento) return;
  const preferencias = lerPreferencias(uid);
  if (!preferencias.ativo) return;

  verificacaoEmAndamento = true;
  try {
    const registro = await navigator.serviceWorker.ready;
    const [lotes, alimentos] = await Promise.all([listarLotes(), listarAlimentos()]);
    if (usuarioAtual?.uid !== uid) return;

    const mapaAlimentos = new Map(alimentos.map((alimento) => [alimento.id, alimento]));
    for (const dias of DIAS_LEMBRETE) {
      const avisos = lotes.flatMap((lote) => {
        if (Number(lote.quantidade || 0) <= 0 || diasAte(lote.validade) !== dias) return [];
        const chave = `${lote.id}|${lote.validade}|${dias}`;
        if (preferencias.enviados[chave]) return [];
        return [{ lote, chave }];
      }).sort((a, b) => compararAlfabeticamente(mapaAlimentos.get(a.lote.alimentoId)?.nome, mapaAlimentos.get(b.lote.alimentoId)?.nome) || compararAlfabeticamente(a.lote.lote, b.lote.lote));
      if (!avisos.length) continue;
      if (usuarioAtual?.uid !== uid || !lerPreferencias(uid).ativo) return;

      const quantidadeDias = dias === 7 ? "uma semana" : `${dias} dia${dias === 1 ? "" : "s"}`;
      const linhas = avisos.slice(0, 4).map(({ lote }) => {
        const nome = mapaAlimentos.get(lote.alimentoId)?.nome || "Alimento";
        const identificacao = lote.lote ? ` (lote ${lote.lote})` : "";
        return `${nome}${identificacao} — vence em ${formatarData(lote.validade)}`;
      });
      if (avisos.length > linhas.length) linhas.push(`e mais ${avisos.length - linhas.length} lote(s)`);
      const titulo = avisos.length === 1 ? `Validade em ${quantidadeDias}` : `${avisos.length} lotes vencem em ${quantidadeDias}`;
      await registro.showNotification(titulo, {
        body: linhas.join("\n"),
        icon: "/icons/icon-192.png",
        badge: "/icons/icon-192.png",
        tag: `uan-validade-${dias}-${new Date().toISOString().slice(0, 10)}`,
        data: { url: "/" }
      });
      if (usuarioAtual?.uid !== uid) return;
      const preferenciasAtuais = lerPreferencias(uid);
      if (!preferenciasAtuais.ativo) return;
      const enviadoEm = new Date().toISOString();
      for (const aviso of avisos) preferenciasAtuais.enviados[aviso.chave] = enviadoEm;
      salvarPreferencias(uid, preferenciasAtuais);
    }
  } catch (erro) {
    console.warn("Não foi possível conferir os lembretes de validade:", erro);
  } finally {
    verificacaoEmAndamento = false;
    atualizarBotao();
  }
}

async function alternarNotificacoes() {
  if (!usuarioAtual?.uid || !podeVerEstoque()) return;
  if (!suportado()) {
    mostrarToast("Este navegador não permite notificações para o app.", "erro");
    return;
  }

  const preferencias = lerPreferencias(usuarioAtual.uid);
  if (preferencias.ativo && Notification.permission === "granted") {
    preferencias.ativo = false;
    salvarPreferencias(usuarioAtual.uid, preferencias);
    pararVerificacao();
    atualizarBotao();
    mostrarToast("Lembretes de validade desativados.");
    return;
  }

  let permissao = Notification.permission;
  try {
    if (permissao === "default") permissao = await Notification.requestPermission();
  } catch (erro) {
    console.warn("Não foi possível solicitar permissão para notificações:", erro);
    mostrarToast("Não foi possível pedir permissão para os avisos neste navegador.", "erro");
    return;
  }
  if (permissao !== "granted") {
    atualizarBotao();
    mostrarToast(permissao === "denied" ? "Notificações bloqueadas. Permita-as nas configurações do navegador." : "Não foi possível ativar as notificações.", "erro");
    return;
  }

  preferencias.ativo = true;
  salvarPreferencias(usuarioAtual.uid, preferencias);
  atualizarBotao();
  mostrarToast("Avisos ativados para 7, 3 e 1 dia antes. O app precisa estar aberto para conferi-los.");
  iniciarVerificacao();
}

botao?.addEventListener("click", () => { void alternarNotificacoes(); });
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") void verificarValidades();
});
window.addEventListener("focus", () => { void verificarValidades(); });
