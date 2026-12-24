/* Gera tabelas responsivas a partir de conteúdo já escapado pela tela chamadora. */
export function renderizarTabela(cabecalhos, linhas, mensagemVazia = "Nenhum registro encontrado.") {
  if (!linhas.length) return `<div class="empty-state"><span aria-hidden="true">▤</span><p>${mensagemVazia}</p></div>`;
  return `<div class="table-wrap"><table class="data-table"><thead><tr>${cabecalhos.map((item) => `<th scope="col">${item}</th>`).join("")}</tr></thead><tbody>${linhas.join("")}</tbody></table></div>`;
}
