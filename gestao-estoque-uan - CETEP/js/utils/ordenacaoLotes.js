import { compararAlfabeticamente } from "./ordenacao.js";

export function ordenarLotes(lotes, criterio, obterNomeAlimento) {
  return [...lotes].sort((a, b) => {
    const nomeA = obterNomeAlimento(a) || "Alimento removido";
    const nomeB = obterNomeAlimento(b) || "Alimento removido";
    const fornecedorA = a.fornecedor || "Fornecedor não informado";
    const fornecedorB = b.fornecedor || "Fornecedor não informado";
    const identificacaoA = a.lote || "Não informado";
    const identificacaoB = b.lote || "Não informado";
    let comparacao = 0;
    const direcao = criterio === "alimento-fornecedor-za" ? -1 : 1;

    switch (criterio) {
      case "alimento-fornecedor-az":
      case "alimento-fornecedor-za":
        comparacao = direcao * compararAlfabeticamente(nomeA, nomeB);
        break;
      case "fornecedor-az":
        comparacao = compararAlfabeticamente(fornecedorA, fornecedorB);
        break;
      case "lote-az":
        comparacao = compararAlfabeticamente(identificacaoA, identificacaoB);
        break;
      case "validade-distante":
        comparacao = compararDatas(a.validade, b.validade, -1);
        break;
      case "fabricacao-antiga":
        comparacao = compararDatas(a.dataFabricacao, b.dataFabricacao, 1);
        break;
      case "fabricacao-recente":
        comparacao = compararDatas(a.dataFabricacao, b.dataFabricacao, -1);
        break;
      case "entrada-recente":
        comparacao = compararDatas(a.dataEntrada, b.dataEntrada, -1);
        break;
      default:
        comparacao = compararAlfabeticamente(nomeA, nomeB);
    }

    return comparacao
      || direcao * compararAlfabeticamente(nomeA, nomeB)
      || direcao * compararAlfabeticamente(fornecedorA, fornecedorB)
      || direcao * compararAlfabeticamente(identificacaoA, identificacaoB);
  });
}

function compararDatas(a, b, direcao) {
  const dataA = String(a || "");
  const dataB = String(b || "");
  if (!dataA && dataB) return 1;
  if (dataA && !dataB) return -1;
  return direcao * compararAlfabeticamente(dataA, dataB);
}
