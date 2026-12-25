const COLUNAS = Object.freeze({
  produto: ["produto", "alimento", "item", "descricao"],
  unidade: ["un", "und", "unidade"],
  lote: ["lote", "identificacaodolote"],
  fabricacao: ["datafabricacao", "fabricacao"],
  validade: ["datadevalidade", "datavalidade", "validade", "vencimento"],
  quantidade: ["estoqueinicial", "saldo inicial", "quantidadeinicial", "saldo", "quantidade", "estoque"],
  categoria: ["categoria", "grupo"],
  estoqueMinimo: ["estoqueminimo", "minimo", "estoquemin"]
});

export async function lerPlanilhaEstoque(arquivo) {
  const { linhas, XLSX } = await lerLinhasPlanilha(arquivo);
  return converterLinhas(linhas, XLSX);
}

export async function lerPlanilhaCatalogo(arquivo) {
  const { linhas } = await lerLinhasPlanilha(arquivo);
  const indiceCabecalho = linhas.findIndex((linha) => {
    const colunas = mapearCabecalho(linha);
    return colunas.produto !== undefined && colunas.unidade !== undefined;
  });
  if (indiceCabecalho < 0) throw new Error("Não encontrei os cabeçalhos Produto e Un. no arquivo.");
  const colunas = mapearCabecalho(linhas[indiceCabecalho]);
  const registros = [];
  for (let indice = indiceCabecalho + 1; indice < linhas.length; indice += 1) {
    const linha = linhas[indice] || [];
    const nome = String(linha[colunas.produto] ?? "").trim();
    if (!nome) continue;
    const unidade = String(linha[colunas.unidade] ?? "").trim();
    const categoria = colunas.categoria === undefined ? "" : String(linha[colunas.categoria] ?? "").trim();
    const valorMinimo = colunas.estoqueMinimo === undefined ? "" : linha[colunas.estoqueMinimo];
    const minimoTexto = String(valorMinimo ?? "").trim();
    const estoqueMinimo = minimoTexto ? Number(minimoTexto.replace(",", ".")) : 0;
    const erros = [];
    if (!unidade) erros.push("Unidade não informada.");
    if (nome.length > 120) erros.push("Produto excede 120 caracteres.");
    if (unidade.length > 40) erros.push("Unidade excede 40 caracteres.");
    if (categoria.length > 80) erros.push("Categoria excede 80 caracteres.");
    if (!Number.isFinite(estoqueMinimo) || estoqueMinimo < 0) erros.push("Estoque mínimo inválido.");
    registros.push({ linha: indice + 1, nome, unidade, categoria, estoqueMinimo, erros });
  }
  if (!registros.length) throw new Error("Não encontrei produtos abaixo dos cabeçalhos.");
  return registros;
}

async function lerLinhasPlanilha(arquivo) {
  if (!arquivo) throw new Error("Selecione uma planilha para importar.");
  const nomeArquivo = String(arquivo.name || "").toLocaleLowerCase("pt-BR");
  if (nomeArquivo.endsWith(".csv") || arquivo.type === "text/csv") {
    return { linhas: lerCsv(await arquivo.arrayBuffer()), XLSX: null };
  }
  const XLSX = await import("../vendor/xlsx.mjs");
  const workbook = XLSX.read(await arquivo.arrayBuffer(), { type: "array" });
  const nomeAba = workbook.SheetNames[0];
  if (!nomeAba) throw new Error("A planilha não contém uma aba com dados.");

  const linhas = XLSX.utils.sheet_to_json(workbook.Sheets[nomeAba], { header: 1, raw: true, defval: "" });
  return { linhas, XLSX };
}

function converterLinhas(linhas, XLSX) {
  const indiceCabecalho = linhas.findIndex((linha) => {
    const colunas = mapearCabecalho(linha);
    return colunas.produto !== undefined && colunas.unidade !== undefined;
  });
  if (indiceCabecalho < 0) throw new Error("Não encontrei os cabeçalhos Produto e Un. no arquivo.");

  const colunas = mapearCabecalho(linhas[indiceCabecalho]);
  const registros = [];
  for (let indice = indiceCabecalho + 1; indice < linhas.length; indice += 1) {
    const linha = linhas[indice] || [];
    const nome = String(linha[colunas.produto] ?? "").trim();
    if (!nome) continue;

    const unidade = String(linha[colunas.unidade] ?? "").trim();
    const lote = lerTexto(linha, colunas.lote);
    const valorFabricacao = lerCelula(linha, colunas.fabricacao);
    const valorValidade = lerCelula(linha, colunas.validade);
    const valorQuantidade = lerCelula(linha, colunas.quantidade);
    let dataFabricacao = "";
    let validade = "";
    let quantidade = null;
    const erros = [];

    try { dataFabricacao = converterData(valorFabricacao, XLSX); }
    catch (erro) { erros.push(`Fabricação: ${erro.message}`); }
    try { validade = converterData(valorValidade, XLSX); }
    catch (erro) { erros.push(`Validade: ${erro.message}`); }
    try { quantidade = converterQuantidade(valorQuantidade); }
    catch (erro) { erros.push(erro.message); }

    if (!unidade) erros.push("Unidade não informada.");
    if (unidade.length > 40) erros.push("Unidade excede 40 caracteres.");
    if (nome.length > 120) erros.push("Produto excede 120 caracteres.");
    if (lote.length > 80) erros.push("Identificação do lote excede 80 caracteres.");

    registros.push({
      linha: indice + 1,
      nome,
      unidade,
      lote,
      dataFabricacao,
      validade,
      quantidade,
      temDadosLote: Boolean(lote || valorFabricacao !== "" || valorValidade !== "" || valorQuantidade !== ""),
      erros
    });
  }

  if (!registros.length) throw new Error("Não encontrei linhas com nome de produto abaixo dos cabeçalhos.");
  return registros;
}

