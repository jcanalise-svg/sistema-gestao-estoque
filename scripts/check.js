/* Verificação estática sem dependências: sintaxe JS, imports relativos e regras puras de saldo. */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const jsDir = join(root, "js");
const arquivos = [...listar(jsDir).filter((arquivo) => arquivo.endsWith(".js")), join(root, "seed.js")];
let falhas = 0;
for (const arquivo of arquivos) {
  const resultado = spawnSync(process.execPath, ["--check", arquivo], { encoding: "utf8" });
  if (resultado.status !== 0) {
    falhas += 1;
    process.stderr.write(`ERRO DE SINTAXE: ${arquivo}\n${resultado.stderr}\n`);
  }
  const codigo = readFileSync(arquivo, "utf8");
  for (const correspondencia of codigo.matchAll(/from\s+["\'](\.{1,2}\/[^"\']+)["\']|import\(["\'](\.{1,2}\/[^"\']+)["\']\)/g)) {
    const relativo = correspondencia[1] || correspondencia[2];
    if (!resolve(dirname(arquivo), relativo).startsWith(root) || !existe(resolve(dirname(arquivo), relativo))) {
      falhas += 1;
      process.stderr.write(`IMPORT RELATIVO NÃO ENCONTRADO: ${arquivo} -> ${relativo}\n`);
    }
  }
}

const { calcularNovoSaldo } = await import(pathToFileURL(join(jsDir, "utils/estoque.js")));
const { paraData, formatarData } = await import(pathToFileURL(join(jsDir, "utils/datas.js")));
const { dataValida } = await import(pathToFileURL(join(jsDir, "utils/validacao.js")));
const { mensagemErroFirebase } = await import(pathToFileURL(join(jsDir, "utils/erros.js")));
const { AVATARES, obterAvatarLocal, salvarAvatarLocal } = await import(pathToFileURL(join(jsDir, "utils/avatars.js")));
const { podeGerenciarCatalogos, permissoesPadraoPorCargo, permissoesEfetivas, temPermissao } = await import(pathToFileURL(join(jsDir, "utils/permissoes.js")));
const { CHAVES_PERMISSOES } = await import(pathToFileURL(join(jsDir, "config.js")));
const { ordenarAlfabeticamente } = await import(pathToFileURL(join(jsDir, "utils/ordenacao.js")));
const { ordenarLotes } = await import(pathToFileURL(join(jsDir, "utils/ordenacaoLotes.js")));
const { ordenarMovimentacoes } = await import(pathToFileURL(join(jsDir, "utils/ordenacaoMovimentacoes.js")));
const { normalizarItensNota, calcularConferencia } = await import(pathToFileURL(join(jsDir, "utils/conferencia.js")));
const { gerarConteudoCsv } = await import(pathToFileURL(join(jsDir, "utils/csv.js")));
const { fatorCorrecao, converterUnidade, calcularFicha, calcularPlanejamento } = await import(pathToFileURL(join(jsDir, "utils/fichasTecnicas.js")));

if (normalizarItensNota([]).length !== 0) {
  falhas += 1;
  process.stderr.write("FALHA: nota sem itens não foi aceita.\n");
}
const notaTeste = {
  id: "nota-teste",
  status: "aguardando",
  itens: normalizarItensNota([{ alimentoId: "arroz", alimentoNome: "Arroz", quantidadePrevista: 10 }])
};
const usuarioTeste = { uid: "usuario-teste", nome: "Usuário teste" };
const conferenciaCompleta = calcularConferencia(notaTeste, [{
  itemId: "0", alimentoId: "arroz", quantidadeRecebida: 10, quantidadeAceita: 10
}], "", usuarioTeste, "2026-01-01T10:00:00.000Z");
if (conferenciaCompleta.status !== "concluida" || conferenciaCompleta.itens[0].quantidadeAceita !== 10) {
  falhas += 1;
  process.stderr.write("FALHA: conferência completa não concluiu a nota ou atualizou a quantidade aceita.\n");
}
const conferenciaParcial = calcularConferencia(notaTeste, [{
  itemId: "0", alimentoId: "arroz", quantidadeRecebida: 4, quantidadeAceita: 3, observacao: "Uma unidade danificada"
}], "", usuarioTeste, "2026-01-01T10:00:00.000Z");
if (conferenciaParcial.status !== "parcial" || conferenciaParcial.itens[0].quantidadeRecebida !== 4
  || conferenciaParcial.itens[0].quantidadeAceita !== 3) {
  falhas += 1;
  process.stderr.write("FALHA: entrega parcial não preservou recebido e aceito separadamente.\n");
}
const conferenciaExcedente = calcularConferencia(notaTeste, [{
  itemId: "0", alimentoId: "arroz", quantidadeRecebida: 12, quantidadeAceita: 12, observacao: "Excedente autorizado"
}], "", usuarioTeste, "2026-01-01T10:00:00.000Z");
if (conferenciaExcedente.status !== "concluida" || conferenciaExcedente.itens[0].quantidadeAceita !== 12) {
  falhas += 1;
  process.stderr.write("FALHA: excedente autorizado não foi registrado na quantidade aceita.\n");
}
for (const [nome, linhas] of [
  ["quantidade aceita superior à recebida", [{ itemId: "0", alimentoId: "arroz", quantidadeRecebida: 2, quantidadeAceita: 3, observacao: "Motivo" }]],
  ["divergência sem motivo", [{ itemId: "0", alimentoId: "arroz", quantidadeRecebida: 4, quantidadeAceita: 4 }]],
  ["item repetido", [{ itemId: "0", alimentoId: "arroz", quantidadeRecebida: 5, quantidadeAceita: 5 }, { itemId: "0", alimentoId: "arroz", quantidadeRecebida: 5, quantidadeAceita: 5 }]]
]) {
  try {
    calcularConferencia(notaTeste, linhas, "", usuarioTeste);
    falhas += 1;
    process.stderr.write(`FALHA: a conferência aceitou ${nome}.\n`);
  } catch { /* Entrada inválida deve ser bloqueada. */ }
}
try {
  calcularConferencia({ status: "aguardando", itens: [] }, [], "", usuarioTeste);
  falhas += 1;
  process.stderr.write("FALHA: a conferência aceitou nota sem itens.\n");
} catch { /* Nota sem itens não pode ser conferida. */ }

const html = readFileSync(join(root, "index.html"), "utf8");
const permissoesHtml = [...html.matchAll(/data-permission="([^"]+)"/g)].map((item) => item[1]);
if (permissoesHtml.some((chave) => !CHAVES_PERMISSOES.includes(chave)) || /data-role=|data-admin(?:\s|>)/.test(html)) {
  falhas += 1;
  process.stderr.write("FALHA: a navegação contém permissões antigas ou chaves não cadastradas.\n");
}
const idsHtml = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map((item) => item[1]));
const idsCriadosPelasTelas = new Set([
  "form-alimento", "form-funcionario", "form-lote", "form-movimentacao", "form-dev",
  "form-edita-lote", "form-edita-mov", "form-troca-senha", "form-saida-historico", "fechar-detalhes",
  "form-perfil-pessoal", "profile-avatar-frame", "open-profile-notes", "annotation-list", "form-anotacao",
  "form-nota-entrada", "form-conferencia-entrada", "form-encerrar-nota", "fechar-detalhe-nota",
  "form-importar-estoque", "arquivo-importar-estoque", "categoria-importar-estoque", "resultado-importar-estoque",
  "cancelar-importar-estoque", "analisar-importar-estoque", "confirmar-importar-estoque",
  "arquivo-importar-catalogo", "categoria-padrao-catalogo", "resultado-importar-catalogo",
  "analisar-importar-catalogo", "confirmar-importar-catalogo", "cancelar-importar-catalogo",
  "form-ftp", "fechar-ftp-detalhe", "imprimir-ficha", "form-planejar-ftp", "form-confirmar-producao", "fechar-detalhe-producao",
  "form-cardapio", "admin-logo-file", "admin-logo-upload", "admin-logo-remove",
  "form-confirmar-backup", "form-apagar-banco", "form-restaurar-banco",
  "form-editar-unidade", "form-entrada-lote", "form-referencia-ftp", "arquivo-referencias-ftp",
  "resultado-referencias-ftp", "analisar-referencias-ftp", "confirmar-referencias-ftp",
  "atualizar-referencias-existentes", "cancelar-importar-referencias", "fechar-composicao-taco",
  "form-associar-taco", "arquivo-taco", "previa-taco", "analisar-taco", "confirmar-taco", "cancelar-importacao-taco"
]);
for (const arquivo of arquivos) {
  const codigo = readFileSync(arquivo, "utf8");
  for (const [, id] of codigo.matchAll(/getElementById\(["\']([^"\']+)["\']\)/g)) {
    if (!idsHtml.has(id) && !idsCriadosPelasTelas.has(id)) {
      falhas += 1;
      process.stderr.write(`ID HTML NÃO ENCONTRADO: ${arquivo} -> ${id}\n`);
    }
  }
}
const testes = [
  ["entrada", () => calcularNovoSaldo(10, "entrada", 3), 13],
  ["saída", () => calcularNovoSaldo(10, "saida", 4), 6],
  ["ajuste", () => calcularNovoSaldo(10, "ajuste", 2), 2],
  ["ajuste zero", () => calcularNovoSaldo(10, "ajuste", 0), 0]
];
for (const [nome, executar, esperado] of testes) {
  try { const obtido = executar(); if (obtido !== esperado) throw new Error(`Esperado ${esperado}, obtido ${obtido}`); }
  catch (erro) { falhas += 1; process.stderr.write(`FALHA NO TESTE ${nome}: ${erro.message}\n`); }
}
try { calcularNovoSaldo(2, "saida", 3); falhas += 1; process.stderr.write("FALHA: saída acima do saldo não foi bloqueada.\n"); }
catch { /* Esperado: saída acima do saldo deve falhar. */ }
try { calcularNovoSaldo(2, "ajuste", -1); falhas += 1; process.stderr.write("FALHA: ajuste negativo não foi bloqueado.\n"); }
catch { /* Esperado: ajuste negativo deve falhar. */ }
const dataTeste = paraData("2026-11-26");
if (!dataTeste || formatarData(dataTeste) !== "26/11/2026") { falhas += 1; process.stderr.write("FALHA: data local foi formatada incorretamente.\n"); }
if (!dataValida("2026-11-26") || dataValida("2026-02-30")) { falhas += 1; process.stderr.write("FALHA: validação de data não rejeitou a data impossível.\n"); }
if (mensagemErroFirebase({ code: "firestore/unknown", message: "Unknown error" }) !== "Não foi possível concluir a operação. Tente novamente.") {
  falhas += 1;
  process.stderr.write("FALHA: erro desconhecido do Firebase não foi apresentado em português.\n");
}
const csvTeste = gerarConteudoCsv([["=1+1", "+SUM(A1:A2)", "-cmd", "@SUM(A1:A2)", " texto", 'a"b', -7]]);
if (csvTeste !== '\uFEFF"\'=1+1";"\'+SUM(A1:A2)";"\'-cmd";"\'@SUM(A1:A2)";" texto";"a""b";"-7"') {
  falhas += 1;
  process.stderr.write("FALHA: a exportação CSV não neutralizou fórmulas ou alterou valores legítimos.\n");
}
const armazenamentoOriginal = globalThis.localStorage;
const dadosAvatarLocal = new Map();
globalThis.localStorage = {
  getItem: (chave) => dadosAvatarLocal.get(chave) || null,
  setItem: (chave, valor) => dadosAvatarLocal.set(chave, String(valor))
};
try {
  salvarAvatarLocal("usuario-teste-1", "fornecedor");
  if (AVATARES.length !== 6 || obterAvatarLocal("usuario-teste-1").id !== "fornecedor") {
    falhas += 1;
    process.stderr.write("FALHA: a seleção local dos seis avatares não foi salva.\n");
  }
  if (obterAvatarLocal("usuario-teste-2").id !== AVATARES[0].id || dadosAvatarLocal.size !== 1) {
    falhas += 1;
    process.stderr.write("FALHA: a seleção do avatar não ficou restrita ao usuário local.\n");
  }
} finally {
  if (armazenamentoOriginal === undefined) delete globalThis.localStorage;
  else globalThis.localStorage = armazenamentoOriginal;
}
try {
  if (fatorCorrecao(200, 160) !== 1.25 || converterUnidade(1.5, "kg", "g") !== 1500) throw new Error("FC ou conversão de unidades incorretos.");
  const fichaCalculo = calcularFicha({
    ingredientes: [{ alimentoId: "arroz", unidade: "g", pesoBruto: 200, pesoLiquido: 160, unidadePreco: "kg", precoUnitario: 10 }],
    porcoesPlanejadas: 10, pesoPorcao: 100, pesoUnidade: "g", rendimentoFinal: 400, rendimentoUnidade: "g"
  });
  if (fichaCalculo.ingredientes[0].fatorCorrecao !== 1.25 || fichaCalculo.custoTotal !== 2
    || fichaCalculo.numeroPorcoes !== 4 || fichaCalculo.custoPorPorcao !== 0.5 || fichaCalculo.custoPorKgLitro !== 5) throw new Error("Cálculos de custo pelo PB, rendimento, porções ou FC incorretos.");
  const plano = calcularPlanejamento({ id: "ficha", nome: "Teste", porcoesPlanejadas: 10,
    ingredientes: [{ alimentoId: "arroz", unidade: "g", pesoBruto: 200 }] }, 20,
  [{ alimentoId: "arroz", quantidade: 0.25 }], [{ id: "arroz", nome: "Arroz", unidade: "kg" }]);
  if (Math.abs(plano.ingredientes[0].necessario - 0.4) > 1e-9 || Math.abs(plano.ingredientes[0].adquirir - 0.15) > 1e-9) throw new Error("Previsão de necessidade e compra incorreta.");
  try { fatorCorrecao(100, 0); throw new Error("FC aceitou divisão por zero."); } catch (erro) { if (erro.message === "FC aceitou divisão por zero.") throw erro; }
} catch (erro) {
  falhas += 1;
  process.stderr.write(`FALHA NOS CÁLCULOS DA FTP: ${erro.message}\n`);
}
const perfisCatalogo = [
  ["nutricionista aprovado", { role: "funcionario", status: "aprovado", cargo: "Nutricionista" }, true],
  ["nutricionista pendente", { role: "funcionario", status: "pendente", cargo: "Nutricionista" }, false],
  ["outro cargo", { role: "funcionario", status: "aprovado", cargo: "Professor" }, false],
  ["chefe", { role: "chefe", status: "aprovado", cargo: "" }, true]
];
const permissoesEstoquista = permissoesPadraoPorCargo("Estoquista");
const perfilEstoquista = { role: "funcionario", status: "aprovado", cargo: "Estoquista", permissions: permissoesEstoquista };
const perfilNutricionista = { role: "funcionario", status: "aprovado", cargo: "Nutricionista", permissions: permissoesPadraoPorCargo("Nutricionista") };
const perfilVisualizaConferencia = {
  role: "funcionario",
  status: "aprovado",
  cargo: "Personalizado",
  permissions: { ...permissoesPadraoPorCargo("Personalizado"), recebimentos_view: true }
};
const perfilLegado = { role: "funcionario", status: "aprovado", cargo: "Funcionário", permissions: { alimentos: true, estoque: false, movimentacoes: false, relatorios: false } };
const casosPermissao = [
  ["Estoquista consulta estoque", temPermissao(perfilEstoquista, "estoque_view"), true],
  ["Estoquista confere recebimento", temPermissao(perfilEstoquista, "recebimentos_conferir"), true],
  ["Visualizar conferência libera conferir produtos", temPermissao(perfilVisualizaConferencia, "recebimentos_conferir"), true],
  ["Visualizar conferência mantém criação de nota separada", temPermissao(perfilVisualizaConferencia, "recebimentos_create"), false],
  ["Visualizar conferência mantém encerramento de nota separado", temPermissao(perfilVisualizaConferencia, "recebimentos_encerrar"), false],
  ["Permissão efetiva de conferência acompanha acesso à tela", permissoesEfetivas(perfilVisualizaConferencia).recebimentos_conferir, true],
  ["Estoquista não movimenta estoque geral", temPermissao(perfilEstoquista, "movimentacoes_create"), false],
  ["Estoquista não edita alimentos", temPermissao(perfilEstoquista, "alimentos_edit"), false],
  ["Nutricionista mantém operações existentes sem acesso implícito a módulos especializados", CHAVES_PERMISSOES.every((chave) =>
    ["ftp_view", "ftp_manage", "ftp_plan", "ftp_referencias_view", "ftp_referencias_manage", "cardapios_view", "cardapios_manage", "database_backup", "database_restore", "database_delete"].includes(chave) ? !temPermissao(perfilNutricionista, chave) : temPermissao(perfilNutricionista, chave)), true],
  ["Gestor mantém acesso completo", CHAVES_PERMISSOES.every((chave) => temPermissao({ role: "chefe", status: "aprovado" }, chave)), true],
  ["Perfil legado mantém cadastro de alimentos", temPermissao(perfilLegado, "alimentos_create"), true],
  ["Perfil legado não ganha exclusão de alimentos", temPermissao(perfilLegado, "alimentos_delete"), false],
  ["Permissão granular personalizada não herda acesso ausente", temPermissao({ role: "funcionario", status: "aprovado", cargo: "Personalizado", permissions: { ...permissoesPadraoPorCargo("Personalizado"), alimentos_view: true } }, "alimentos_create"), false],
  ["Perfil pendente não usa permissões", temPermissao({ role: "funcionario", status: "pendente", permissions: permissoesPadraoPorCargo("Nutricionista") }, "alimentos_create"), false]
];
for (const [nome, obtido, esperado] of casosPermissao) {
  if (obtido !== esperado) {
    falhas += 1;
    process.stderr.write(`FALHA: ${nome}.\n`);
  }
}
if (Object.keys(permissoesEstoquista).length !== CHAVES_PERMISSOES.length
  || Object.keys(permissoesPadraoPorCargo("Nutricionista")).length !== CHAVES_PERMISSOES.length
  || Object.keys(permissoesEfetivas(perfilLegado)).length !== CHAVES_PERMISSOES.length) {
  falhas += 1;
  process.stderr.write("FALHA: os perfis não foram normalizados para o catálogo completo de permissões.\n");
}
const nomesDesordenados = ["item 10", "banana", "Água", "item 2"];
const nomesOrdenados = ordenarAlfabeticamente(nomesDesordenados);
if (nomesOrdenados.join("|") !== "Água|banana|item 2|item 10" || nomesDesordenados[0] !== "item 10") {
  falhas += 1;
  process.stderr.write("FALHA: ordenação alfabética em português ou preservação da lista original.\n");
}
const lotesTeste = [
  { id: "banana", alimentoId: "banana", fornecedor: "Zeta", lote: "L-10", validade: "2026-06-01", dataFabricacao: "2026-01-01", dataEntrada: "2026-03-04" },
  { id: "arroz", alimentoId: "arroz", fornecedor: "Acme", lote: "L-2", validade: "2026-12-01", dataFabricacao: "2025-01-01", dataEntrada: "2026-04-04" },
  { id: "maca", alimentoId: "maca", fornecedor: "", lote: "", validade: "", dataFabricacao: "", dataEntrada: "" }
];
const nomesLotes = { banana: "Banana", arroz: "Arroz", maca: "Maçã" };
const obterNomeLote = (lote) => nomesLotes[lote.alimentoId];
const testesOrdenacaoLotes = [
  ["alimento-fornecedor-az", ["arroz", "banana", "maca"]],
  ["alimento-fornecedor-za", ["maca", "banana", "arroz"]],
  ["fornecedor-az", ["arroz", "maca", "banana"]],
  ["lote-az", ["arroz", "banana", "maca"]],
  ["validade-distante", ["arroz", "banana", "maca"]],
  ["fabricacao-antiga", ["arroz", "banana", "maca"]],
  ["fabricacao-recente", ["banana", "arroz", "maca"]],
  ["entrada-recente", ["arroz", "banana", "maca"]]
];
for (const [criterio, esperado] of testesOrdenacaoLotes) {
  const obtido = ordenarLotes(lotesTeste, criterio, obterNomeLote).map((lote) => lote.id);
  if (obtido.join("|") !== esperado.join("|")) {
    falhas += 1;
    process.stderr.write(`FALHA: ordenação de lotes para ${criterio}: esperado ${esperado.join(", ")}, obtido ${obtido.join(", ")}.\n`);
  }
}
const movimentosTeste = [
  { id: "banana", alimentoId: "banana", tipo: "saida", createdAt: new Date("2026-03-03T10:00:00Z"), quantidadeDepois: 8, responsavelNome: "Zoe" },
  { id: "arroz", alimentoId: "arroz", tipo: "entrada", createdAt: new Date("2026-03-04T10:00:00Z"), quantidadeDepois: 15, responsavelNome: "Ana" },
  { id: "maca", alimentoId: "maca", tipo: "ajuste", createdAt: new Date("2026-02-01T10:00:00Z"), quantidadeDepois: 5, responsavelNome: "Lia" }
];
const nomesMovimentos = { banana: "Banana", arroz: "Arroz", maca: "Maçã" };
const obterNomeMovimento = (movimento) => nomesMovimentos[movimento.alimentoId];
const testesOrdenacaoMovimentacoes = [
  ["data-recente", ["arroz", "banana", "maca"]],
  ["data-antiga", ["maca", "banana", "arroz"]],
  ["tipo-az", ["maca", "arroz", "banana"]],
  ["tipo-za", ["banana", "arroz", "maca"]],
  ["alimento-az", ["arroz", "banana", "maca"]],
  ["alimento-za", ["maca", "banana", "arroz"]],
  ["saldo-depois-menor", ["maca", "banana", "arroz"]],
  ["saldo-depois-maior", ["arroz", "banana", "maca"]],
  ["responsavel-az", ["arroz", "maca", "banana"]],
  ["responsavel-za", ["banana", "maca", "arroz"]]
];
for (const [criterio, esperado] of testesOrdenacaoMovimentacoes) {
  const obtido = ordenarMovimentacoes(movimentosTeste, criterio, obterNomeMovimento).map((movimento) => movimento.id);
  if (obtido.join("|") !== esperado.join("|")) {
    falhas += 1;
    process.stderr.write(`FALHA: ordenação de movimentações para ${criterio}: esperado ${esperado.join(", ")}, obtido ${obtido.join(", ")}.\n`);
  }
}
for (const [nome, perfil, esperado] of perfisCatalogo) {
  if (podeGerenciarCatalogos(perfil) !== esperado) {
    falhas += 1;
    process.stderr.write(`FALHA: acesso a catálogos incorreto para ${nome}.\n`);
  }
}

console.log(`Arquivos JavaScript verificados: ${arquivos.length}`);
console.log("Referências de IDs estáticos/dinâmicos verificadas.");
console.log(`Testes de saldo: ${testes.length + 2}`);
console.log("Testes de data: 2");
console.log("Testes de avatar local: 2");
console.log("Testes de ordenação alfabética: 1");
console.log(`Testes de ordenação do estoque por lote: ${testesOrdenacaoLotes.length}`);
console.log(`Testes de ordenação de movimentações: ${testesOrdenacaoMovimentacoes.length}`);
console.log(`Testes de acesso a catálogos: ${perfisCatalogo.length}`);
console.log(`Testes de permissões por cargo e compatibilidade: ${casosPermissao.length + 1}`);
console.log("Testes de conferência de recebimento: 6");
if (falhas) { console.error(`Verificação concluída com ${falhas} falha(s).`); process.exit(1); }
console.log("Verificação concluída sem falhas.");

function listar(diretorio) {
  return readdirSync(diretorio).flatMap((nome) => {
    const caminho = join(diretorio, nome);
    return statSync(caminho).isDirectory() ? listar(caminho) : [caminho];
  });
}
function existe(caminho) {
  try { return statSync(caminho).isFile(); } catch { return false; }
}
