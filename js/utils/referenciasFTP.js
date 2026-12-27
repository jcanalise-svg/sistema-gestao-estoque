const CAMPOS = Object.freeze({
  fc: {
    nome: ["nome do alimento", "alimento", "nome"],
    categoria: ["categoria", "grupo alimentar", "grupo"],
    pesoBruto: ["peso bruto de referencia", "peso bruto", "pb"],
    pesoLiquido: ["peso liquido de referencia", "peso liquido", "pl"],
    valor: ["valor", "fator de correcao", "fator correcao", "fc ou fcy", "fc", "fcy"],
    metodo: ["apresentacao preparacao", "apresentacao", "metodo de pre preparo", "metodo pre preparo", "pre preparo", "metodo"],
    fonte: ["fonte bibliografica", "fonte", "referencia"],
    ano: ["ano da publicacao", "ano publicacao", "ano"],
    observacoes: ["observacoes", "condicoes de utilizacao", "condicoes"]
  },
  ic: {
    nome: ["nome do alimento", "alimento", "nome"],
    categoria: ["categoria", "grupo alimentar", "grupo"],
    metodo: ["apresentacao preparacao", "apresentacao", "metodo de coccao", "metodo cocao", "metodo de preparo", "metodo"],
    pesoAntes: ["peso antes da coccao", "peso antes", "peso cru", "peso inicial"],
    pesoDepois: ["peso apos a coccao", "peso depois da coccao", "peso depois", "peso cozido", "peso final"],
    valor: ["valor", "indice de coccao", "indice cocao", "fc ou fcy", "fcy", "ic"],
    fonte: ["fonte bibliografica", "fonte", "referencia"],
    ano: ["ano da publicacao", "ano publicacao", "ano"],
    observacoes: ["observacoes", "condicoes de utilizacao", "condicoes"]
  }
});

export function calcularFatorCorrecao(pesoBruto, pesoLiquido) {
  const bruto = numeroPositivo(pesoBruto, "Peso bruto");
  const liquido = numeroPositivo(pesoLiquido, "Peso líquido");
  return bruto / liquido;
}

export function calcularPesoLiquido(pesoBruto, fatorCorrecao) {
  return numeroPositivo(pesoBruto, "Peso bruto") / numeroPositivo(fatorCorrecao, "Fator de correção");
}

export function calcularIndiceCoccao(pesoAntes, pesoDepois) {
  return numeroPositivo(pesoDepois, "Peso após cocção") / numeroPositivo(pesoAntes, "Peso antes da cocção");
}

export function calcularPesoAposCoccao(pesoLiquido, indiceCoccao) {
  return numeroPositivo(pesoLiquido, "Peso líquido") * numeroPositivo(indiceCoccao, "Índice de cocção");
}

export function normalizarReferencia(tipo, dados) {
  if (!CAMPOS[tipo]) throw new Error("Tipo de tabela de referência inválido.");
  const nome = texto(dados.nome, 120);
  const categoria = texto(dados.categoria, 80);
  const metodo = texto(dados.metodo, 240);
  const fonte = texto(dados.fonte, 500);
  const anoTexto = texto(dados.ano, 4);
  const ano = anoTexto ? Number(anoTexto) : null;
  const observacoes = texto(dados.observacoes, 1000);
  if (!nome || !categoria) throw new Error("Informe grupo alimentar e alimento.");
  if (ano !== null && (!Number.isInteger(ano) || ano < 1500 || ano > 3000)) throw new Error("Informe um ano válido ou deixe o campo vazio.");
  if (tipo === "fc") {
    const temBruto = String(dados.pesoBruto ?? "").trim() !== "";
    const temLiquido = String(dados.pesoLiquido ?? "").trim() !== "";
    if (temBruto !== temLiquido) throw new Error("Informe os dois pesos de referência ou deixe ambos vazios e informe o FC.");
    const valor = temBruto
      ? calcularFatorCorrecao(dados.pesoBruto, dados.pesoLiquido)
      : numeroPositivo(dados.fatorCorrecao ?? dados.valor, "Fator de correção");
    if (temBruto) validarValorInformado(dados.fatorCorrecao ?? dados.valor, valor, "FC");
    return { nome, categoria, ...(temBruto ? { pesoBruto: Number(dados.pesoBruto), pesoLiquido: Number(dados.pesoLiquido) } : {}), fatorCorrecao: valor, metodo, ...(fonte ? { fonte } : {}), ...(ano !== null ? { ano } : {}), observacoes };
  }
  const temAntes = String(dados.pesoAntes ?? "").trim() !== "";
  const temDepois = String(dados.pesoDepois ?? "").trim() !== "";
  if (temAntes !== temDepois) throw new Error("Informe os dois pesos de cocção ou deixe ambos vazios e informe o IC.");
  const valor = temAntes
    ? calcularIndiceCoccao(dados.pesoAntes, dados.pesoDepois)
    : numeroPositivo(dados.indiceCoccao ?? dados.valor, "Índice de cocção");
  if (temAntes) validarValorInformado(dados.indiceCoccao ?? dados.valor, valor, "IC");
  return { nome, categoria, metodo, ...(temAntes ? { pesoAntes: Number(dados.pesoAntes), pesoDepois: Number(dados.pesoDepois) } : {}), indiceCoccao: valor, ...(fonte ? { fonte } : {}), ...(ano !== null ? { ano } : {}), observacoes };
}

