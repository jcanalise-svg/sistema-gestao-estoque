/* Validações reutilizáveis de formulários e regras de estoque. */
export function validarEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email ?? "").trim());
}

export function numeroPositivo(valor, permitirZero = false) {
  const numero = Number(valor);
  return Number.isFinite(numero) && (permitirZero ? numero >= 0 : numero > 0);
}

export function dataValida(valor) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(valor ?? ""))) return false;
  const data = new Date(`${valor}T00:00:00`);
  const [ano, mes, dia] = valor.split("-").map(Number);
  return !Number.isNaN(data.getTime()) && data.getFullYear() === ano && data.getMonth() === mes - 1 && data.getDate() === dia;
}

export function validarFormulario(formulario) {
  if (!formulario.reportValidity()) return false;
  for (const campo of formulario.querySelectorAll("[data-numeric-positive]")) {
    const permitirZero = campo.dataset.numericPositive === "zero";
    const numero = Number(campo.value);
    if (!Number.isFinite(numero) || (permitirZero ? numero < 0 : numero <= 0)) {
      campo.setCustomValidity(permitirZero ? "Informe um número igual ou maior que zero." : "Informe um número maior que zero.");
      campo.reportValidity();
      campo.setCustomValidity("");
      return false;
    }
  }
  return true;
}
