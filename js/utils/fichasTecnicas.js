const FATORES_UNIDADE = Object.freeze({
  g: { grupo: "massa", fator: 1 }, kg: { grupo: "massa", fator: 1000 }, mg: { grupo: "massa", fator: 0.001 },
  ml: { grupo: "volume", fator: 1 }, l: { grupo: "volume", fator: 1000 },
  un: { grupo: "unidade", fator: 1 }, unidade: { grupo: "unidade", fator: 1 }
});

export function fatorCorrecao(pesoBruto, pesoLiquido) {
  const pb = numeroPositivo(pesoBruto, "Peso bruto");
  const pl = numeroPositivo(pesoLiquido, "Peso líquido");
  if (pl > pb) throw new Error("O peso líquido não pode ser maior que o peso bruto.");
  return pb / pl;
}

export function converterUnidade(quantidade, unidadeOrigem, unidadeDestino, unidadesCatalogo = []) {
  const valor = numeroNaoNegativo(quantidade, "Quantidade");
  const origemTexto = normalizarUnidade(unidadeOrigem);
  const destinoTexto = normalizarUnidade(unidadeDestino);
  if (origemTexto === destinoTexto) return valor;
  const origem = fatorUnidade(unidadeOrigem, unidadesCatalogo);
  const destino = fatorUnidade(unidadeDestino, unidadesCatalogo);
  if (!origem || !destino || origem.grupo !== destino.grupo) {
    throw new Error(`Não é possível converter ${unidadeOrigem || "unidade"} para ${unidadeDestino || "unidade"}.`);
  }
  return valor * origem.fator / destino.fator;
}

export function calcularIngrediente(ingrediente, unidadesCatalogo = []) {
  const bruto = numeroNaoNegativo(ingrediente.pesoBruto, "Peso bruto");
  const liquido = numeroNaoNegativo(ingrediente.pesoLiquido, "Peso líquido");
  const preco = numeroNaoNegativo(ingrediente.precoUnitario, "Preço unitário");
  const unidade = String(ingrediente.unidade || "").trim();
  const unidadePreco = String(ingrediente.unidadePreco || unidade).trim();
  const fator = bruto > 0 && liquido > 0 ? fatorCorrecao(bruto, liquido) : null;
  const quantidadeCusto = bruto > 0 ? converterUnidade(bruto, unidade, unidadePreco, unidadesCatalogo) : 0;
  return { fatorCorrecao: fator, custoTotal: quantidadeCusto * preco, quantidadeCusto };
}

export function calcularFicha(ficha, unidadesCatalogo = []) {
  const ingredientes = (ficha.ingredientes || []).map((item) => {
    const calculado = calcularIngrediente(item, unidadesCatalogo);
    const fatorInformado = Number(item.fcUtilizado?.valor || item.fcManual || 0);
    return { ...item, ...calculado, fatorCorrecao: fatorInformado > 0 ? fatorInformado : calculado.fatorCorrecao };
  });
  const grupos = new Set(ingredientes.map((item) => grupoUnidade(item.unidade, unidadesCatalogo)));
  const unidadeBase = ingredientes[0]?.unidade || "g";
  const medidasCompativeis = grupos.size <= 1 && !grupos.has("");
  const pesoBrutoTotal = medidasCompativeis
    ? ingredientes.reduce((total, item) => total + converterUnidade(numeroNaoNegativo(item.pesoBruto, "Peso bruto"), item.unidade, unidadeBase, unidadesCatalogo), 0)
    : null;
  const pesoLiquidoTotal = medidasCompativeis
    ? ingredientes.reduce((total, item) => total + converterUnidade(numeroNaoNegativo(item.pesoLiquido, "Peso líquido"), item.unidade, unidadeBase, unidadesCatalogo), 0)
    : null;
  const custoTotal = ingredientes.reduce((total, item) => total + item.custoTotal, 0);
  const rendimentoFinal = numeroNaoNegativo(ficha.rendimentoFinal, "Rendimento final");
  const pesoPorcao = numeroNaoNegativo(ficha.pesoPorcao, "Peso da porção");
  const rendimentoNaUnidadePorcao = ficha.rendimentoUnidade && ficha.pesoUnidade
    ? tentarConverter(rendimentoFinal, ficha.rendimentoUnidade, ficha.pesoUnidade, unidadesCatalogo)
    : rendimentoFinal;
  const numeroPorcoes = pesoPorcao > 0 && rendimentoNaUnidadePorcao !== null
    ? rendimentoNaUnidadePorcao / pesoPorcao
    : 0;
  const grupoRendimento = fatorUnidade(ficha.rendimentoUnidade, unidadesCatalogo)?.grupo;
  const rendimentoBase = grupoRendimento === "massa"
    ? tentarConverter(rendimentoFinal, ficha.rendimentoUnidade, "kg", unidadesCatalogo)
    : grupoRendimento === "volume"
      ? tentarConverter(rendimentoFinal, ficha.rendimentoUnidade, "l", unidadesCatalogo)
      : null;
  const rendimentoParaIndice = ficha.rendimentoUnidade && unidadeBase
    ? tentarConverter(rendimentoFinal, ficha.rendimentoUnidade, unidadeBase, unidadesCatalogo)
    : null;
  return {
    ingredientes, pesoBrutoTotal, pesoLiquidoTotal,
    fatorCorrecaoMedio: pesoLiquidoTotal > 0
      ? ingredientes.reduce((total, item) => total + Number(item.pesoLiquido || 0) * Number(item.fatorCorrecao || 0), 0) / pesoLiquidoTotal
      : null,
    custoTotal, numeroPorcoes,
    custoPorPorcao: numeroPorcoes > 0 ? custoTotal / numeroPorcoes : 0,
    custoPorKgLitro: rendimentoBase > 0 ? custoTotal / rendimentoBase : null,
    indiceCoccao: pesoLiquidoTotal > 0 && rendimentoParaIndice > 0
      ? rendimentoParaIndice / pesoLiquidoTotal
      : null
  };
}

