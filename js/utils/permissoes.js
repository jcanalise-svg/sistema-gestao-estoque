import { CHAVES_PERMISSOES, PERMISSOES_PADRAO, PERFIL, STATUS_USUARIO } from "../config.js";
import { ROTAS_SISTEMA } from "../config/rotas.js";

export const GRUPOS_PERMISSOES = Object.freeze([
  {
    titulo: "Visão geral",
    itens: [["dashboard_view", "Abrir a visão geral"]]
  },
  {
    titulo: "Alimentos",
    itens: [
      ["alimentos_view", "Consultar alimentos"],
      ["alimentos_create", "Cadastrar alimentos"],
      ["alimentos_edit", "Editar alimentos"],
      ["alimentos_delete", "Excluir alimentos e limpar cadastros"]
    ]
  },
  {
    titulo: "Estoque por lote",
    itens: [
      ["estoque_view", "Consultar lotes, saldos e alertas de validade"],
      ["estoque_lote_create", "Cadastrar lote e saldo inicial"],
      ["estoque_lote_edit", "Editar dados do lote"],
      ["estoque_ajustar", "Ajustar saldo do lote"]
    ]
  },
  {
    titulo: "Conferência de recebimento",
    itens: [
      ["recebimentos_view", "Acessar a tela e conferir produtos/notas"],
      ["recebimentos_create", "Registrar notas de entrada"],
      ["recebimentos_conferir", "Conferir entrega (incluído com acesso à tela)"],
      ["recebimentos_encerrar", "Encerrar notas e registrar o motivo"]
    ]
  },
  {
    titulo: "Movimentações",
    itens: [
      ["movimentacoes_view", "Consultar o histórico"],
      ["movimentacoes_create", "Registrar saídas e movimentações"],
      ["movimentacoes_edit", "Alterar movimentação e recalcular saldo"],
      ["movimentacoes_delete", "Excluir a última movimentação do lote"],
      ["movimentacoes_export", "Exportar movimentações para CSV"]
    ]
  },
  {
    titulo: "Categorias e unidades",
    itens: [
      ["catalogos_view", "Consultar categorias e unidades"],
      ["catalogos_create", "Cadastrar categorias e unidades"],
      ["catalogos_edit", "Alterar categorias e unidades"],
      ["catalogos_delete", "Excluir categorias e unidades sem uso"]
    ]
  },
  {
    titulo: "Relatórios",
    itens: [
      ["relatorios_view", "Consultar relatórios"],
      ["relatorios_export", "Imprimir e exportar relatórios"]
    ]
  },
  {
    titulo: "Fichas técnicas e produção",
    itens: [
      ["ftp_view", "Consultar fichas e planejamentos de produção"],
      ["ftp_manage", "Criar, editar, duplicar e inativar fichas técnicas"],
      ["ftp_plan", "Planejar produção e consultar disponibilidade dos ingredientes"]
    ]
  },
  {
    titulo: "Referências de FC e FCy",
    itens: [
      ["ftp_referencias_view", "Consultar tabelas dos fatores FC e FCy"],
      ["ftp_referencias_manage", "Adicionar, editar, importar e inativar referências de FC e FCy"]
    ]
  },
  {
    titulo: "Planejamento de cardápios",
    itens: [
      ["cardapios_view", "Consultar planejamento de cardápios"],
      ["cardapios_manage", "Criar, editar e inativar planejamentos de cardápios"]
    ]
  },
  {
    titulo: "Administração do banco de dados",
    itens: [
      ["database_backup", "Ler e baixar backup das coleções selecionadas, incluindo perfis de usuários"],
      ["database_restore", "Restaurar backup e substituir dados nas coleções selecionadas (exige backup)"],
      ["database_delete", "Excluir dados das coleções selecionadas (exige backup)"]
    ]
  }
]);

const PERMISSOES_NUTRICIONISTA_LEGADO = new Set(CHAVES_PERMISSOES.filter((chave) => !["ftp_view", "ftp_manage", "ftp_plan", "ftp_referencias_view", "ftp_referencias_manage", "cardapios_view", "cardapios_manage", "database_backup", "database_restore", "database_delete"].includes(chave)));
const CHAVES_PERMISSOES_NUTRICIONISTA = CHAVES_PERMISSOES.filter((chave) => !["ftp_view", "ftp_manage", "ftp_plan", "ftp_referencias_view", "ftp_referencias_manage", "cardapios_view", "cardapios_manage", "database_backup", "database_restore", "database_delete"].includes(chave));

export function permissoesPadraoPorCargo(cargo) {
  const permissoes = { ...PERMISSOES_PADRAO };
  if (cargo === "Gestor") {
    return Object.fromEntries(CHAVES_PERMISSOES.map((chave) => [chave, true]));
  }
  if (cargo === "Nutricionista") {
    return Object.fromEntries(CHAVES_PERMISSOES.map((chave) => [chave, CHAVES_PERMISSOES_NUTRICIONISTA.includes(chave)]));
  }
  if (cargo === "Estoquista") {
    ["estoque_view", "recebimentos_view", "recebimentos_create", "recebimentos_conferir", "recebimentos_encerrar"]
      .forEach((chave) => { permissoes[chave] = true; });
  }
  return permissoes;
}

