/* Controle central do diálogo usado pelos formulários das telas. */
const dialog = document.getElementById("global-modal");
const titulo = document.getElementById("modal-title");
const conteudo = document.getElementById("modal-content");
const fechar = document.getElementById("modal-close");

fechar?.addEventListener("click", fecharModal);
dialog?.addEventListener("click", (evento) => {
  if (evento.target === dialog) fecharModal();
});

export function abrirModal(nome, html) {
  titulo.textContent = nome;
  conteudo.innerHTML = html;
  dialog.classList.toggle("modal-large", Boolean(conteudo.querySelector("#form-ftp")));
  if (!dialog.open) dialog.showModal();
  conteudo.querySelector("input, select, textarea, button")?.focus();
}

export function fecharModal() {
  if (dialog?.open) dialog.close();
  dialog?.classList.remove("modal-large");
  conteudo.innerHTML = "";
}
