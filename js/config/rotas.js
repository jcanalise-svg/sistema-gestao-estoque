/*
 * Fonte única de telas, permissões e ações mostradas no Fluxograma.
 * Para incluir uma tela, registre aqui seu controlador, acesso, grupo e ações.
 * A navegação, os títulos e o Fluxograma são gerados deste registro.
 * Para exibir um cartão na entrada, inclua os dados em CARTOES_MODULOS.
 */
export const ROTAS_SISTEMA = Object.freeze([
  { id: "painel-modulos", titulo: "Módulos autorizados", controlador: "modulos.js", grupoNavegacao: "inicio" },
  { id: "visao-geral", titulo: "Visão geral", controlador: "visaoGeral.js", grupoNavegacao: "estoque", acesso: ["dashboard_view"], fluxo: { acoes: [] } },
  { id: "alimentos", titulo: "Alimentos", controlador: "alimentos.js", grupoNavegacao: "estoque", acesso: ["alimentos_view"], fluxo: { acoes: [
    ["Cadastrar alimento", ["alimentos_create"]],
    ["Importar catálogo de alimentos", ["alimentos_view", "alimentos_create"]],
    ["Baixar modelo do catálogo", ["alimentos_view", "alimentos_create"]],
    ["Editar alimento", ["alimentos_edit"]],
    ["Excluir alimento ou limpar cadastro", ["alimentos_delete"]],
    ["Ajustar saldo de um lote", ["alimentos_view", "alimentos_edit", "estoque_ajustar"]]
  ] } },
  { id: "estoque-por-lote", titulo: "Estoque por lote", controlador: "estoquePorLote.js", grupoNavegacao: "estoque", acesso: ["estoque_view"], fluxo: { acoes: [
    ["Registrar lote e saldo inicial", ["estoque_view", "estoque_lote_create"]],
    ["Importar planilha de estoque", ["estoque_view", "alimentos_create", "estoque_lote_create"]],
    ["Baixar modelo da planilha de estoque", ["estoque_view", "alimentos_create", "estoque_lote_create"]],
    ["Editar dados do lote", ["estoque_lote_edit"]],
    ["Registrar saída a partir do lote", ["estoque_view", "movimentacoes_create"]],
    ["Ativar alertas de validade", ["estoque_view"]]
  ] } },
  { id: "conferencia-recebimento", titulo: "Conferência de recebimento", controlador: "conferenciaRecebimento.js", grupoNavegacao: "estoque", acesso: ["recebimentos_view"], fluxo: { acoes: [
    ["Registrar nota de entrada", ["recebimentos_create"]],
    ["Conferir entrega e registrar quantidade aceita", ["recebimentos_conferir"]],
    ["Encerrar nota", ["recebimentos_encerrar"]]
  ] } },
  { id: "movimentacoes", titulo: "Movimentações", controlador: "movimentacoes.js", grupoNavegacao: "estoque", acesso: ["movimentacoes_view"], fluxo: { acoes: [
    ["Registrar saída", ["movimentacoes_create"]],
    ["Alterar movimentação", ["movimentacoes_edit"]],
    ["Excluir a movimentação mais recente", ["movimentacoes_delete"]],
    ["Exportar movimentações CSV", ["movimentacoes_export"]]
  ] } },
  { id: "funcionarios", titulo: "Funcionários", controlador: "funcionarios.js", grupoNavegacao: "gestao", acessoGestor: true, fluxo: { acoes: [["Aprovar, bloquear e configurar acessos de funcionários", [], true]] } },
  { id: "desenvolvedores", titulo: "Equipe de desenvolvedores", controlador: "desenvolvedores.js", grupoNavegacao: "gestao", acessoGestor: true, fluxo: { acoes: [["Gerenciar equipe de desenvolvedores", [], true]] } },
  { id: "cadastros", titulo: "Categorias e unidades", controlador: "catalogos.js", grupoNavegacao: "estoque", acesso: ["catalogos_view"], fluxo: { acoes: [
    ["Cadastrar categoria ou unidade", ["catalogos_create"]],
    ["Alterar categoria ou unidade", ["catalogos_edit"]],
    ["Excluir categoria ou unidade sem uso", ["catalogos_delete"]]
  ] } },
  { id: "tabela-taco", titulo: "Tabela TACO", controlador: "tabelaTaco.js", grupoNavegacao: "taco", acesso: ["catalogos_view"], fluxo: { acoes: [
    ["Consultar alimentos e composição nutricional da TACO", ["catalogos_view"]],
    ["Importar e atualizar os registros da TACO", ["catalogos_create"]],
    ["Associar ou desassociar referência TACO a alimento SIGUAN", ["catalogos_edit"]]
  ] } },
  { id: "consulta-estoque", titulo: "Consulta", controlador: "consultaEstoque.js", grupoNavegacao: "estoque", acessoAlguma: ["alimentos_view", "estoque_view", "recebimentos_view", "movimentacoes_view"], fluxo: { acoes: [] } },
  { id: "relatorios-gerais", titulo: "Relatórios", controlador: "relatoriosGerais.js", grupoNavegacao: "relatorios", acessoAlguma: ["relatorios_view", "estoque_view"], fluxo: { acoes: [] } },
  { id: "relatorios", titulo: "Relatórios", controlador: "relatorios.js", grupoNavegacao: "estoque", acessoAlguma: ["relatorios_view", "estoque_view"], fluxo: { acoes: [
    ["Consultar posição do estoque, validade, recebimentos e histórico", ["estoque_view"]],
    ["Filtrar relatórios de movimentações e entradas/saídas", ["estoque_view"]],
    ["Baixar Excel do controle de estoque", ["relatorios_export"]],
    ["Baixar Excel completo", ["relatorios_export"]],
    ["Baixar Excel de validade, estoque baixo ou período", ["relatorios_export"]],
    ["Imprimir relatórios", ["relatorios_export"]]
  ] } },
  { id: "fichas-tecnicas", titulo: "Fichas técnicas", controlador: "fichasTecnicas.js", grupoNavegacao: "ftp", acesso: ["ftp_view"], fluxo: { acoes: [
    ["Criar, editar, duplicar e inativar ficha técnica", ["ftp_manage"]],
    ["Visualizar e imprimir ficha técnica / PDF", ["ftp_view"]],
    ["Planejar porções e consultar disponibilidade", ["ftp_plan"]],
    ["Confirmar produção, registrar consumo real e baixar estoque", ["movimentacoes_create"]]
  ] } },
  { id: "planejamento-cardapios", titulo: "Planejamento de Cardápios", controlador: "planejamentoCardapios.js", grupoNavegacao: "cardapios", acesso: ["cardapios_view"], fluxo: { acoes: [
    ["Consultar cardápios e preparações", ["cardapios_view"]],
    ["Criar, editar e inativar planejamento", ["cardapios_manage"]],
    ["Consultar fichas autorizadas sem alterar estoque", ["cardapios_view"]]
  ] } },
  { id: "referencias-ftp", titulo: "Referências de FC e FCy", controlador: "referenciasFTP.js", grupoNavegacao: "ftp", acesso: ["ftp_referencias_view"], fluxo: { acoes: [
    ["Consultar tabelas de FC e FCy", ["ftp_referencias_view"]],
    ["Adicionar, editar, importar e inativar referências", ["ftp_referencias_manage"]]
  ] } },
  { id: "administracao", titulo: "Administração", controlador: "administracao.js", grupoNavegacao: "administracao", acessoAdminOuBanco: true, fluxo: { acoes: [
    ["Banco de dados: baixar backup de coleções", ["database_backup"]],
    ["Banco de dados: restaurar coleções de backup", ["database_backup", "database_restore"]],
    ["Banco de dados: excluir coleções após backup e confirmação", ["database_backup", "database_delete"]],
    ["Gerenciar funcionários e permissões", [], true],
    ["Gerenciar equipe de desenvolvedores", [], true],
    ["Layout do Sistema: alterar marca, tipografia e cores", [], true],
    ["Meu Acesso: consultar telas e ações liberadas", [], true]
  ] } },
  { id: "fluxograma", titulo: "Meu Acesso", controlador: "fluxograma.js", grupoNavegacao: "administracao", acessoFluxograma: true }
]);

