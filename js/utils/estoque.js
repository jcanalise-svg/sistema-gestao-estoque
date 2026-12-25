/* Regras puras de cálculo de saldo; separadas para facilitar testes. */
export function calcularNovoSaldo(saldoAtual, tipo, quantidade) {
  const saldo = Number(saldoAtual);
  const valor = Number(quantidade);
  if (!Number.isFinite(saldo) || saldo < 0) throw new Error("O saldo atual do lote é inválido.");
  if (!Number.isFinite(valor)) throw new Error("Informe uma quantidade válida.");
  if (tipo === "entrada") {
    if (valor <= 0) throw new Error("A entrada deve ser maior que zero.");
    return saldo + valor;
  }
  if (tipo === "saida") {
    if (valor <= 0) throw new Error("A saída deve ser maior que zero.");
    if (valor > saldo) throw new Error("Saldo insuficiente. A saída não pode deixar o estoque negativo.");
    return saldo - valor;
  }
  if (tipo === "ajuste") {
    if (valor < 0) throw new Error("O novo saldo não pode ser negativo.");
    return valor;
  }
  throw new Error("Tipo de movimentação inválido.");
}