function lerCsv(buffer) {
  const bytes = new Uint8Array(buffer);
  let texto;
  if (bytes[0] === 0xff && bytes[1] === 0xfe) texto = new TextDecoder("utf-16le").decode(bytes);
  else if (bytes[0] === 0xfe && bytes[1] === 0xff) texto = new TextDecoder("utf-16be").decode(bytes);
  else {
    texto = new TextDecoder("utf-8").decode(bytes);
    if (texto.includes("\uFFFD")) texto = new TextDecoder("windows-1252").decode(bytes);
  }
  texto = texto.replace(/^\uFEFF/, "");
  const candidatos = [";", ",", "\t"].map((delimitador) => {
    const linhas = separarCsv(texto, delimitador);
    const indiceCabecalho = linhas.findIndex((linha) => {
      const colunas = mapearCabecalho(linha);
      return colunas.produto !== undefined && colunas.unidade !== undefined;
    });
    const largura = indiceCabecalho < 0 ? 0 : linhas[indiceCabecalho].filter((valor) => String(valor).trim()).length;
    return { linhas, indiceCabecalho, largura };
  }).filter((item) => item.indiceCabecalho >= 0).sort((a, b) => b.largura - a.largura);
  if (!candidatos.length) throw new Error("Não encontrei os cabeçalhos Produto e Un. no CSV. Confira se ele inclui a linha de títulos.");
  return candidatos[0].linhas;
}

function separarCsv(texto, delimitador) {
  const linhas = [];
  let linha = [];
  let celula = "";
  let entreAspas = false;
  for (let indice = 0; indice < texto.length; indice += 1) {
    const caractere = texto[indice];
    if (caractere === '"') {
      if (entreAspas && texto[indice + 1] === '"') { celula += '"'; indice += 1; }
      else entreAspas = !entreAspas;
    } else if (caractere === delimitador && !entreAspas) {
      linha.push(celula); celula = "";
    } else if ((caractere === "\n" || caractere === "\r") && !entreAspas) {
      if (caractere === "\r" && texto[indice + 1] === "\n") indice += 1;
      linha.push(celula); linhas.push(linha); linha = []; celula = "";
    } else {
      celula += caractere;
    }
  }
  if (celula || linha.length) { linha.push(celula); linhas.push(linha); }
  return linhas;
}

function mapearCabecalho(linha) {
  const normalizados = linha.map(normalizarCabecalho);
  return Object.fromEntries(Object.entries(COLUNAS).map(([campo, aliases]) => [
    campo,
    normalizados.findIndex((valor) => aliases.some((alias) => normalizarCabecalho(alias) === valor))
  ]).filter(([, indice]) => indice >= 0));
}

function normalizarCabecalho(valor) {
  return String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]/g, "");
}

function lerCelula(linha, indice) {
  return indice === undefined ? "" : linha[indice] ?? "";
}

function lerTexto(linha, indice) {
  return String(lerCelula(linha, indice)).trim();
}

function converterQuantidade(valor) {
  if (valor === "" || valor === null || valor === undefined) return null;
  if (typeof valor === "number") {
    if (!Number.isFinite(valor) || valor < 0 || valor > 1000000000) throw new Error("Estoque inicial deve estar entre zero e 1.000.000.000.");
    return valor;
  }
  const texto = String(valor).trim().replace(/\s/g, "");
  const numero = texto.includes(",") ? Number(texto.replace(/\./g, "").replace(",", ".")) : Number(texto);
  if (!Number.isFinite(numero) || numero < 0 || numero > 1000000000) throw new Error("Estoque inicial deve estar entre zero e 1.000.000.000.");
  return numero;
}

function converterData(valor, XLSX) {
  if (valor === "" || valor === null || valor === undefined) return "";
  let ano;
  let mes;
  let dia;
  if (valor instanceof Date && !Number.isNaN(valor.getTime())) {
    ano = valor.getFullYear(); mes = valor.getMonth() + 1; dia = valor.getDate();
  } else if (typeof valor === "number") {
    const partes = XLSX ? XLSX.SSF.parse_date_code(valor) : dataSerial(valor);
    if (!partes) throw new Error("data inválida.");
    if (XLSX) ({ y: ano, m: mes, d: dia } = partes);
    else ({ ano, mes, dia } = partes);
  } else {
    const texto = String(valor).trim();
    const brasileira = texto.match(/^(\d{1,2})[/.\-](\d{1,2})[/.\-](\d{4})$/);
    const ISO = texto.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (brasileira) [, dia, mes, ano] = brasileira.map(Number);
    else if (ISO) [, ano, mes, dia] = ISO.map(Number);
    else if (/^\d{5}(?:\.\d+)?$/.test(texto)) ({ ano, mes, dia } = dataSerial(Number(texto)));
    else throw new Error("use DD/MM/AAAA ou AAAA-MM-DD.");
  }
  const data = new Date(Number(ano), Number(mes) - 1, Number(dia));
  if (data.getFullYear() !== Number(ano) || data.getMonth() !== Number(mes) - 1 || data.getDate() !== Number(dia)) throw new Error("data inválida.");
  return `${String(ano).padStart(4, "0")}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

function dataSerial(valor) {
  const data = new Date(Date.UTC(1899, 11, 30) + Math.floor(valor) * 86400000);
  return { ano: data.getUTCFullYear(), mes: data.getUTCMonth() + 1, dia: data.getUTCDate() };
}
