const comparador = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

export function compararAlfabeticamente(a, b) {
  return comparador.compare(String(a ?? ""), String(b ?? ""));
}

export function ordenarAlfabeticamente(itens, obterTexto = (item) => item) {
  return [...itens].sort((a, b) => compararAlfabeticamente(obterTexto(a), obterTexto(b)));
}
