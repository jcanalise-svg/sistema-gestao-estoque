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
      titulo: "MODELO DE TABELA INTERNA DE FATOR DE CORREÇÃO",
      arquivo: "modelo-referencias-fator-correcao.xlsx",
      cabecalhos: ["Grupo alimentar", "Alimento", "Apresentação / preparação", "FC"],
      larguras: [30, 30, 34, 14],
      instrucoes: [
        ["Campo", "Como preencher"],
        ["Grupo alimentar / Alimento / Apresentação", "Obrigatórios. Apresentação pode ficar vazia somente quando não se aplica."],
        ["FC", "Obrigatório. Informe o fator de correção da tabela; o sistema aceita até seis casas decimais."],
        ["Importação", "Valores idênticos de grupo, alimento e apresentação são ignorados para evitar duplicatas."]
      ]
    },
    "referencia-ic": {
      titulo: "MODELO DE TABELA INTERNA DE FATOR DE COCÇÃO",
      arquivo: "modelo-referencias-indice-coccao.xlsx",
      cabecalhos: ["Grupo alimentar", "Alimento", "Apresentação / preparação", "FCy"],
      larguras: [30, 34, 36, 14],
      instrucoes: [
        ["Campo", "Como preencher"],
        ["Grupo alimentar / Alimento / Apresentação", "Obrigatórios. Apresentação pode ficar vazia somente quando não se aplica."],
        ["FCy", "Obrigatório. Informe o fator de cocção da tabela; o sistema aceita até seis casas decimais."],
        ["Importação", "Valores idênticos de grupo, alimento e apresentação são ignorados para evitar duplicatas."]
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
