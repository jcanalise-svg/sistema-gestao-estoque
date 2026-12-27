/* Constantes compartilhadas do sistema. */
export { CARTOES_MODULOS, ROTAS_POR_ID, ROTAS_SISTEMA } from "./config/rotas.js";
import { ROTAS_SISTEMA } from "./config/rotas.js";
export const APP_NAME = "SIGUAN· Sistema de Gestão da UAN";
export const COLECOES = Object.freeze({
  usuarios: "usuarios",
  alimentos: "alimentos",
  lotes: "lotes",
  movimentacoes: "movimentacoes",
  notasEntrada: "notasEntrada",
  recebimentos: "recebimentos",
  categorias: "categorias",
  unidades: "unidades",
  desenvolvedores: "desenvolvedores",
  anotacoes: "anotacoes",
  fichasTecnicas: "fichasTecnicas",
  planejamentosProducao: "planejamentosProducao",
  producoes: "producoes",
  cardapios: "cardapios",
  referenciasFC: "referenciasFC",
  referenciasIC: "referenciasIC",
  associacoesReferenciasFTP: "associacoesReferenciasFTP",
  tabelaTaco: "tabelaTaco",
  associacoesTaco: "associacoesTaco"
});
export const STATUS_USUARIO = Object.freeze({ pendente: "pendente", aprovado: "aprovado", recusado: "recusado", bloqueado: "bloqueado" });
export const PERFIL = Object.freeze({ chefe: "chefe", funcionario: "funcionario" });
export const CHAVES_PERMISSOES = Object.freeze([
  "dashboard_view",
  "alimentos_view", "alimentos_create", "alimentos_edit", "alimentos_delete",
  "estoque_view", "estoque_lote_create", "estoque_lote_edit", "estoque_ajustar",
  "recebimentos_view", "recebimentos_create", "recebimentos_conferir", "recebimentos_encerrar",
  "movimentacoes_view", "movimentacoes_create", "movimentacoes_edit", "movimentacoes_delete", "movimentacoes_export",
  "catalogos_view", "catalogos_create", "catalogos_edit", "catalogos_delete",
  "relatorios_view", "relatorios_export",
  "ftp_view", "ftp_manage", "ftp_plan",
  "cardapios_view", "cardapios_manage",
  "ftp_referencias_view", "ftp_referencias_manage",
  "database_backup", "database_restore", "database_delete"
]);
export const PERMISSOES_PADRAO = Object.freeze(Object.fromEntries(CHAVES_PERMISSOES.map((chave) => [chave, false])));
export const CARGOS_PADRAO = Object.freeze([
  "Administrador",
  "Nutricionista",
  "Estoquista",
  "Cozinheiro",
  "Gestor",
  "Fornecedor"
]);
export const DIAS_ALERTA_VENCIMENTO = 30;
export const CATEGORIAS = ["Cereais e grãos", "Carnes e aves", "Peixes e frutos do mar", "Laticínios", "Hortifrúti", "Congelados", "Enlatados e conservas", "Temperos e condimentos", "Bebidas", "Outros"];
export const UNIDADES = ["kg", "g", "L", "mL", "un", "cx", "pct", "fardo", "lata", "dz"];
export const PAGINAS = Object.freeze(Object.fromEntries(ROTAS_SISTEMA.map((rota) => [rota.id, rota.titulo])));
