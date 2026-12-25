/* Gerencia as anotações privadas do perfil. */
import { criarAnotacaoPessoal, listarAnotacoesPessoais, removerAnotacaoPessoal } from "../models/perfil.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { abrirModal, fecharModal } from "./modal.js";
import { mostrarToast } from "./toast.js";
import { ordenarAlfabeticamente } from "../utils/ordenacao.js";

export async function abrirAnotacoesPessoais(usuario) {
  abrirModal("Minhas anotações pessoais", `
    <form id="form-anotacao" class="form-stack annotation-form">
      <label for="annotation-text">Anotação</label><textarea id="annotation-text" name="texto" maxlength="1000" rows="3" placeholder="Escreva uma observação…"></textarea>
      <div class="modal-actions"><button type="submit" class="button button-primary">Adicionar</button></div>
    </form>
    <p class="muted">As anotações são privadas. Fotos não estão disponíveis neste plano.</p>
    <section class="annotation-section"><h3>Anotações</h3><div id="annotation-list" class="annotation-list"><p class="muted">Carregando…</p></div></section>`);

  const list = document.getElementById("annotation-list");
  const atualizarLista = async () => {
    if (!list?.isConnected) return;
    list.innerHTML = '<p class="muted">Carregando…</p>';
    try {
      const anotacoes = ordenarAlfabeticamente(await listarAnotacoesPessoais(usuario.uid), (item) => item.texto);
      if (!list.isConnected) return;
      if (!anotacoes.length) {
        list.innerHTML = '<div class="empty-state compact">Ainda não há anotações.</div>';
        return;
      }
      list.innerHTML = "";
      for (const item of anotacoes) {
        if (!list.isConnected) return;
        const criado = item.createdAt?.toDate?.().toLocaleString("pt-BR") || "Agora";
        const podeExcluir = item.createdBy === usuario.uid;
        const card = document.createElement("article");
        card.className = "annotation-card";
        card.innerHTML = `${item.texto ? `<p>${escaparHtml(item.texto).replace(/\n/g, "<br>")}</p>` : ""}
          ${item.fotoPath ? '<p class="muted">Foto antiga indisponível no plano atual.</p>' : ""}
          <div class="annotation-meta"><span>${escaparHtml(item.createdByNome || "Usuário")} · ${escaparHtml(criado)}</span>${podeExcluir ? `<button class="text-button" type="button" data-remove-note="${escaparHtml(item.id)}">Excluir</button>` : ""}</div>`;
        list.append(card);
        card.querySelector("[data-remove-note]")?.addEventListener("click", async () => {
          if (!window.confirm("Excluir esta anotação?")) return;
          try {
            await removerAnotacaoPessoal(item.id);
            mostrarToast("Anotação removida.");
            await atualizarLista();
          } catch (erro) { mostrarToast(erro.message || "Não foi possível excluir o registro.", "erro"); }
        });
      }
    } catch (erro) {
      if (list.isConnected) list.innerHTML = `<p class="error-text">${escaparHtml(erro.message || "Não foi possível carregar os registros.")}</p>`;
    }
  };

  const form = document.getElementById("form-anotacao");
  form?.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const botao = form.querySelector('[type="submit"]');
    botao.disabled = true;
    try {
      await criarAnotacaoPessoal({ texto: form.elements.texto.value }, usuario);
      form.reset();
      mostrarToast("Anotação adicionada.");
      await atualizarLista();
    } catch (erro) { mostrarToast(erro.message || "Não foi possível salvar o registro.", "erro"); }
    finally { if (botao.isConnected) botao.disabled = false; }
  });

  await atualizarLista();
}
