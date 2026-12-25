/* Indicadores operacionais da UAN; não exibe quantidade total em estoque. */
import { listarAlimentos } from "../models/alimentos.js";
import { listarLotes } from "../models/lotes.js";
import { DIAS_ALERTA_VENCIMENTO } from "../config.js";
import { diasAte, formatarData } from "../utils/datas.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { formatarQuantidade } from "../utils/formatacao.js";
import { mostrarToast } from "../views/toast.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { compararAlfabeticamente, ordenarAlfabeticamente } from "../utils/ordenacao.js";

export async function renderizar(container) {
  container.innerHTML = '<div class="page-loading">Carregando indicadores...</div>';
  try {
    const [alimentos, lotes] = await Promise.all([listarAlimentos(), listarLotes()]);
    const vencidos = lotes.filter((lote) => Number(lote.quantidade || 0) > 0 && diasAte(lote.validade) < 0);
    const aVencer = lotes.filter((lote) => { const dias = diasAte(lote.validade); return Number(lote.quantidade || 0) > 0 && dias >= 0 && dias <= DIAS_ALERTA_VENCIMENTO; });
    const saldoPorAlimento = new Map();
    lotes.forEach((lote) => saldoPorAlimento.set(lote.alimentoId, (saldoPorAlimento.get(lote.alimentoId) || 0) + Number(lote.quantidade || 0)));
    const estoqueBaixo = alimentos.filter((alimento) => (saldoPorAlimento.get(alimento.id) || 0) <= Number(alimento.estoqueMinimo || 0));
    const cards = [
      ["Alimentos cadastrados", alimentos.length, "Referências ativas", "green", "alimentos"],
      ["Lotes a vencer", aVencer.length, `Próximos ${DIAS_ALERTA_VENCIMENTO} dias`, "orange", "vencer"],
      ["Lotes vencidos", vencidos.length, "Exigem conferência imediata", "red", "vencidos"],
      ["Estoque baixo", estoqueBaixo.length, "No limite ou abaixo do mínimo", "blue", "baixo"]
    ].sort((a, b) => compararAlfabeticamente(a[0], b[0]));
    const vencimentoRows = [...vencidos, ...aVencer]
      .sort((a, b) => String(a.validade).localeCompare(String(b.validade)))
      .slice(0, 6)
      .sort((a, b) => compararAlfabeticamente(alimentos.find((item) => item.id === a.alimentoId)?.nome, alimentos.find((item) => item.id === b.alimentoId)?.nome) || compararAlfabeticamente(a.lote, b.lote))
      .map((lote) => {
      const alimento = alimentos.find((item) => item.id === lote.alimentoId);
      const dias = diasAte(lote.validade);
      const classe = dias < 0 ? "status-expired" : "status-warning";
      const rotulo = dias < 0 ? `Vencido há ${Math.abs(dias)} dia(s)` : dias === 0 ? "Vence hoje" : `${dias} dia(s)`;
      return `<tr><td>${escaparHtml(alimento?.nome || "Alimento removido")}</td><td>${escaparHtml(lote.lote)}</td><td>${formatarData(lote.validade)}</td><td><span class="status-pill ${classe}">${rotulo}</span></td></tr>`;
    });
    const baixoRows = ordenarAlfabeticamente(estoqueBaixo, (alimento) => alimento.nome).slice(0, 6).map((alimento) => `<tr><td>${escaparHtml(alimento.nome)}</td><td>${formatarQuantidade(saldoPorAlimento.get(alimento.id) || 0)} ${escaparHtml(alimento.unidade)}</td><td>${formatarQuantidade(alimento.estoqueMinimo)} ${escaparHtml(alimento.unidade)}</td></tr>`);
    container.innerHTML = `
      <section class="welcome-row"><div><h2>Resumo da operação</h2><p>Veja os pontos que precisam de atenção no estoque.</p></div><span class="date-chip">${new Intl.DateTimeFormat("pt-BR", { dateStyle: "full" }).format(new Date())}</span></section>
      <section class="metric-grid">${cards.map(([titulo, valor, detalhe, cor, chave]) => `<button type="button" class="metric-card metric-${cor} metric-clickable" data-detail="${chave}" aria-label="Ver detalhes: ${titulo}"><span class="metric-title">${titulo}</span><strong>${valor}</strong><small>${detalhe} · Ver detalhes</small></button>`).join("")}</section>
      <section class="dashboard-grid">
        <article class="panel"><div class="panel-heading"><div><h3>Validade em atenção</h3><p>Lotes vencidos ou próximos do vencimento</p></div><button class="text-button" data-go="estoque-por-lote">Ver lotes</button></div>${renderTable(["Alimento", "Lote", "Validade", "Situação"], vencimentoRows, "Nenhum lote em alerta.")}</article>
        <article class="panel"><div class="panel-heading"><div><h3>Estoque baixo</h3><p>Saldo igual ou inferior ao mínimo</p></div><button class="text-button" data-go="alimentos">Ver alimentos</button></div>${renderTable(["Alimento", "Saldo", "Mínimo"], baixoRows, "Nenhum alimento abaixo do mínimo.")}</article>
      </section>`;
    container.querySelectorAll("[data-go]").forEach((botao) => botao.addEventListener("click", () => document.querySelector(`[data-page="${botao.dataset.go}"]`)?.click()));
    container.querySelectorAll("[data-detail]").forEach((botao)=>botao.addEventListener("click",()=>{
      const chave=botao.dataset.detail;let titulo="",headers=[],rows=[];
      if(chave==="alimentos"){titulo="Alimentos cadastrados";headers=["Alimento","Categoria","Unidade","Mínimo"];rows=ordenarAlfabeticamente(alimentos,a=>a.nome).map(a=>[a.nome,a.categoria,a.unidade,`${formatarQuantidade(a.estoqueMinimo)} ${a.unidade}`]);}
      else if(chave==="baixo"){titulo="Alimentos com estoque baixo";headers=["Alimento","Categoria","Saldo","Mínimo"];rows=ordenarAlfabeticamente(estoqueBaixo,a=>a.nome).map(a=>[a.nome,a.categoria,`${formatarQuantidade(saldoPorAlimento.get(a.id)||0)} ${a.unidade}`,`${formatarQuantidade(a.estoqueMinimo)} ${a.unidade}`]);}
      else {const lista=chave==="vencer"?aVencer:vencidos;titulo=chave==="vencer"?"Lotes a vencer":"Lotes vencidos";headers=["Alimento","Lote","Validade","Saldo","Situação"];rows=[...lista].sort((a,b)=>compararAlfabeticamente(alimentos.find(x=>x.id===a.alimentoId)?.nome,alimentos.find(x=>x.id===b.alimentoId)?.nome)||compararAlfabeticamente(a.lote,b.lote)).map(l=>[alimentos.find(a=>a.id===l.alimentoId)?.nome||"Alimento removido",l.lote||"Não informado",formatarData(l.validade),`${formatarQuantidade(l.quantidade)} ${alimentos.find(a=>a.id===l.alimentoId)?.unidade||""}`,diasAte(l.validade)<0?`Vencido há ${Math.abs(diasAte(l.validade))} dia(s)`:diasAte(l.validade)===0?"Vence hoje":`Vence em ${diasAte(l.validade)} dia(s)`]);}
      abrirModal(titulo,`${rows.length?`<div class="table-wrap"><table class="data-table"><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${escaparHtml(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`:'<div class="empty-state"><p>Nenhum registro para exibir.</p></div>'}<div class="modal-actions"><button class="button button-secondary" id="fechar-detalhes">Fechar</button></div>`);document.getElementById("fechar-detalhes")?.addEventListener("click",fecharModal);
    }));
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Não foi possível carregar a visão geral</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-retry> Tentar novamente </button></div>`;
    container.querySelector("[data-retry]")?.addEventListener("click", () => renderizar(container).catch((erroTela) => mostrarToast(erroTela.message, "erro")));
  }
}

function renderTable(headers, rows, empty) {
  if (!rows.length) return `<div class="empty-state compact"><p>${empty}</p></div>`;
  return `<div class="table-wrap"><table class="data-table"><thead><tr>${headers.map((item) => `<th>${item}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}
