import { compararAlfabeticamente } from "./ordenacao.js";

const TIPOS_MOVIMENTACAO = Object.freeze({
  ajuste: "Ajuste",
  entrada: "Entrada",
  saida: "Saída"
});

export function ordenarMovimentacoes(movimentacoes, criterio, obterNomeAlimento) {
  return [...movimentacoes].sort((a, b) => {
    const nomeA = obterNomeAlimento(a) || "Alimento removido";
    const nomeB = obterNomeAlimento(b) || "Alimento removido";
    const tipoA = TIPOS_MOVIMENTACAO[a.tipo] || a.tipo || "Não informado";
    const tipoB = TIPOS_MOVIMENTACAO[b.tipo] || b.tipo || "Não informado";
    const responsavelA = a.responsavelNome || "—";
    const responsavelB = b.responsavelNome || "—";
    let comparacao = 0;

    switch (criterio) {
      case "data-recente":
        comparacao = compararDatas(a.createdAt, b.createdAt, -1);
        break;
      case "data-antiga":
        comparacao = compararDatas(a.createdAt, b.createdAt, 1);
        break;
      case "tipo-az":
        comparacao = compararAlfabeticamente(tipoA, tipoB);
        break;
      case "tipo-za":
        comparacao = compararAlfabeticamente(tipoB, tipoA);
        break;
      case "alimento-za":
        comparacao = compararAlfabeticamente(nomeB, nomeA);
        break;
      case "saldo-depois-menor":
        comparacao = compararNumeros(a.quantidadeDepois, b.quantidadeDepois, 1);
        break;
      case "saldo-depois-maior":
        comparacao = compararNumeros(a.quantidadeDepois, b.quantidadeDepois, -1);
        break;
      case "responsavel-az":
        comparacao = compararAlfabeticamente(responsavelA, responsavelB);
        break;
      case "responsavel-za":
        comparacao = compararAlfabeticamente(responsavelB, responsavelA);
        break;
      case "alimento-az":
      default:
        comparacao = compararAlfabeticamente(nomeA, nomeB);
    }

    return comparacao
      || compararAlfabeticamente(nomeA, nomeB)
      || compararAlfabeticamente(tipoA, tipoB)
      || compararAlfabeticamente(responsavelA, responsavelB)
      || compararDatas(a.createdAt, b.createdAt, -1)
      || compararAlfabeticamente(a.id, b.id);
  });
}

function compararDatas(a, b, direcao) {
  const dataA = obterMillis(a);
  const dataB = obterMillis(b);
  if (dataA === null && dataB !== null) return 1;
  if (dataA !== null && dataB === null) return -1;
  if (dataA === null && dataB === null) return 0;
  return direcao * (dataA - dataB);
}

function compararNumeros(a, b, direcao) {
  const numeroA = Number(a);
  const numeroB = Number(b);
  const validoA = a !== null && a !== undefined && Number.isFinite(numeroA);
  const validoB = b !== null && b !== undefined && Number.isFinite(numeroB);
  if (!validoA && validoB) return 1;
  if (validoA && !validoB) return -1;
  if (!validoA && !validoB) return 0;
  return direcao * (numeroA - numeroB);
}

function obterMillis(valor) {
  if (valor?.toMillis) {
    const millis = valor.toMillis();
    return Number.isFinite(millis) ? millis : null;
  }
  if (valor?.toDate) return obterMillis(valor.toDate());
  const millis = valor instanceof Date ? valor.getTime() : Date.parse(valor);
  return Number.isFinite(millis) ? millis : null;
}
