export async function baixarModeloPlanilha(tipo) {
  const XLSX = await import("../vendor/xlsx.mjs");
  const configuracoes = {
    estoque: {
      titulo: "MODELO DE IMPORTAÇÃO DE ESTOQUE",
      arquivo: "modelo-importacao-estoque.xlsx",
      cabecalhos: ["Produto", "Un.", "Lote", "Data de Fabricação", "Data de Validade", "Estoque Inicial"],
      larguras: [32, 14, 20, 22, 22, 18],
      instrucoes: [
        ["Campo", "Como preencher"],
        ["Produto", "Obrigatório. Deve corresponder ao nome do alimento."],
        ["Un.", "Obrigatório. Ex.: kg, g, L, un ou pct."],
        ["Lote", "Opcional. Identificação impressa na embalagem."],
        ["Data de Fabricação", "Opcional. Use uma data válida, preferencialmente DD/MM/AAAA."],
        ["Data de Validade", "Opcional. Use uma data válida, preferencialmente DD/MM/AAAA."],
        ["Estoque Inicial", "Opcional. Quantidade deste lote; use número zero ou maior. Se ficar vazio, o lote será criado com saldo zero."],
        ["Atenção", "Cada linha com dados de lote cria um lote. Confira o saldo já cadastrado para não importar a mesma quantidade novamente."],
        ["Sem lote", "Para cadastrar apenas Produto, Unidade, Categoria e Estoque Mínimo, use o modelo de catálogo na tela Alimentos."]
      ]
    },
    catalogo: {
      titulo: "MODELO DE IMPORTAÇÃO DO CATÁLOGO DE ALIMENTOS",
      arquivo: "modelo-catalogo-alimentos.xlsx",
      cabecalhos: ["Produto", "Un.", "Categoria", "Estoque Mínimo"],
      larguras: [34, 14, 26, 20],
      instrucoes: [
        ["Campo", "Como preencher"],
        ["Produto", "Obrigatório. Nome do alimento que será cadastrado."],
        ["Un.", "Obrigatório. Ex.: kg, g, L, un ou pct."],
        ["Categoria", "Opcional. Deve corresponder a uma categoria cadastrada; se ficar em branco, será usada a categoria padrão escolhida na importação."],
        ["Estoque Mínimo", "Opcional. Número zero ou maior. O cadastro do produto não cria lote nem saldo."],
        ["Produtos existentes", "Não serão sobrescritos. Linhas repetidas na planilha também serão ignoradas."]
      ]
    },
    "referencia-fc": {
      titulo: "MODELO DE REFERÊNCIA BIBLIOGRÁFICA DE FATOR DE CORREÇÃO",
      arquivo: "modelo-referencias-fator-correcao.xlsx",
      cabecalhos: ["Nome do alimento", "Categoria", "Peso bruto de referência", "Peso líquido de referência", "Fator de correção", "Método de pré-preparo", "Fonte bibliográfica", "Ano da publicação", "Observações"],
      larguras: [30, 22, 25, 25, 20, 32, 52, 20, 48],
      instrucoes: [
        ["Campo", "Como preencher"],
        ["Nome do alimento / Categoria", "Obrigatórios. Use o nome e a categoria registrados na fonte."],
        ["Peso bruto / Peso líquido", "Obrigatórios e numéricos, maiores que zero e na mesma unidade."],
        ["Fator de correção", "Opcional para conferência. O sistema calcula PB ÷ PL e valida o valor informado."],
        ["Método de pré-preparo", "Obrigatório. Registre as condições relevantes descritas pela fonte."],
        ["Fonte bibliográfica / Ano", "Obrigatórios. Informe referência verificável (autor, título, edição, página ou DOI) e ano."],
        ["Observações", "Opcional. Registre condições, variedade, parte comestível e outras ressalvas."],
        ["Importação", "Registros repetidos da mesma fonte, método, alimento e ano podem atualizar o registro existente; o histórico é preservado."],
        ["Integridade", "Não inclua valores sem fonte identificável. Diferentes fontes permanecem como registros separados."]
      ]
    },
    "referencia-ic": {
      titulo: "MODELO DE REFERÊNCIA BIBLIOGRÁFICA DE ÍNDICE DE COCÇÃO",
      arquivo: "modelo-referencias-indice-coccao.xlsx",
      cabecalhos: ["Nome do alimento", "Categoria", "Método de cocção", "Peso antes da cocção", "Peso após a cocção", "Índice de cocção", "Fonte bibliográfica", "Ano da publicação", "Observações"],
      larguras: [30, 22, 32, 24, 24, 18, 52, 20, 48],
      instrucoes: [
        ["Campo", "Como preencher"],
        ["Nome do alimento / Categoria", "Obrigatórios. Use o nome e a categoria registrados na fonte."],
        ["Método de cocção", "Obrigatório. Inclua equipamento, tempo ou condições relevantes quando disponíveis."],
        ["Pesos antes / após cocção", "Obrigatórios e numéricos, maiores que zero e na mesma unidade."],
        ["Índice de cocção", "Opcional para conferência. O sistema calcula peso após ÷ peso antes e valida o valor informado."],
        ["Fonte bibliográfica / Ano", "Obrigatórios. Informe referência verificável (autor, título, edição, página ou DOI) e ano."],
        ["Observações", "Opcional. Registre condições, variedade, cortes, equipamento e outras ressalvas."],
        ["Importação", "Registros repetidos da mesma fonte, método, alimento e ano podem atualizar o registro existente; o histórico é preservado."],
        ["Integridade", "Não inclua valores sem fonte identificável. Diferentes fontes permanecem como registros separados."]
      ]
    }
  };
  const config = configuracoes[tipo];
  if (!config) throw new Error("Modelo de planilha desconhecido.");

  const workbook = XLSX.utils.book_new();
  const dados = [[config.titulo], ["Preencha uma linha por registro. Não altere os nomes dos cabeçalhos."], [], config.cabecalhos];
  const planilha = XLSX.utils.aoa_to_sheet(dados);
  planilha["!merges"] = [
    { s: { r: 0, c: 0 }, e: { r: 0, c: config.cabecalhos.length - 1 } },
    { s: { r: 1, c: 0 }, e: { r: 1, c: config.cabecalhos.length - 1 } }
  ];
  planilha["!cols"] = config.larguras.map((wch) => ({ wch }));
  planilha["!rows"] = [{ hpt: 26 }, { hpt: 20 }, { hpt: 8 }, { hpt: 24 }];
  const ultimaLinhaModelo = 23;
  planilha["!ref"] = `A1:${XLSX.utils.encode_cell({ r: ultimaLinhaModelo, c: config.cabecalhos.length - 1 })}`;
  planilha["!autofilter"] = { ref: XLSX.utils.encode_range({ s: { r: 3, c: 0 }, e: { r: ultimaLinhaModelo, c: config.cabecalhos.length - 1 } }) };
  XLSX.utils.book_append_sheet(workbook, planilha, "Planilha");
  const instrucoes = XLSX.utils.aoa_to_sheet([[config.titulo], [], ...config.instrucoes]);
  instrucoes["!merges"] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }];
  instrucoes["!cols"] = [{ wch: 28 }, { wch: 105 }];
  XLSX.utils.book_append_sheet(workbook, instrucoes, "Instruções");
  XLSX.writeFile(workbook, config.arquivo, { bookType: "xlsx", compression: true });
}

export function baixarModeloReferenciaFTP(tipo) {
  if (!["fc", "ic"].includes(tipo)) throw new Error("Tabela de referência desconhecida.");
  return baixarModeloPlanilha(`referencia-${tipo}`);
}
