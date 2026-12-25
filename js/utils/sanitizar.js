/* Funções para tratar texto antes de inserir conteúdo no HTML. */
export function escaparHtml(valor) {
  return String(valor ?? "").replace(/[&<>"']/g, (caractere) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[caractere]);
}

export function textoLimpo(valor, limite = 500) {
  return String(valor ?? "").replace(/[\u0000-\u001F\u007F]/g, " ").trim().slice(0, limite);
}