export function chaveReferencia(tipo, dados) {
  return [tipo, dados.nome, dados.categoria, dados.metodo, dados.fonte, dados.ano]
    .map(normalizarTexto).join("|");
}

export async function lerArquivoReferencias(arquivo, tipo) {
  if (!arquivo) throw new Error("Selecione um arquivo de referência.");
  const ext = String(arquivo.name || "").toLocaleLowerCase("pt-BR").split(".").pop();
  let linhas;
  if (ext === "json") {
    const dados = JSON.parse(await arquivo.text());
    linhas = Array.isArray(dados) ? dados : (Array.isArray(dados.registros) ? dados.registros : null);
    if (!linhas) throw new Error("O JSON deve conter uma lista de registros ou a propriedade registros.");
    return linhas.map((item, indice) => ({ linha: indice + 1, dados: converterObjeto(tipo, item), erros: [] }));
  }
  if (ext === "csv") linhas = lerCsv(await arquivo.arrayBuffer());
  else if (["xlsx", "xls"].includes(ext)) {
    const XLSX = await import("../vendor/xlsx.mjs");
    const workbook = XLSX.read(await arquivo.arrayBuffer(), { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) throw new Error("O arquivo Excel não contém uma primeira aba.");
    linhas = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: "" });
  } else throw new Error("Formato inválido. Use Excel (.xlsx/.xls), CSV ou JSON estruturado.");

  const config = CAMPOS[tipo];
  const indiceHeader = linhas.findIndex((linha) => {
    const cabecalhos = mapearCabecalho(linha, config);
    const temValor = cabecalhos.valor !== undefined
      || (tipo === "fc" ? cabecalhos.pesoBruto !== undefined && cabecalhos.pesoLiquido !== undefined : cabecalhos.pesoAntes !== undefined && cabecalhos.pesoDepois !== undefined);
    return cabecalhos.nome !== undefined && cabecalhos.categoria !== undefined && cabecalhos.metodo !== undefined && temValor;
  });
  if (indiceHeader < 0) throw new Error(`Não encontrei grupo alimentar, alimento, apresentação/preparo e fator na tabela ${tipo === "fc" ? "FC" : "FCy"}. Baixe o modelo e mantenha seus títulos.`);
  const colunas = mapearCabecalho(linhas[indiceHeader], config);
  const resultado = [];
  for (let indice = indiceHeader + 1; indice < linhas.length; indice += 1) {
    const row = linhas[indice] || [];
    if (row.every((valor) => String(valor ?? "").trim() === "")) continue;
    const raw = Object.fromEntries(Object.keys(config).map((key) => [key, colunas[key] === undefined ? "" : row[colunas[key]] ?? ""]));
    const dados = converterObjeto(tipo, raw);
    resultado.push({ linha: indice + 1, dados, erros: [] });
  }
  if (!resultado.length) throw new Error("Não encontrei registros após a linha de cabeçalhos.");
  return resultado;
}

