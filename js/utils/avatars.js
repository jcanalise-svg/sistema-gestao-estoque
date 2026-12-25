/* Avatares predefinidos, guardados somente no navegador do usuário. */
export const AVATARES = Object.freeze([
  Object.freeze({ id: "administrador", nome: "Administrador", emoji: "🧑‍💻" }),
  Object.freeze({ id: "nutricionista", nome: "Nutricionista", emoji: "🧑‍⚕️" }),
  Object.freeze({ id: "estoquista", nome: "Estoquista", emoji: "📦" }),
  Object.freeze({ id: "cozinheiro", nome: "Cozinheiro", emoji: "👨‍🍳" }),
  Object.freeze({ id: "gestor", nome: "Gestor", emoji: "🧑‍💼" }),
  Object.freeze({ id: "fornecedor", nome: "Fornecedor", emoji: "🚚" })
]);

const PREFIXO_CHAVE = "gestao-estoque-uan:avatar:";

export function obterAvatarLocal(uid) {
  let id = "";
  try {
    id = localStorage.getItem(`${PREFIXO_CHAVE}${uid}`) || "";
  } catch (erro) {
    console.warn("Não foi possível ler o avatar salvo neste navegador:", erro);
  }
  return AVATARES.find((avatar) => avatar.id === id) || AVATARES[0];
}

export function salvarAvatarLocal(uid, id) {
  const avatar = AVATARES.find((opcao) => opcao.id === id);
  if (!avatar) throw new Error("Selecione um dos avatares disponíveis.");
  try {
    localStorage.setItem(`${PREFIXO_CHAVE}${uid}`, avatar.id);
  } catch {
    throw new Error("O navegador não permitiu salvar a escolha do avatar.");
  }
  return avatar;
}

export function aplicarAvatarLocal(uid) {
  const avatar = obterAvatarLocal(uid);
  document.querySelectorAll("[data-avatar-display]").forEach((elemento) => {
    elemento.textContent = avatar.emoji;
    elemento.setAttribute("aria-label", `Avatar: ${avatar.nome}`);
    elemento.title = avatar.nome;
  });
  return avatar;
}
