import { collection, deleteDoc, doc, getDocs, serverTimestamp, setDoc, updateDoc } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { COLECOES } from "../config.js";
import { escaparHtml, textoLimpo } from "../utils/sanitizar.js";
import { mensagemErroFirebase } from "../utils/erros.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { compararAlfabeticamente } from "../utils/ordenacao.js";

export async function renderizar(container, contexto) {
  if (contexto.perfil.role !== "chefe") { container.innerHTML = '<div class="error-state"><h3>Acesso restrito</h3><p>Somente o Gestor pode gerenciar esta tela.</p></div>'; return; }
  container.innerHTML = '<div class="page-loading">Carregando equipe de desenvolvimento...</div>';
  try {
    const snap = await getDocs(collection(db, COLECOES.desenvolvedores));
    const itens = snap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a,b) => compararAlfabeticamente(a.nome,b.nome));
    container.innerHTML = `<section class="page-toolbar"><div><h2>Equipe de desenvolvedores</h2><p>Cadastre e mantenha as informações da equipe responsável pelo sistema.</p></div><button class="button button-primary" id="novo-dev">＋ Adicionar integrante</button></section><section class="panel"><div id="lista-dev">${montar(itens)}</div></section>`;
    container.querySelector("#novo-dev").onclick = () => abrir(null);
    container.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => abrir(itens.find((i)=>i.id===b.dataset.edit)));
    container.querySelectorAll("[data-delete]").forEach((b) => b.onclick = async () => { if(!confirm("Excluir este integrante da equipe?")) return; try { await deleteDoc(doc(db,COLECOES.desenvolvedores,b.dataset.delete)); mostrarToast("Integrante removido."); await renderizar(container,contexto); } catch(e) { mostrarToast(`Não foi possível excluir: ${mensagemErroFirebase(e)}`,"erro"); } });
  } catch(e) { container.innerHTML = `<div class="error-state"><h3>Erro ao carregar a equipe</h3><p>${escaparHtml(mensagemErroFirebase(e))}</p></div>`; }
  function abrir(item) {
    abrirModal(item ? "Editar integrante" : "Adicionar integrante", `<form id="form-dev" class="form-stack"><label>Nome *</label><input name="nome" maxlength="100" required value="${escaparHtml(item?.nome||"")}"><label>Função *</label><input name="funcao" maxlength="100" required value="${escaparHtml(item?.funcao||"")}"><label>E-mail (opcional)</label><input name="email" type="email" maxlength="160" value="${escaparHtml(item?.email||"")}"><label>Observação (opcional)</label><textarea name="observacao" maxlength="300">${escaparHtml(item?.observacao||"")}</textarea><div class="modal-actions"><button type="button" class="button button-secondary" id="cancel-dev">Cancelar</button><button class="button button-primary">Salvar</button></div></form>`);
    const form=document.getElementById("form-dev"); form.querySelector("#cancel-dev").onclick=fecharModal;
    form.onsubmit=async (ev)=>{ ev.preventDefault(); const data=Object.fromEntries(new FormData(form)); data.nome=textoLimpo(data.nome,100); data.funcao=textoLimpo(data.funcao,100); data.email=textoLimpo(data.email,160); data.observacao=textoLimpo(data.observacao,300); try { if(item) await updateDoc(doc(db,COLECOES.desenvolvedores,item.id),data); else { const ref=doc(collection(db,COLECOES.desenvolvedores)); await setDoc(ref,{...data,createdAt:serverTimestamp(),createdBy:contexto.usuario.uid}); } fecharModal(); mostrarToast("Equipe atualizada."); await renderizar(container,contexto); } catch(e) { mostrarToast(`Não foi possível salvar: ${mensagemErroFirebase(e)}`,"erro"); } };
  }
}
function montar(itens) { if(!itens.length) return '<div class="empty-state"><span>♙</span><p>Nenhum integrante cadastrado. Use “Adicionar integrante” para preencher a equipe.</p></div>'; return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Nome</th><th>Função</th><th>E-mail</th><th>Observação</th><th>Ações</th></tr></thead><tbody>${itens.map(i=>`<tr><td>${escaparHtml(i.nome)}</td><td>${escaparHtml(i.funcao)}</td><td>${escaparHtml(i.email||"—")}</td><td>${escaparHtml(i.observacao||"—")}</td><td><div class="table-actions"><button class="button button-small button-secondary" data-edit="${escaparHtml(i.id)}">Alterar</button><button class="button button-small button-danger-ghost" data-delete="${escaparHtml(i.id)}">Excluir</button></div></td></tr>`).join("")}</tbody></table></div>`; }
