import { deleteObject, getDownloadURL, ref, uploadBytes } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js";
import { doc, getDoc, onSnapshot, setDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db, storage, usaEmuladores } from "../firebase.js";

const CAMINHO_LOGO = "branding/logo";
const CHAVE_CACHE_URL = "siguan-logo-compartilhada-url";
const COLECAO_CONFIG_LAYOUT = "configuracoesSistema";
const ID_CONFIG_LAYOUT = "branding-config";
const TIPOS_PERMITIDOS = new Set(["image/png", "image/jpeg", "image/webp", "image/svg+xml"]);
const TAMANHO_MAXIMO = 5 * 1024 * 1024;
const LAYOUT_PADRAO = Object.freeze({ fontSize: 15, primary: "#1e6c4b", background: "#f5f8f6" });
let pararObservacaoLayout = null;
let uidObservado = null;

export function observarLayoutSistema(usuarioUid) {
  if (!usaEmuladores || !usuarioUid) return () => {};
  if (pararObservacaoLayout && uidObservado === usuarioUid) return pararObservacaoLayout;
  pararObservacaoLayout?.();
  uidObservado = usuarioUid;
  pararObservacaoLayout = onSnapshot(doc(db, COLECAO_CONFIG_LAYOUT, ID_CONFIG_LAYOUT), (snapshot) => {
    aplicarLayoutSistema(snapshot.exists() ? snapshot.data() : LAYOUT_PADRAO);
  }, (erro) => console.warn("Não foi possível sincronizar o layout compartilhado:", erro));
  return pararObservacaoLayout;
}

export async function observarLogoSistema() {
  if (!usaEmuladores) return () => {};
  try {
    aplicarLogoCompartilhada(await obterUrlLogoSistema());
  } catch (erro) {
    console.warn("Não foi possível sincronizar a logo compartilhada:", erro);
  }
  if (typeof window === "undefined" || !window.setInterval) return () => {};
  const intervalo = window.setInterval(async () => {
    try { aplicarLogoCompartilhada(await obterUrlLogoSistema()); }
    catch (erro) { console.warn("Não foi possível sincronizar a logo compartilhada:", erro); }
  }, 5000);
  return () => window.clearInterval(intervalo);
}

function aplicarLogoCompartilhada(url) {
  document.querySelectorAll("[data-system-logo]").forEach((imagem) => {
    imagem.onerror = () => { imagem.src = "/images/cetep-logo.jpeg"; };
    imagem.src = url || "/images/cetep-logo.jpeg";
  });
}

export async function obterLayoutSistema() {
  if (!usaEmuladores) return { ...LAYOUT_PADRAO };
  try {
    const snapshot = await getDoc(doc(db, COLECAO_CONFIG_LAYOUT, ID_CONFIG_LAYOUT));
    const layout = normalizarLayout(snapshot.exists() ? snapshot.data() : LAYOUT_PADRAO);
    aplicarLayoutSistema(layout);
    return layout;
  } catch (erro) {
    console.warn("Não foi possível carregar as preferências visuais compartilhadas:", erro);
    return { ...LAYOUT_PADRAO };
  }
}

export async function restaurarLayoutPadraoSistema(perfil) {
  if (!usaEmuladores) throw new Error("A alteração do layout está desativada fora do ambiente local de teste.");
  if (perfil?.role !== "chefe" || perfil?.status !== "aprovado") throw new Error("Somente um Gestor aprovado pode alterar o layout do sistema.");
  await setDoc(doc(db, COLECAO_CONFIG_LAYOUT, ID_CONFIG_LAYOUT), { ...LAYOUT_PADRAO, atualizadoEm: new Date().toISOString() });
  await removerLogoSistema();
  aplicarLayoutSistema(LAYOUT_PADRAO);
  return { ...LAYOUT_PADRAO };
}

