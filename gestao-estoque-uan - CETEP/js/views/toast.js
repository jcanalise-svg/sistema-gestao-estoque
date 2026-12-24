/* Exibe mensagens temporárias acessíveis. */
let temporizador;
export function mostrarToast(mensagem, tipo = "sucesso") {
  const regiao = document.getElementById("toast-region");
  if (!regiao) return;
  regiao.innerHTML = "";
  const toast = document.createElement("div");
  toast.className = `toast toast-${tipo}`;
  toast.textContent = mensagem;
  regiao.append(toast);
  window.clearTimeout(temporizador);
  temporizador = window.setTimeout(() => toast.remove(), 4200);
}
