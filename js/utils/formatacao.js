/* Formatação localizada de quantidades e valores. */
export function formatarQuantidade(valor, casas = 3) {
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return "0";
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: casas }).format(numero);
}

export function formatarDataHora(valor) {
  if (!valor) return "—";
  const data = typeof valor.toDate === "function" ? valor.toDate() : new Date(valor);
  return Number.isNaN(data.getTime()) ? "—" : new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" }).format(data);
}

export function nomeIniciais(nome) {
  return String(nome ?? "U").trim().split(/\s+/).slice(0, 2).map((parte) => parte[0] ?? "").join("").toUpperCase() || "U";
}