export async function salvarLayoutSistema(perfil, valores) {
  if (!usaEmuladores) throw new Error("A alteração do layout está desativada fora do ambiente local de teste.");
  if (perfil?.role !== "chefe" || perfil?.status !== "aprovado") throw new Error("Somente um Gestor aprovado pode alterar o layout do sistema.");
  const layout = normalizarLayout(valores);
  await setDoc(doc(db, COLECAO_CONFIG_LAYOUT, ID_CONFIG_LAYOUT), { ...layout, atualizadoEm: new Date().toISOString() });
  aplicarLayoutSistema(layout);
  return layout;
}

function normalizarLayout(valores = {}) {
  const fontSize = Number(valores.fontSize);
  const primary = String(valores.primary || "").toLowerCase();
  const background = String(valores.background || "").toLowerCase();
  return {
    fontSize: Number.isInteger(fontSize) && fontSize >= 14 && fontSize <= 20 ? fontSize : LAYOUT_PADRAO.fontSize,
    primary: /^#[0-9a-f]{6}$/.test(primary) ? primary : LAYOUT_PADRAO.primary,
    background: /^#[0-9a-f]{6}$/.test(background) ? background : LAYOUT_PADRAO.background
  };
}

export function aplicarLayoutSistema(valores) {
  const layout = normalizarLayout(valores);
  const raiz = document.documentElement;
  raiz.style.setProperty("--system-primary", layout.primary);
  raiz.style.setProperty("--system-bg", layout.background);
  raiz.style.setProperty("--system-font-size", `${layout.fontSize}px`);
}

export async function obterUrlLogoSistema() {
  if (!usaEmuladores) return null;
  try {
    const url = await getDownloadURL(ref(storage, CAMINHO_LOGO));
    try { localStorage.setItem(CHAVE_CACHE_URL, url); } catch { /* Cache local é opcional. */ }
    return url;
  } catch (erro) {
    if (["storage/object-not-found", "storage/bucket-not-found"].includes(erro?.code)) return null;
    try {
      const cache = localStorage.getItem(CHAVE_CACHE_URL);
      if (cache) return cache;
    } catch { /* Cache local é opcional. */ }
    throw erro;
  }
}

export function aplicarLogoPadraoSistema() {
  aplicarLogoCompartilhada(null);
}

export async function carregarLogoSistema() {
  aplicarLayoutSistema(await obterLayoutSistema());
  observarLayoutSistema("sessao-inicial");
  void observarLogoSistema();
  const imagens = [...document.querySelectorAll("[data-system-logo]")];
  if (!imagens.length) return;
  try {
    const url = await obterUrlLogoSistema();
    if (!url) return;
    imagens.forEach((imagem) => {
      imagem.src = url;
      imagem.onerror = () => { imagem.src = "/images/cetep-logo.jpeg"; };
    });
  } catch (erro) {
    console.warn("Não foi possível carregar a logomarca compartilhada:", erro);
  }
}

export async function enviarLogoSistema(arquivo) {
  if (!usaEmuladores) throw new Error("A alteração da logomarca está desativada fora do ambiente local de teste.");
  if (!arquivo) throw new Error("Selecione um arquivo de imagem.");
  if (!TIPOS_PERMITIDOS.has(arquivo.type)) throw new Error("Use uma imagem PNG, JPEG, WebP ou SVG.");
  if (arquivo.size <= 0 || arquivo.size > TAMANHO_MAXIMO) throw new Error("A imagem deve ter até 5 MB.");
  await uploadBytes(ref(storage, CAMINHO_LOGO), arquivo, { contentType: arquivo.type, cacheControl: "no-cache" });
  return obterUrlLogoSistema();
}

export async function removerLogoSistema() {
  if (!usaEmuladores) throw new Error("A alteração da logomarca está desativada fora do ambiente local de teste.");
  try {
    await deleteObject(ref(storage, CAMINHO_LOGO));
  } catch (erro) {
    if (erro?.code !== "storage/object-not-found") throw erro;
  }
  try { localStorage.removeItem(CHAVE_CACHE_URL); } catch { /* Cache local é opcional. */ }
}