export function calcularPlanejamento(ficha, porcoesDesejadas, lotes, alimentos, unidadesCatalogo = []) {
  const alvo = numeroPositivo(porcoesDesejadas, "Quantidade de porções");
  const porcoesBase = numeroPositivo(ficha.porcoesPlanejadas, "Porções planejadas da ficha");
  const escala = alvo / porcoesBase;
  const mapaAlimentos = new Map(alimentos.map((item) => [item.id, item]));
  const saldos = new Map();
  for (const lote of lotes) saldos.set(lote.alimentoId, (saldos.get(lote.alimentoId) || 0) + Number(lote.quantidade || 0));
  const calculados = (ficha.ingredientes || []).map((item) => {
    const alimento = mapaAlimentos.get(item.alimentoId);
    const unidadeEstoque = alimento?.unidade || item.unidade;
    const necessario = converterUnidade(numeroNaoNegativo(item.pesoBruto, "Peso bruto") * escala, item.unidade, unidadeEstoque, unidadesCatalogo);
    return { ...item, alimentoNome: alimento?.nome || item.alimentoNome || "Alimento não encontrado", unidadeEstoque, necessario };
  });
  const restante = new Map(saldos);
  const ingredientes = calculados.map((item) => {
    const disponivel = Math.min(item.necessario, restante.get(item.alimentoId) || 0);
    restante.set(item.alimentoId, Math.max(0, (restante.get(item.alimentoId) || 0) - disponivel));
    const adquirir = Math.max(0, item.necessario - disponivel);
    return { ...item, disponivel, adquirir, suficiente: adquirir <= 1e-9 };
  });
  return { fichaId: ficha.id, fichaNome: ficha.nome, porcoesDesejadas: alvo, escala, ingredientes, pronto: ingredientes.every((item) => item.suficiente) };
}

function numeroPositivo(valor, campo) {
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero <= 0) throw new Error(`${campo} deve ser maior que zero.`);
  return numero;
}
function numeroNaoNegativo(valor, campo) {
  if (valor === "" || valor === null || valor === undefined) return 0;
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero < 0) throw new Error(`${campo} deve ser zero ou maior.`);
  return numero;
}
function tentarConverter(valor, origem, destino, unidadesCatalogo = []) {
  try { return converterUnidade(valor, origem, destino, unidadesCatalogo); } catch { return null; }
}
function grupoUnidade(unidade, unidadesCatalogo = []) {
  const item = fatorUnidade(unidade, unidadesCatalogo);
  return item?.grupo || (String(unidade || "").trim() ? `unidade:${normalizarUnidade(unidade)}` : "");
}

function fatorUnidade(unidade, unidadesCatalogo = [], visitadas = new Set()) {
  const chave = normalizarUnidade(unidade);
  const conhecida = FATORES_UNIDADE[chave];
  if (conhecida) return conhecida;
  if (!chave || visitadas.has(chave)) return null;
  const cadastrada = unidadesCatalogo.find((item) => normalizarUnidade(item.nome) === chave);
  const fator = Number(cadastrada?.fatorConversao);
  if (!Number.isFinite(fator) || fator <= 0 || !cadastrada?.unidadeBase) return null;
  const caminho = new Set(visitadas);
  caminho.add(chave);
  const base = fatorUnidade(cadastrada.unidadeBase, unidadesCatalogo, caminho);
  return base ? { grupo: base.grupo, fator: fator * base.fator } : null;
}

function normalizarUnidade(unidade) {
  return String(unidade || "").trim().toLocaleLowerCase("pt-BR");
}
