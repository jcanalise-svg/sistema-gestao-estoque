const NUTRIENTES = Object.freeze([
  { chave: "umidade", rotulo: "Umidade", unidade: "g", aliases: ["umidade"] },
  { chave: "energiaKcal", rotulo: "Energia", unidade: "kcal", aliases: ["energia kcal", "valor energetico kcal", "energia"] },
  { chave: "proteinas", rotulo: "Proteínas", unidade: "g", aliases: ["proteina g", "proteinas g", "proteina", "proteinas"] },
  { chave: "lipidios", rotulo: "Lipídios", unidade: "g", aliases: ["lipideo g", "lipideos g", "lipidio g", "lipidios g", "lipideo", "lipideos", "lipidio", "lipidios"] },
  { chave: "colesterol", rotulo: "Colesterol", unidade: "mg", aliases: ["colesterol mg", "colesterol"] },
  { chave: "carboidratos", rotulo: "Carboidratos", unidade: "g", aliases: ["carboidrato g", "carboidratos g", "carboidrato", "carboidratos"] },
  { chave: "fibras", rotulo: "Fibra alimentar", unidade: "g", aliases: ["fibra alimentar g", "fibra alimentar", "fibras g", "fibras"] },
  { chave: "cinzas", rotulo: "Cinzas", unidade: "g", aliases: ["cinzas g", "cinzas"] },
  { chave: "calcio", rotulo: "Cálcio", unidade: "mg", aliases: ["calcio mg", "calcio"] },
  { chave: "magnesio", rotulo: "Magnésio", unidade: "mg", aliases: ["magnesio mg", "magnesio"] },
  { chave: "manganes", rotulo: "Manganês", unidade: "mg", aliases: ["manganes mg", "manganes"] },
  { chave: "fosforo", rotulo: "Fósforo", unidade: "mg", aliases: ["fosforo mg", "fosforo"] },
  { chave: "ferro", rotulo: "Ferro", unidade: "mg", aliases: ["ferro mg", "ferro"] },
  { chave: "sodio", rotulo: "Sódio", unidade: "mg", aliases: ["sodio mg", "sodio"] },
  { chave: "potassio", rotulo: "Potássio", unidade: "mg", aliases: ["potassio mg", "potassio"] },
  { chave: "cobre", rotulo: "Cobre", unidade: "mg", aliases: ["cobre mg", "cobre"] },
  { chave: "zinco", rotulo: "Zinco", unidade: "mg", aliases: ["zinco mg", "zinco"] },
  { chave: "retinol", rotulo: "Retinol", unidade: "µg", aliases: ["retinol ug", "retinol"] },
  { chave: "re", rotulo: "RE", unidade: "µg", aliases: ["re ug", "re"] },
  { chave: "rae", rotulo: "RAE", unidade: "µg", aliases: ["rae ug", "rae"] },
  { chave: "tiamina", rotulo: "Tiamina", unidade: "mg", aliases: ["tiamina mg", "tiamina"] },
  { chave: "riboflavina", rotulo: "Riboflavina", unidade: "mg", aliases: ["riboflavina mg", "riboflavina"] },
  { chave: "piridoxina", rotulo: "Piridoxina", unidade: "mg", aliases: ["piridoxina mg", "piridoxina"] },
  { chave: "niacina", rotulo: "Niacina", unidade: "mg", aliases: ["niacina mg", "niacina"] },
  { chave: "vitaminaC", rotulo: "Vitamina C", unidade: "mg", aliases: ["vitamina c mg", "vitamina c"] }
]);

const CABECALHOS = Object.freeze({
  codigo: ["numero do alimento", "n do alimento", "numero", "codigo", "n"],
  nome: ["descricao dos alimentos", "descricao do alimento", "nome do alimento", "alimento", "nome"]
});

export const FONTE_TACO = "Tabela Brasileira de Composição de Alimentos (TACO), 4ª edição revisada e ampliada. NEPA/UNICAMP, 2011.";
export const NUTRIENTES_TACO = NUTRIENTES;