export const ROTAS_POR_ID = Object.freeze(Object.fromEntries(ROTAS_SISTEMA.map((rota) => [rota.id, rota])));

export const CARTOES_MODULOS = Object.freeze([
  { id: "estoque", nome: "Controle de Estoque", descricao: "Alimentos, lotes, recebimentos, movimentações e relatórios conforme seu acesso.", icone: "▤", cor: "stock", acessoAlguma: ["alimentos_view", "estoque_view", "recebimentos_view", "movimentacoes_view", "relatorios_view"], rota: "visao-geral" },
  { id: "ftp", nome: "Fichas Técnicas de Preparação", descricao: "Padronize preparações, consulte custos e organize a produção.", icone: "▧", cor: "ftp", acesso: ["ftp_view"], rota: "fichas-tecnicas" },
  { id: "cardapios", nome: "Planejamento de Cardápios", descricao: "Organize refeições usando fichas autorizadas, sem gerar baixas de estoque.", icone: "▦", cor: "menus", acesso: ["cardapios_view"], rota: "planejamento-cardapios" },
  { id: "taco", nome: "Tabela TACO", descricao: "Consulte a composição nutricional dos alimentos e associe referências aos cadastros do SIGUAN.", icone: "▤", cor: "catalogs", acesso: ["catalogos_view"], rota: "tabela-taco" },
  { id: "relatorios-gerais", nome: "Relatórios", descricao: "Consulte posição do estoque, validade, movimentações, recebimentos e histórico de alimentos.", icone: "▥", cor: "stock", acessoAlguma: ["relatorios_view", "estoque_view"], rota: "relatorios-gerais" }
]);
