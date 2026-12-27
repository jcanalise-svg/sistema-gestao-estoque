/* Histórico, filtros e correção segura da movimentação mais recente de cada lote. */
import { listarMovimentacoes, listarLotes, registrarMovimentacao, atualizarMovimentacao, excluirMovimentacao } from "../models/lotes.js";
import { listarAlimentos } from "../models/alimentos.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { formatarQuantidade, formatarDataHora } from "../utils/formatacao.js";
import { dataParaInput, paraData } from "../utils/datas.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { dadosDoFormulario, formularioValido, definirCarregando } from "../views/formularios.js";
import { compararAlfabeticamente } from "../utils/ordenacao.js";
import { ordenarMovimentacoes } from "../utils/ordenacaoMovimentacoes.js";
import { temPermissao } from "../utils/permissoes.js";
import { gerarConteudoCsv } from "../utils/csv.js";

const ORDENACOES_MOVIMENTACOES = [
  ["data-recente", "Data / hora: mais recente primeiro"],
  ["data-antiga", "Data / hora: mais antiga primeiro"],
  ["tipo-az", "Tipo: A–Z"],
  ["tipo-za", "Tipo: Z–A"],
  ["alimento-az", "Alimento: A–Z"],
  ["alimento-za", "Alimento: Z–A"],
  ["saldo-depois-menor", "Saldo depois: menor primeiro"],
  ["saldo-depois-maior", "Saldo depois: maior primeiro"],
  ["responsavel-az", "Responsável: A–Z"],
  ["responsavel-za", "Responsável: Z–A"]
];
const ORDENACAO_PADRAO = "alimento-az";

