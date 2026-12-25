/* Helpers de leitura e submissão segura de formulários. */
import { validarFormulario } from "../utils/validacao.js";

export function dadosDoFormulario(formulario) {
  return Object.fromEntries(new FormData(formulario).entries());
}

export function formularioValido(formulario) {
  return validarFormulario(formulario);
}

export function definirCarregando(botao, carregando, textoOriginal = "Salvar") {
  if (!botao) return;
  if (carregando) {
    botao.dataset.textoOriginal = botao.textContent;
    botao.disabled = true;
    botao.textContent = "Salvando...";
  } else {
    botao.disabled = false;
    botao.textContent = botao.dataset.textoOriginal || textoOriginal;
  }
}