export function prepararImportacaoReferencias(tipo, linhas, existentes) {
  const indiceExistentes = new Map();
  for (const item of existentes) {
    try { indiceExistentes.set(chaveReferencia(tipo, item), item); } catch { /* Dados antigos inválidos não entram na chave. */ }
  }
  const vistos = new Set();
  return linhas.map((linha) => {
    let registro;
    const erros = [...linha.erros];
    try { registro = normalizarReferencia(tipo, linha.dados); } catch (erro) { erros.push(erro.message); }
    const chave = registro ? chaveReferencia(tipo, registro) : "";
    const duplicadoArquivo = Boolean(chave && vistos.has(chave));
    const existente = chave ? indiceExistentes.get(chave) : null;
    if (chave) vistos.add(chave);
    return { linha: linha.linha, registro, chave, existente, duplicadoArquivo, erros };
  });
}

export function normalizarTexto(valor) {
  return String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");
}

function converterObjeto(tipo, origem = {}) {
  const campos = CAMPOS[tipo];
  const entrada = {};
  for (const [chave, aliases] of Object.entries(campos)) {
    const achada = Object.keys(origem).find((key) => aliases.some((alias) => cabecalho(key) === cabecalho(alias)));
    entrada[chave] = achada === undefined ? "" : origem[achada];
  }
  if (tipo === "fc") {
    entrada.pesoBruto = numeroCelula(entrada.pesoBruto);
    entrada.pesoLiquido = numeroCelula(entrada.pesoLiquido);
  } else {
    entrada.pesoAntes = numeroCelula(entrada.pesoAntes);
    entrada.pesoDepois = numeroCelula(entrada.pesoDepois);
  }
  entrada.valor = entrada.valor === "" ? "" : numeroCelula(entrada.valor);
  entrada.ano = entrada.ano === "" ? "" : Number(entrada.ano);
  return entrada;
}

function mapearCabecalho(linha, config) {
  const saida = {};
  for (const [campo, aliases] of Object.entries(config)) {
    const indice = linha.findIndex((item) => aliases.some((alias) => cabecalho(item) === cabecalho(alias)));
    if (indice >= 0) saida[campo] = indice;
  }
  return saida;
}

function lerCsv(buffer) {
  const bytes = new Uint8Array(buffer);
  let texto = bytes[0] === 0xff && bytes[1] === 0xfe ? new TextDecoder("utf-16le").decode(bytes) : new TextDecoder("utf-8").decode(bytes);
  if (texto.includes("\uFFFD")) texto = new TextDecoder("windows-1252").decode(bytes);
  texto = texto.replace(/^\uFEFF/, "");
  const tentativas = [";", ",", "\t"].map((sep) => separarCsv(texto, sep));
  return tentativas.sort((a, b) => Math.max(...b.map((row) => row.length)) - Math.max(...a.map((row) => row.length)))[0];
}

function separarCsv(texto, separador) {
  const rows = []; let row = []; let cell = ""; let quoted = false;
  for (let i = 0; i < texto.length; i += 1) {
    const char = texto[i];
    if (char === '"') {
      if (quoted && texto[i + 1] === '"') { cell += '"'; i += 1; } else quoted = !quoted;
    } else if (char === separador && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && texto[i + 1] === "\n") i += 1;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function cabecalho(valor) { return normalizarTexto(valor).replace(/[^a-z0-9]/g, ""); }
function numeroCelula(valor) {
  if (typeof valor === "number") return valor;
  let texto = String(valor ?? "").trim().replace(/\s/g, "");
  if (texto.includes(",") && texto.includes(".")) texto = texto.replace(/\./g, "").replace(",", ".");
  else texto = texto.replace(",", ".");
  return texto === "" ? "" : Number(texto);
}
function texto(valor, limite) { return String(valor ?? "").trim().replace(/\s+/g, " ").slice(0, limite); }
function numeroPositivo(valor, campo) {
  const numero = Number(valor);
  if (!Number.isFinite(numero) || numero <= 0 || numero > 1000000000) throw new Error(`${campo} deve ser maior que zero e não ultrapassar 1.000.000.000.`);
  return numero;
}
function validarValorInformado(valor, calculado, sigla) {
  if (valor === "" || valor == null) return;
  const informado = Number(valor);
  if (!Number.isFinite(informado) || informado <= 0 || Math.abs(informado - calculado) > Math.max(0.00001, Math.abs(calculado) * 0.0001)) {
    throw new Error(`${sigla} informado não corresponde ao cálculo pelas massas. O sistema calculará o valor pela fórmula.`);
  }
}