export async function renderizar(container, contexto) {
  container.innerHTML = '<div class="page-loading">Carregando histórico...</div>';
  try {
    const [movimentos,lotes,alimentos]=await Promise.all([listarMovimentacoes(),listarLotes(),listarAlimentos()]);
    const mapaLotes=new Map(lotes.map(x=>[x.id,x])), mapaAlimentos=new Map(alimentos.map(x=>[x.id,x]));
    const podeCriar=temPermissao(contexto.perfil,"movimentacoes_create");
    const podeCriarLote=temPermissao(contexto.perfil,"estoque_lote_create");
    const podeEditar=temPermissao(contexto.perfil,"movimentacoes_edit");
    const podeExcluir=temPermissao(contexto.perfil,"movimentacoes_delete");
    const podeExportar=temPermissao(contexto.perfil,"movimentacoes_export");
    container.innerHTML=`<section class="page-toolbar"><div><h2>Movimentações do estoque</h2><p>Consulte o saldo total atual por produto e o histórico de movimentações.</p></div><div class="toolbar-actions">${podeCriarLote?'<button id="mov-entrada" class="button button-secondary">＋ Registrar saldo inicial</button>':""}${podeCriar?'<button id="mov-saida" class="button button-primary">− Registrar saída</button>':""}</div></section>
      <section class="panel"><div class="panel-heading"><div><h3>Saldo atual por produto</h3><p>Quantidade somada entre todos os lotes cadastrados de cada produto.</p></div></div><div id="resumo-saldo-produtos">${montarResumoEstoque(lotes, alimentos)}</div></section>
      <section class="flow-steps" aria-label="Fluxo do estoque"><article><strong>1. Conferência</strong><span>Registre a nota e confirme o que foi aceito antes de adicionar ao estoque.</span></article><article><strong>2. Saída</strong><span>Escolha o lote e informe quanto foi usado ou entregue. O saldo é atualizado automaticamente.</span></article><article><strong>3. Histórico</strong><span>Confira entradas e saídas por alimento, tipo e período; exporte o resultado filtrado.</span></article></section>
      <section class="panel"><div class="filter-row filter-wrap"><div class="filter-date"><label for="mov-inicio">De</label><input type="date" id="mov-inicio"></div><div class="filter-date"><label for="mov-fim">Até</label><input type="date" id="mov-fim"></div><div class="filter-date"><label for="mov-tipo">Tipo</label><select id="mov-tipo"><option value="">Todas</option><option value="ajuste">Ajustes</option><option value="entrada">Entradas</option><option value="saida">Saídas</option></select></div><div class="filter-date"><label for="mov-alimento">Alimento</label><select id="mov-alimento"><option value="">Todos</option>${alimentos.map(a=>`<option value="${escaparHtml(a.id)}">${escaparHtml(a.nome)}</option>`).join("")}</select></div><div class="filter-date"><label for="mov-ordenar">Ordenar por</label><select id="mov-ordenar">${ORDENACOES_MOVIMENTACOES.map(([valor, rotulo]) => `<option value="${valor}" ${valor === ORDENACAO_PADRAO ? "selected" : ""}>${rotulo}</option>`).join("")}</select></div><button class="button button-secondary" id="limpar-filtro">Limpar</button>${podeExportar?'<button class="button button-secondary" id="exportar-mov">Exportar CSV</button>':""}</div><div id="tabela-movimentacoes"></div></section>`;
    const byId=id=>container.querySelector(`#${id}`);
    byId("mov-entrada")?.addEventListener("click",()=>document.querySelector('[data-page="estoque-por-lote"]')?.click());
    byId("mov-saida")?.addEventListener("click",()=>abrirSaida());
    function abrirSaida(){
      const disponiveis=lotes.filter(l=>Number(l.quantidade||0)>0);
      if(!disponiveis.length){mostrarToast("Não há lotes com saldo para registrar uma saída.","erro");return;}
      const opcoes=[...disponiveis].sort((a,b)=>compararAlfabeticamente(mapaAlimentos.get(a.alimentoId)?.nome, mapaAlimentos.get(b.alimentoId)?.nome)||compararAlfabeticamente(a.lote,b.lote)).map(l=>`<option value="${escaparHtml(l.id)}" data-saldo="${Number(l.quantidade)}">${escaparHtml(mapaAlimentos.get(l.alimentoId)?.nome||"Alimento")} · lote ${escaparHtml(l.lote||"não identificado")} · saldo ${formatarQuantidade(l.quantidade)} ${escaparHtml(mapaAlimentos.get(l.alimentoId)?.unidade||"")}</option>`).join("");
      abrirModal("Registrar saída",`<form id="form-saida-historico" class="form-stack"><p class="info-note">Selecione o lote usado. O app descontará a quantidade do saldo e registrará a saída no histórico.</p><label for="saida-lote">Alimento e lote *</label><select id="saida-lote" name="loteId" required><option value="">Selecione</option>${opcoes}</select><label for="saida-quantidade">Quantidade retirada *</label><input id="saida-quantidade" name="quantidade" type="number" min="0.001" step="0.001" data-numeric-positive required><label for="saida-observacao">Observação (opcional)</label><textarea id="saida-observacao" name="observacao" maxlength="300" rows="2"></textarea><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-saida">Cancelar</button><button class="button button-primary" type="submit">Confirmar saída</button></div></form>`);
      const form=document.getElementById("form-saida-historico"), select=form.querySelector("#saida-lote"), input=form.querySelector("#saida-quantidade");
      select.onchange=()=>{const saldo=Number(select.selectedOptions[0]?.dataset.saldo||0);input.max=String(saldo);input.placeholder=`Até ${formatarQuantidade(saldo)}`;};
      form.querySelector("#cancelar-saida").onclick=fecharModal;
      form.onsubmit=async(evento)=>{evento.preventDefault();if(!formularioValido(form))return;const dados=dadosDoFormulario(form),botao=form.querySelector('[type="submit"]');if(Number(dados.quantidade)>Number(input.max)){mostrarToast("A quantidade retirada não pode superar o saldo do lote.","erro");return;}definirCarregando(botao,true);try{await registrarMovimentacao({...dados,tipo:"saida"},contexto.usuario);fecharModal();mostrarToast("Saída registrada e saldo atualizado.");await renderizar(container,contexto);}catch(erro){mostrarToast(erro.message,"erro");}finally{definirCarregando(botao,false);}};
    }
    const filtrados=()=>{const inicio=byId("mov-inicio").value,fim=byId("mov-fim").value,tipo=byId("mov-tipo").value,alimento=byId("mov-alimento").value;return movimentos.filter(i=>{const d=paraData(i.createdAt);if(!d)return false;const dia=dataParaInput(d);return(!inicio||dia>=inicio)&&(!fim||dia<=fim)&&(!tipo||i.tipo===tipo)&&(!alimento||i.alimentoId===alimento);});};
    const render=()=>{const lista=filtrados();const criterio=byId("mov-ordenar").value;byId("tabela-movimentacoes").innerHTML=montarTabela(lista,mapaLotes,mapaAlimentos,podeEditar,podeExcluir,criterio);ligarAcoes();ligarOrdenacaoTipo();};
    function ligarOrdenacaoTipo(){const botao=byId("ordenar-tipo-cabecalho");if(!botao)return;botao.onclick=()=>{const seletor=byId("mov-ordenar");seletor.value=seletor.value==="tipo-az"?"tipo-za":"tipo-az";render();};}
    function ligarAcoes(){if(podeEditar)container.querySelectorAll("[data-edit-mov]").forEach(b=>b.onclick=()=>editar(movimentos.find(i=>i.id===b.dataset.editMov)));if(podeExcluir)container.querySelectorAll("[data-delete-mov]").forEach(b=>b.onclick=async()=>{const item=movimentos.find(i=>i.id===b.dataset.deleteMov);if(!item||!confirm("Excluir esta movimentação e restaurar o saldo anterior do lote?"))return;try{await excluirMovimentacao(item.id,contexto.usuario);mostrarToast("Movimentação removida e saldo restaurado.");await renderizar(container,contexto);}catch(e){mostrarToast(e.message,"erro");}});}
    function editar(item){if(!temPermissao(contexto.perfil,"movimentacoes_edit"))return mostrarToast("Você não tem permissão para alterar movimentações.","erro");if(!item||item.origem==="saldo inicial")return mostrarToast("O saldo inicial não pode ser alterado nesta tela.","erro");abrirModal("Alterar movimentação",`<form id="form-edita-mov" class="form-stack"><p class="info-note">Só é possível alterar a movimentação mais recente do lote. A correção ajusta o saldo automaticamente.</p><label>Alimento</label><input disabled value="${escaparHtml(mapaAlimentos.get(item.alimentoId)?.nome||"Alimento removido")}"><label>Quantidade ${item.tipo==="ajuste"?"(novo saldo)":"movimentada"}</label><input name="quantidade" type="number" min="${item.tipo==="ajuste"?"0":"0.001"}" step="0.001" required value="${item.tipo==="ajuste"?item.quantidadeInformada:item.quantidade}"><label>Observação</label><textarea name="observacao" maxlength="300">${escaparHtml(item.observacao||"")}</textarea><div class="modal-actions"><button type="button" id="cancel-edita" class="button button-secondary">Cancelar</button><button class="button button-primary">Salvar</button></div></form>`);const f=document.getElementById("form-edita-mov");f.querySelector("#cancel-edita").onclick=fecharModal;f.onsubmit=async ev=>{ev.preventDefault();try{await atualizarMovimentacao(item.id,f.elements.quantidade.value,f.elements.observacao.value,contexto.usuario);fecharModal();mostrarToast("Movimentação atualizada e saldo recalculado.");await renderizar(container,contexto);}catch(e){mostrarToast(e.message,"erro");}};}
    ["mov-inicio","mov-fim","mov-tipo","mov-alimento","mov-ordenar"].forEach(id=>byId(id).addEventListener("change",render));
    byId("limpar-filtro").onclick=()=>{["mov-inicio","mov-fim","mov-tipo","mov-alimento"].forEach(id=>byId(id).value="");render();};
    byId("exportar-mov")?.addEventListener("click",()=>{if(temPermissao(contexto.perfil,"movimentacoes_export"))exportarCSV(filtrados(),mapaLotes,mapaAlimentos,byId("mov-ordenar").value);});
    render();
  }catch(erro){container.innerHTML=`<div class="error-state"><h3>Erro ao carregar movimentações</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-retry>Tentar novamente</button></div>`;container.querySelector("[data-retry]")?.addEventListener("click",()=>renderizar(container,contexto));}
}
function montarResumoEstoque(lotes, alimentos) {
  const totais = new Map();
  for (const lote of lotes) {
    const atual = totais.get(lote.alimentoId) || { quantidade: 0, lotes: 0 };
    atual.quantidade += Number(lote.quantidade || 0);
    atual.lotes += 1;
    totais.set(lote.alimentoId, atual);
  }
  const itens = alimentos
    .filter((alimento) => totais.has(alimento.id))
    .sort((a, b) => compararAlfabeticamente(a.nome, b.nome));
  if (!itens.length) return '<div class="empty-state"><span>▤</span><p>Nenhum produto com lote cadastrado.</p></div>';
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Produto</th><th>Lotes</th><th>Saldo total no estoque</th></tr></thead><tbody>${itens.map((alimento) => {
    const total = totais.get(alimento.id);
    return `<tr><td><strong>${escaparHtml(alimento.nome)}</strong></td><td>${total.lotes}</td><td><strong>${formatarQuantidade(total.quantidade)} ${escaparHtml(alimento.unidade || "")}</strong></td></tr>`;
  }).join("")}</tbody></table></div>`;
}
function montarTabela(movimentos,lotes,alimentos,podeEditar,podeExcluir,criterio){if(!movimentos.length)return '<div class="empty-state"><span>↕</span><p>Nenhuma movimentação com esses filtros.</p></div>';const temAcoes=podeEditar||podeExcluir;const rows=ordenarMovimentacoes(movimentos,criterio,item=>alimentos.get(item.alimentoId)?.nome).map(item=>{const lote=lotes.get(item.loteId),alimento=alimentos.get(item.alimentoId),rotulo=item.tipo==="entrada"?"Entrada":item.tipo==="saida"?"Saída":"Ajuste";const pode=item.origem!=="saldo inicial"&&!item.notaId;return `<tr><td>${formatarDataHora(item.createdAt)}</td><td><span class="movement-type movement-${item.tipo}">${rotulo}</span></td><td>${escaparHtml(alimento?.nome||"Alimento removido")}<small class="cell-subtitle">Lote ${escaparHtml(lote?.lote||"—")}</small></td><td>${formatarQuantidade(item.quantidade)}</td><td>${formatarQuantidade(item.quantidadeAntes)} → ${formatarQuantidade(item.quantidadeDepois)}</td><td>${escaparHtml(item.responsavelNome||"—")}</td><td>${escaparHtml(item.observacao||item.origem||"—")}</td>${temAcoes?`<td>${pode?`<div class="table-actions">${podeEditar?`<button class="button button-small button-secondary" data-edit-mov="${escaparHtml(item.id)}">Alterar</button>`:""}${podeExcluir?`<button class="button button-small button-danger-ghost" data-delete-mov="${escaparHtml(item.id)}">Excluir</button>`:""}</div>`:"—"}</td>`:""}</tr>`;});const tipoAtivo=criterio==="tipo-az"||criterio==="tipo-za";const direcao=criterio==="tipo-za"?"descending":"ascending";const indicador=!tipoAtivo?"↕":direcao==="ascending"?"↑":"↓";const proximaDirecao=criterio==="tipo-az"?"Z a A":"A a Z";return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Data / hora</th><th scope="col" aria-sort="${tipoAtivo?direcao:"none"}"><button type="button" id="ordenar-tipo-cabecalho" class="table-sort-button" aria-label="Ordenar tipo ${proximaDirecao}">Tipo <span aria-hidden="true">${indicador}</span></button></th><th>Alimento / lote</th><th>Movimentado</th><th>Saldo antes → depois</th><th>Responsável</th><th>Observação</th>${temAcoes?"<th>Ações</th>":""}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;}
function exportarCSV(movimentos,lotes,alimentos,criterio){const linhas=[["Data","Tipo","Alimento","Lote","Quantidade movimentada","Saldo anterior","Saldo posterior","Responsável","Observação"]];ordenarMovimentacoes(movimentos,criterio,item=>alimentos.get(item.alimentoId)?.nome).forEach(i=>linhas.push([formatarDataHora(i.createdAt),i.tipo,alimentos.get(i.alimentoId)?.nome||"",lotes.get(i.loteId)?.lote||"",i.quantidade,i.quantidadeAntes,i.quantidadeDepois,i.responsavelNome||"",i.observacao||i.origem||""]));baixarCSV("movimentacoes-uan.csv",linhas);}
function baixarCSV(nome,linhas){const conteudo=gerarConteudoCsv(linhas);const url=URL.createObjectURL(new Blob([conteudo],{type:"text/csv;charset=utf-8"}));const link=document.createElement("a");link.href=url;link.download=nome;link.click();URL.revokeObjectURL(url);}
