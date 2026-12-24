/* Cadastro de categorias e unidades usadas nos formulários de alimentos. */
import { criarOpcaoCatalogo, listarEntradasCatalogo, alterarOpcaoCatalogo, excluirOpcaoCatalogo } from "../models/catalogos.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { mostrarToast } from "../views/toast.js";
import { definirCarregando, formularioValido } from "../views/formularios.js";
import { podeGerenciarCatalogos, temPermissao } from "../utils/permissoes.js";

const catalogos = {
  categorias: { singular: "categoria", plural: "categorias", maximo: 80, icone: "◈" },
  unidades: { singular: "unidade", plural: "unidades", maximo: 12, icone: "⚖" }
};

export async function renderizar(container, contexto, abaInicial = "categorias") {
  if (!podeGerenciarCatalogos(contexto.perfil)) {
    container.innerHTML = '<div class="error-state"><h3>Acesso restrito</h3><p>Você não tem permissão para consultar categorias e unidades.</p></div>';
    return;
  }

  const podeCriar = temPermissao(contexto.perfil, "catalogos_create");
  const podeEditar = temPermissao(contexto.perfil, "catalogos_edit");
  const podeExcluir = temPermissao(contexto.perfil, "catalogos_delete");
  const aba = catalogos[abaInicial] ? abaInicial : "categorias";
  container.innerHTML = '<div class="page-loading">Carregando catálogos...</div>';
  try {
    const [categorias, unidades] = await Promise.all([
      listarEntradasCatalogo("categorias"),
      listarEntradasCatalogo("unidades")
    ]);
    container.innerHTML = `
      <section class="page-toolbar"><div><h2>Categorias e unidades</h2><p>${podeCriar ? "Gerencie as opções disponíveis para o cadastro de alimentos." : "Consulte as opções disponíveis para os alimentos."}</p></div></section>
      <section class="panel">
        <div class="catalog-tabs" role="tablist" aria-label="Tipo de cadastro">
          ${Object.entries(catalogos).map(([tipo, item]) => `<button type="button" class="catalog-tab ${tipo === aba ? "is-active" : ""}" role="tab" aria-selected="${tipo === aba}" data-catalog-tab="${tipo}">${item.icone} ${item.plural} <span>${tipo === "categorias" ? categorias.length : unidades.length}</span></button>`).join("")}
        </div>
        ${montarConteudo(aba, aba === "categorias" ? categorias : unidades, podeCriar, podeEditar, podeExcluir)}
      </section>`;

    container.querySelectorAll("[data-catalog-tab]").forEach((botao) => botao.addEventListener("click", () => renderizar(container, contexto, botao.dataset.catalogTab)));
    container.querySelector("#form-catalogo")?.addEventListener("submit", async (evento) => {
      evento.preventDefault();
      const form = evento.currentTarget;
      if (!formularioValido(form)) return;
      const botao = form.querySelector('[type="submit"]');
      definirCarregando(botao, true);
      try {
        const dados = new FormData(form);
        if (!podeCriar) throw new Error("Você não tem permissão para cadastrar opções.");
        await criarOpcaoCatalogo(aba, dados.get("nome"), contexto.usuario);
        mostrarToast(`${catalogos[aba].singular[0].toLocaleUpperCase("pt-BR")}${catalogos[aba].singular.slice(1)} cadastrada com sucesso.`);
        await renderizar(container, contexto, aba);
      } catch (erro) {
        mostrarToast(erro.message, "erro");
        definirCarregando(botao, false);
      }
    });
    if (podeEditar) container.querySelectorAll("[data-edit-catalog]").forEach((b)=>b.addEventListener("click",async()=>{
      const item=(aba==="categorias"?categorias:unidades).find(x=>x.id===b.dataset.editCatalog); if(!item)return;
      const nome=prompt(`Novo nome para “${item.nome}”:`,item.nome); if(nome===null)return;
      try{await alterarOpcaoCatalogo(aba,item.id,nome,contexto.usuario);mostrarToast("Opção atualizada e aplicada aos alimentos cadastrados.");await renderizar(container,contexto,aba);}catch(e){mostrarToast(e.message,"erro");}
    }));
    if (podeExcluir) container.querySelectorAll("[data-delete-catalog]").forEach((b)=>b.addEventListener("click",async()=>{
      const item=(aba==="categorias"?categorias:unidades).find(x=>x.id===b.dataset.deleteCatalog); if(!item||!confirm(`Excluir “${item.nome}”?`))return;
      try{await excluirOpcaoCatalogo(aba,item.id,contexto.usuario);mostrarToast("Opção excluída.");await renderizar(container,contexto,aba);}catch(e){mostrarToast(e.message,"erro");}
    }));
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Erro ao carregar catálogos</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-retry>Tentar novamente</button></div>`;
    container.querySelector("[data-retry]")?.addEventListener("click", () => renderizar(container, contexto, aba));
  }
}

function montarConteudo(tipo, opcoes, podeCriar, podeEditar, podeExcluir) {
  const catalogo = catalogos[tipo];
  const linhas = opcoes.map((item) => `<li class="catalog-item"><span>${escaparHtml(item.nome)}</span><small>${item.padrao ? "Padrão" : "Personalizada"}</small>${podeEditar || podeExcluir ? `<div class="table-actions">${podeEditar ? `<button class="button button-small button-secondary" data-edit-catalog="${escaparHtml(item.id)}">Alterar</button>` : ""}${podeExcluir ? `<button class="button button-small button-danger-ghost" data-delete-catalog="${escaparHtml(item.id)}">Excluir</button>` : ""}</div>` : ""}</li>`).join("");
  return `<div class="catalog-content">
    ${podeCriar ? `<form id="form-catalogo" class="catalog-form">
      <div><label for="catalogo-nome">Nova ${catalogo.singular}</label><input id="catalogo-nome" name="nome" required maxlength="${catalogo.maximo}" autocomplete="off" placeholder="Ex.: ${tipo === "categorias" ? "Massas e farinhas" : "saco de 25 kg"}"></div>
      <button class="button button-primary" type="submit">＋ Cadastrar ${catalogo.singular}</button>
    </form>
    <p class="info-note">Renomear atualiza os alimentos que usam a opção. Não é possível excluir uma opção em uso.</p>` : '<p class="info-note">As alterações disponíveis dependem das permissões atribuídas pelo Gestor.</p>'}
    <ul class="catalog-list">${linhas || '<li class="empty-state compact">Nenhuma opção cadastrada.</li>'}</ul>
  </div>`;
}

