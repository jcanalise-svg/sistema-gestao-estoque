/* Eventos da tela de autenticação, cadastro e acesso com Google. */
import { entrarComEmail, entrarComGoogle, cadastrarConta, enviarEmailRedefinicao, alterarSenha } from "../models/auth.js";
import { mostrarToast } from "../views/toast.js";
import { dadosDoFormulario, formularioValido, definirCarregando } from "../views/formularios.js";
import { abrirModal, fecharModal } from "../views/modal.js";

export function inicializarLogin({ aoAutenticar, antesDeAutenticar, aoFinalizarTentativa }) {
  const loginForm = document.getElementById("login-form");
  const registerForm = document.getElementById("register-form");
  const googleButton = document.getElementById("google-login");
  const registerButton = document.getElementById("show-register");
  const backButton = document.getElementById("back-to-login");
  const resetButton = document.getElementById("reset-password");

  resetButton.addEventListener("click",async()=>{
    const email=loginForm.elements.email.value.trim();
    if(!email){loginForm.elements.email.focus();mostrarToast("Digite seu e-mail para receber o link de redefinição.","erro");return;}
    if(!loginForm.elements.email.checkValidity()){loginForm.elements.email.reportValidity();return;}
    try{await enviarEmailRedefinicao(email);mostrarToast("Se houver uma conta com esse e-mail, enviaremos instruções para redefinir a senha.");}
    catch(erro){mostrarToast(erro.message,"erro");}
  });

  loginForm.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formularioValido(loginForm)) return;
    const botao = loginForm.querySelector('[type="submit"]');
    definirCarregando(botao, true);
    try {
      antesDeAutenticar?.();
      const dados = dadosDoFormulario(loginForm);
      const usuario = await entrarComEmail(dados.email, dados.password);
      await aoAutenticar(usuario);
    } catch (erro) {
      mostrarToast(erro.message, "erro");
    } finally {
      aoFinalizarTentativa?.();
      definirCarregando(botao, false);
    }
  });

  googleButton.addEventListener("click", async () => {
    googleButton.disabled = true;
    try {
      antesDeAutenticar?.();
      const usuario = await entrarComGoogle();
      await aoAutenticar(usuario);
    } catch (erro) {
      mostrarToast(erro.message, "erro");
    } finally {
      aoFinalizarTentativa?.();
      googleButton.disabled = false;
    }
  });

  registerButton.addEventListener("click", () => {
    loginForm.classList.add("hidden");
    resetButton.classList.add("hidden");
    googleButton.classList.add("hidden");
    registerButton.classList.add("hidden");
    registerForm.classList.remove("hidden");
  });
  backButton.addEventListener("click", () => {
    registerForm.classList.add("hidden");
    loginForm.classList.remove("hidden");
    resetButton.classList.remove("hidden");
    googleButton.classList.remove("hidden");
    registerButton.classList.remove("hidden");
  });

  registerForm.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formularioValido(registerForm)) return;
    const botao = registerForm.querySelector('[type="submit"]');
    definirCarregando(botao, true);
    try {
      antesDeAutenticar?.();
      const usuario = await cadastrarConta(dadosDoFormulario(registerForm));
      await aoAutenticar(usuario);
    } catch (erro) {
      mostrarToast(erro.message, "erro");
    } finally {
      aoFinalizarTentativa?.();
      definirCarregando(botao, false);
    }
  });
}

export function abrirTrocaSenha(usuario){
  const temSenha=usuario.providerData?.some((item)=>item.providerId==="password");
  abrirModal("Alterar senha",`<form id="form-troca-senha" class="form-stack">${temSenha?'<label for="senha-atual">Senha atual *</label><input id="senha-atual" name="senhaAtual" type="password" autocomplete="current-password" required minlength="6">':'<p class="info-note">Vamos confirmar sua conta Google em uma janela segura e adicionar uma senha a este acesso.</p>'}<label for="senha-nova">Nova senha *</label><input id="senha-nova" name="senhaNova" type="password" autocomplete="new-password" required minlength="6"><label for="senha-confirma">Confirme a nova senha *</label><input id="senha-confirma" name="senhaConfirma" type="password" autocomplete="new-password" required minlength="6"><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-troca-senha">Cancelar</button><button type="submit" class="button button-primary">Salvar senha</button></div></form>`);
  const form=document.getElementById("form-troca-senha");form.querySelector("#cancelar-troca-senha").onclick=fecharModal;
  form.onsubmit=async(evento)=>{evento.preventDefault();if(!formularioValido(form))return;const dados=dadosDoFormulario(form);if(dados.senhaNova!==dados.senhaConfirma){mostrarToast("As senhas novas não são iguais.","erro");return;}const botao=form.querySelector('[type="submit"]');definirCarregando(botao,true);try{await alterarSenha(usuario,dados.senhaAtual,dados.senhaNova);fecharModal();mostrarToast("Senha alterada com sucesso.");}catch(erro){mostrarToast(erro.message,"erro");}finally{definirCarregando(botao,false);}};
}