export async function analisarArquivoTaco(arquivo) {
  if (!arquivo) throw new Error("Selecione a planilha oficial da TACO.");
  const nome = String(arquivo.name || "").toLocaleLowerCase("pt-BR");
  let linhas;
  if (nome.endsWith(".csv") || arquivo.type === "text/csv") {
    linhas = lerCsv(await arquivo.arrayBuffer());
  } else if (nome.endsWith(".xls") || nome.endsWith(".xlsx")) {
    const XLSX = await import("../vendor/xlsx.mjs");
    const workbook = XLSX.read(await arquivo.arrayBuffer(), { type: "array" });
    const abas = workbook.SheetNames.map((aba) => XLSX.utils.sheet_to_json(workbook.Sheets[aba], { header: 1, raw: true, defval: "" }));
    linhas = abas.find((linhasAba) => encontrarCabecalho(linhasAba) >= 0);
  } else {
    throw new Error("Use a planilha Excel (.xls/.xlsx) ou CSV da TACO.");
  }
  if (!linhas) throw new Error("Não encontrei uma aba com cabeçalhos da TACO.");

  const linhaCabecalho = encontrarCabecalho(linhas);
  if (linhaCabecalho < 0) throw new Error("Não encontrei as colunas de número e descrição dos alimentos da TACO.");
  const colunas = mapearColunas(linhas[linhaCabecalho]);
  const registros = [];
  const codigos = new Set();
  let grupo = "Sem grupo";

  for (let indice = linhaCabecalho + 1; indice < linhas.length; indice += 1) {
    const linha = linhas[indice] || [];
    const textoNome = String(celula(linha, colunas.nome) ?? "").trim();
    const codigo = lerCodigo(celula(linha, colunas.codigo));
    if (!codigo) {
      if (linhaSemNutrientes(linha, colunas)) {
        const nomeGrupo = textoNome || linha.map((valor) => String(valor ?? "").trim()).find(Boolean);
        if (nomeGrupo) grupo = nomeGrupo;
      }
      continue;
    }

    const erros = [];
    if (!textoNome) erros.push("Descrição do alimento não informada.");
    if (textoNome.length > 180) erros.push("Descrição do alimento excede 180 caracteres.");
    if (codigos.has(codigo)) erros.push(`Código TACO ${codigo} repetido na planilha.`);
    codigos.add(codigo);

    const nutrientes = {};
    for (const nutriente of NUTRIENTES) {
      nutrientes[nutriente.chave] = lerNutriente(celula(linha, colunas.nutrientes[nutriente.chave]));
    }
    registros.push({ linha: indice + 1, codigo, grupo, nome: textoNome, nutrientes, erros });
  }

  if (!registros.length) throw new Error("Não encontrei alimentos abaixo dos cabeçalhos da TACO.");
  return registros;
}

function encontrarCabecalho(linhas) {
  return linhas.findIndex((linha) => {
    const colunas = mapearColunas(linha);
    return colunas.codigo !== undefined && colunas.nome !== undefined
      && colunas.nutrientes.energiaKcal !== undefined;
  });
}

function mapearColunas(linha = []) {
  const saida = { nutrientes: {} };
  for (const [campo, aliases] of Object.entries(CABECALHOS)) {
    const indice = linha.findIndex((valor) => aliases.some((alias) => normalizarCabecalho(valor) === normalizarCabecalho(alias)));
    if (indice >= 0) saida[campo] = indice;
  }
  for (const nutriente of NUTRIENTES) {
    const indice = linha.findIndex((valor) => nutriente.aliases.some((alias) => normalizarCabecalho(valor) === normalizarCabecalho(alias)));
    if (indice >= 0) saida.nutrientes[nutriente.chave] = indice;
  }
  return saida;
}

function linhaSemNutrientes(linha, colunas) {
  return Object.values(colunas.nutrientes).every((indice) => String(celula(linha, indice) ?? "").trim() === "");
}

function lerCodigo(valor) {
  if (typeof valor === "number" && Number.isFinite(valor) && valor > 0) return String(Math.trunc(valor));
  const texto = String(valor ?? "").trim();
  const encontrado = texto.match(/^\s*(\d{1,4})(?:\s*\*?\s*)$/);
  return encontrado?.[1] || "";
}

function lerNutriente(valor) {
  if (typeof valor === "number") return Number.isFinite(valor) ? valor : null;
  const texto = String(valor ?? "").trim();
  if (!texto || /^(na|n\/a|-)$/i.test(texto)) return null;
  if (/^(tr|\*)$/i.test(texto)) return texto.toLocaleUpperCase("pt-BR");
  const numero = texto.includes(",") && texto.includes(".")
    ? texto.replace(/\./g, "").replace(",", ".")
    : texto.replace(",", ".");
  const convertido = Number(numero);
  return Number.isFinite(convertido) ? convertido : null;
}

function celula(linha, indice) { return indice === undefined ? "" : linha[indice] ?? ""; }
function normalizarCabecalho(valor) {
  return String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").replace(/[^a-z0-9]/g, "");
}

function lerCsv(buffer) {
  const bytes = new Uint8Array(buffer);
  let texto = bytes[0] === 0xff && bytes[1] === 0xfe ? new TextDecoder("utf-16le").decode(bytes) : new TextDecoder("utf-8").decode(bytes);
  if (texto.includes("\uFFFD")) texto = new TextDecoder("windows-1252").decode(bytes);
  const sep = [";", ",", "\t"].map((caractere) => ({ caractere, linhas: separarCsv(texto, caractere) }))
    .sort((a, b) => Math.max(...b.linhas.map((linha) => linha.length)) - Math.max(...a.linhas.map((linha) => linha.length)))[0];
  return sep.linhas;
}

function separarCsv(texto, separador) {
  const linhas = []; let linha = []; let celulaAtual = ""; let entreAspas = false;
  texto = texto.replace(/^\uFEFF/, "");
  for (let indice = 0; indice < texto.length; indice += 1) {
    const caractere = texto[indice];
    if (caractere === '"') {
      if (entreAspas && texto[indice + 1] === '"') { celulaAtual += '"'; indice += 1; }
      else entreAspas = !entreAspas;
    } else if (caractere === separador && !entreAspas) {
      linha.push(celulaAtual); celulaAtual = "";
    } else if ((caractere === "\n" || caractere === "\r") && !entreAspas) {
      if (caractere === "\r" && texto[indice + 1] === "\n") indice += 1;
      linha.push(celulaAtual); linhas.push(linha); linha = []; celulaAtual = "";
    } else celulaAtual += caractere;
  }
  if (celulaAtual || linha.length) { linha.push(celulaAtual); linhas.push(linha); }
  return linhas;
}