export function podeAcessarRota(perfil, rota) {
  if (!perfil || !rota) return false;
  if (rota.acessoGestor) return podeAdministrarEquipe(perfil);
  if (rota.acessoAdminOuBanco) return perfil.role === PERFIL.chefe || ["database_backup", "database_restore", "database_delete"].some((chave) => temPermissao(perfil, chave));
  if (rota.acessoFluxograma) return ROTAS_SISTEMA.some((candidata) => candidata.fluxo && podeAcessarRota(perfil, candidata));
  if (rota.acessoAlguma?.length) return rota.acessoAlguma.some((chave) => temPermissao(perfil, chave));
  return rota.acesso?.every((chave) => temPermissao(perfil, chave)) ?? true;
}

export function permissoesEfetivas(perfil) {
  const permissoes = perfil?.permissions || {};
  if (perfil?.role === PERFIL.chefe) {
    return Object.fromEntries(CHAVES_PERMISSOES.map((chave) => [chave, true]));
  }
  if (CHAVES_PERMISSOES.some((chave) => Object.prototype.hasOwnProperty.call(permissoes, chave))) {
    return permissoesConferenciaVinculada({
      ...PERMISSOES_PADRAO,
      ...Object.fromEntries(CHAVES_PERMISSOES.map((chave) => [chave, permissoes[chave] === true]))
    });
  }
  if (perfil?.cargo === "Nutricionista") return permissoesPadraoPorCargo("Nutricionista");
  return permissoesConferenciaVinculada(
    Object.fromEntries(CHAVES_PERMISSOES.map((chave) => [chave, legadoTemPermissao(permissoes, chave)]))
  );
}

export function temPermissao(perfil, chave) {
  if (perfil?.role === PERFIL.chefe) return true;
  if (perfil?.status !== STATUS_USUARIO.aprovado) return false;
  if (chave === "recebimentos_conferir" && temPermissao(perfil, "recebimentos_view")) return true;
  const permissoes = perfil.permissions || {};
  if (Object.prototype.hasOwnProperty.call(permissoes, chave)) return permissoes[chave] === true;
  if (CHAVES_PERMISSOES.some((nome) => Object.prototype.hasOwnProperty.call(permissoes, nome))) return false;
  if (perfil.cargo === "Nutricionista" && PERMISSOES_NUTRICIONISTA_LEGADO.has(chave)) return true;
  return legadoTemPermissao(permissoes, chave);
}

function permissoesConferenciaVinculada(permissoes) {
  return { ...permissoes, recebimentos_conferir: permissoes.recebimentos_view === true };
}

export function podeGerenciarCatalogos(perfil) {
  return perfil?.role === PERFIL.chefe
    || temPermissao(perfil, "catalogos_view")
    || temPermissao(perfil, "catalogos_create")
    || temPermissao(perfil, "catalogos_edit")
    || temPermissao(perfil, "catalogos_delete");
}

export function podeAdministrarEquipe(perfil) {
  return perfil?.role === PERFIL.chefe;
}

function legadoTemPermissao(permissoes, chave) {
  const alimentos = permissoes.alimentos === true;
  const estoque = permissoes.estoque === true;
  const movimentos = permissoes.movimentacoes === true;
  const relatorios = permissoes.relatorios === true;
  const estoqueComMovimentos = estoque && movimentos;
  const acessoAlimentos = ["alimentos_view", "alimentos_create", "alimentos_edit"].includes(chave) && alimentos;
  const acessoEstoque = chave === "estoque_view" && estoque;
  const acessoEntradaAntiga = ["estoque_lote_create", "estoque_lote_edit", "estoque_ajustar", "recebimentos_view", "recebimentos_create", "recebimentos_conferir", "recebimentos_encerrar"].includes(chave) && estoqueComMovimentos;
  const acessoMovimentacoes = chave === "movimentacoes_view" && movimentos;
  const criarMovimentacoes = chave === "movimentacoes_create" && estoqueComMovimentos;
  const exportarMovimentacoes = chave === "movimentacoes_export" && movimentos;
  const acessoRelatorios = ["relatorios_view", "relatorios_export"].includes(chave) && relatorios;
  const visaoGeral = chave === "dashboard_view" && alimentos && estoque;
  const leituraAlimentos = ["alimentos_view", "estoque_view", "recebimentos_view", "movimentacoes_view", "relatorios_view"].includes(chave)
    && (alimentos || estoque || movimentos || relatorios);
  return acessoAlimentos || acessoEstoque || acessoEntradaAntiga || acessoMovimentacoes
    || criarMovimentacoes || exportarMovimentacoes || acessoRelatorios || visaoGeral || leituraAlimentos;
}
