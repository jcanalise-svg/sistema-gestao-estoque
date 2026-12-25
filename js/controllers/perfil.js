/* Avatar e anotações pessoais do usuário. */
import { atualizarPerfilPessoal } from "../models/perfil.js";
import { abrirAnotacoesPessoais } from "../views/anotacoes.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { aplicarAvatarLocal, AVATARES, obterAvatarLocal, salvarAvatarLocal } from "../utils/avatars.js";
import { ordenarAlfabeticamente } from "../utils/ordenacao.js";

export async function abrirPerfil(usuario, perfil) {
  const avatarAtual = obterAvatarLocal(usuario.uid);
  abrirModal("Meu perfil", `
    <form id="form-perfil-pessoal" class="form-stack profile-form">
      <div class="profile-avatar-wrap"><div class="profile-avatar-frame" id="profile-avatar-frame" data-avatar-display aria-label="Avatar: ${escaparHtml(avatarAtual.nome)}">${avatarAtual.emoji}</div></div>
      <fieldset class="avatar-picker">
        <legend>Escolha um avatar</legend>
        <div class="avatar-options">${ordenarAlfabeticamente(AVATARES, (avatar) => avatar.nome).map((avatar) => `<label class="avatar-option">
          <input type="radio" name="avatarId" value="${escaparHtml(avatar.id)}" ${avatar.id === avatarAtual.id ? "checked" : ""}>
          <span class="avatar-option-content"><span class="avatar-option-emoji" aria-hidden="true">${avatar.emoji}</span><span class="avatar-option-name">${escaparHtml(avatar.nome)}</span></span>
        </label>`).join("")}</div>
      </fieldset>
      <p class="muted">A escolha fica salva neste navegador e não é enviada ao banco.</p>
      <label for="profile-notes">Minhas anotações pessoais</label>
      <textarea id="profile-notes" name="anotacoesPessoais" rows="4" maxlength="1000" placeholder="Anotações visíveis somente para você">${escaparHtml(perfil.anotacoesPessoais || "")}</textarea>
      <div class="modal-actions"><button type="button" class="button button-secondary" id="cancel-profile">Cancelar</button><button type="submit" class="button button-primary">Salvar perfil</button></div>
    </form>
    <div class="profile-notes-action"><button type="button" class="button button-secondary" id="open-profile-notes">Minhas anotações pessoais</button><small class="muted">Suas anotações são privadas.</small></div>`);

  const form = document.getElementById("form-perfil-pessoal");
  form.querySelectorAll('input[name="avatarId"]').forEach((opcao) => {
    opcao.addEventListener("change", () => {
      if (!opcao.checked) return;
      try {
        salvarAvatarLocal(usuario.uid, opcao.value);
        aplicarAvatarLocal(usuario.uid);
      } catch (erro) {
        form.querySelector(`input[name="avatarId"][value="${obterAvatarLocal(usuario.uid).id}"]`).checked = true;
        mostrarToast(erro.message, "erro");
      }
    });
  });
  form.querySelector("#cancel-profile").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    const botao = form.querySelector('[type="submit"]');
    botao.disabled = true;
    try {
      const atualizados = await atualizarPerfilPessoal(usuario.uid, {
        anotacoesPessoais: form.elements.anotacoesPessoais.value
      });
      Object.assign(perfil, atualizados);
      fecharModal();
      mostrarToast("Perfil atualizado.");
    } catch (erro) { mostrarToast(erro.message || "Não foi possível salvar o perfil.", "erro"); }
    finally { if (botao.isConnected) botao.disabled = false; }
  });

  document.getElementById("open-profile-notes").addEventListener("click", () => {
    fecharModal();
    void abrirAnotacoesPessoais(usuario);
  });
}
