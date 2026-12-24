export function gerarConteudoCsv(linhas) {
  return "\uFEFF" + linhas.map((linha) => linha.map(formatarCelulaCsv).join(";")).join("\r\n");
}

function formatarCelulaCsv(valor) {
  const texto = String(valor ?? "");
  const seguro = typeof valor === "string" && /^[\t\r\n ]*[=+\-@]/.test(texto)
    ? `'${texto}`
    : texto;
  return `"${seguro.replace(/"/g, '""')}"`;
}
