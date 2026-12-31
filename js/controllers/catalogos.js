/* Cadastro de categorias e unidades usadas nos formulários de alimentos. */
import { criarOpcaoCatalogo, listarEntradasCatalogo, alterarOpcaoCatalogo, excluirOpcaoCatalogo } from "../models/catalogos.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { mostrarToast } from "../views/toast.js";
import { definirCarregando, formularioValido } from "../views/formularios.js";
import { podeGerenciarCatalogos, temPermissao } from "../utils/permissoes.js";
import { abrirModal, fecharModal } from "../views/modal.js";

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
          ${Object.entries(catalogos).map(([tipo, item]) => `<button type="button" class="catalog-tab ${tipo === aba ? "is-active" : ""}" role="tab" aria-selected="${tipo === aba}" data-catalog-tab="${tipo}">${item.icone} ${tipo === "unidades" ? "Unidades de Medida" : item.plural} <span>${tipo === "categorias" ? categorias.length : unidades.length}</span></button>`).join("")}
        </div>
        ${montarConteudo(aba, aba === "categorias" ? categorias : unidades, podeCriar, podeEditar, podeExcluir)}
      </section>`;

    container.querySelectorAll("[data-catalog-tab]").forEach((botao) => botao.addEventListener("click", () => renderizar(container, contexto, botao.dataset.catalogTab)));
    const filtroCatalogo = container.querySelector("#filtro-catalogo");
    filtroCatalogo?.addEventListener("change", () => {
      const valor = filtroCatalogo.value;
      const listaCatalogo = container.querySelector("#lista-catalogo");
      const linhas = [...listaCatalogo.querySelectorAll(".catalog-item")];
      linhas.forEach((linha) => {
        linha.hidden = valor !== "todos" && linha.dataset.catalogName !== valor;
      });
      const encontrou = valor === "todos" || linhas.some((linha) => !linha.hidden);
      let vazio = listaCatalogo.querySelector("[data-filtro-vazio]");
      if (valor && !encontrou && !vazio) {
        vazio = document.createElement("li");
        vazio.className = "empty-state compact";
        vazio.dataset.filtroVazio = "";
        vazio.textContent = "Nenhuma opção encontrada.";
        listaCatalogo.append(vazio);
      } else if (encontrou || !valor) {
        vazio?.remove();
      }
      listaCatalogo.hidden = !valor;
    });
    container.querySelector("#form-catalogo")?.addEventListener("submit", async (evento) => {
      evento.preventDefault();
      const form = evento.currentTarget;
      if (!formularioValido(form)) return;
      const botao = form.querySelector('[type="submit"]');
      definirCarregando(botao, true);
      try {
        const dados = new FormData(form);
        if (!podeCriar) throw new Error("Você não tem permissão para cadastrar opções.");
        await criarOpcaoCatalogo(aba, dados.get("nome"), contexto.usuario, {
          fatorConversao: dados.get("fatorConversao"),
          unidadeBase: dados.get("unidadeBase")
        });
        mostrarToast(`${catalogos[aba].singular[0].toLocaleUpperCase("pt-BR")}${catalogos[aba].singular.slice(1)} cadastrada com sucesso.`);
        await renderizar(container, contexto, aba);
      } catch (erro) {
        mostrarToast(erro.message, "erro");
        definirCarregando(botao, false);
      }
    });
    if (podeEditar) container.querySelectorAll("[data-edit-catalog]").forEach((b)=>b.addEventListener("click",async()=>{
      const item=(aba==="categorias"?categorias:unidades).find(x=>x.id===b.dataset.editCatalog); if(!item)return;
      if (aba === "unidades") {
        editarUnidade(item, unidades, contexto, container);
        return;
      }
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
  const linhas = opcoes.map((item) => `<li class="catalog-item" data-catalog-name="${escaparHtml(item.nome)}"><span>${escaparHtml(item.nome)}${tipo === "unidades" && item.fatorConversao ? `<small class="cell-subtitle">1 ${escaparHtml(item.nome)} = ${formatarNumero(item.fatorConversao)} ${escaparHtml(item.unidadeBase)}</small>` : ""}</span><small>${item.padrao ? "Padrão" : "Personalizada"}</small>${podeEditar || podeExcluir ? `<div class="table-actions">${podeEditar ? `<button class="button button-small button-secondary" data-edit-catalog="${escaparHtml(item.id)}">Alterar</button>` : ""}${podeExcluir ? `<button class="button button-small button-danger-ghost" data-delete-catalog="${escaparHtml(item.id)}">Excluir</button>` : ""}</div>` : ""}</li>`).join("");
  const unidadesBase = tipo === "unidades" ? opcoes.map((item) => `<option value="${escaparHtml(item.nome)}">${escaparHtml(item.nome)}</option>`).join("") : "";
  return `<div class="catalog-content">
    ${podeCriar ? `<form id="form-catalogo" class="catalog-form">
      <div><label for="catalogo-nome">Nova ${catalogo.singular}</label><input id="catalogo-nome" name="nome" required maxlength="${catalogo.maximo}" autocomplete="off" placeholder="Ex.: ${tipo === "categorias" ? "Massas e farinhas" : "saco de 25 kg"}"></div>
      ${tipo === "unidades" ? `<div class="form-grid catalog-conversion-fields"><label>1 unidade equivale a<input name="fatorConversao" type="number" min="0.000001" step="any" placeholder="Opcional"></label><label>Unidade base<select name="unidadeBase"><option value="">Sem conversão adicional</option>${unidadesBase}</select></label></div>` : ""}
      <button class="button button-primary" type="submit">＋ Cadastrar ${catalogo.singular}</button>
    </form>
    <p class="info-note">${tipo === "unidades" ? "Unidades conhecidas não precisam de conversão. Para uma unidade composta, informe a equivalência; exemplo: 1 dz = 12 un." : "Renomear atualiza os alimentos que usam a opção. Não é possível excluir uma opção em uso."}</p>` : '<p class="info-note">As alterações disponíveis dependem das permissões atribuídas pelo Gestor.</p>'}
    <label for="filtro-catalogo">Buscar ${catalogo.singular} cadastrada</label>
    <select id="filtro-catalogo"><option value="" selected>Selecione ${catalogo.singular} cadastrada</option><option value="todos">Todos</option>${opcoes.map((item) => `<option value="${escaparHtml(item.nome)}">${escaparHtml(item.nome)}</option>`).join("")}</select>
    <ul class="catalog-list" id="lista-catalogo" hidden>${linhas || '<li class="empty-state compact">Nenhuma opção cadastrada.</li>'}</ul>
  </div>`;
}

function editarUnidade(item, unidades, contexto, container) {
  const opcoesBase = unidades.filter((unidade) => unidade.id !== item.id)
    .map((unidade) => `<option value="${escaparHtml(unidade.nome)}" ${unidade.nome === item.unidadeBase ? "selected" : ""}>${escaparHtml(unidade.nome)}</option>`).join("");
  abrirModal("Alterar unidade", `<form id="form-editar-unidade" class="form-stack"><label>Nome da unidade<input name="nome" required maxlength="12" value="${escaparHtml(item.nome)}"></label><div class="form-grid catalog-conversion-fields"><label>1 unidade equivale a<input name="fatorConversao" type="number" min="0.000001" step="any" value="${item.fatorConversao ? escaparHtml(item.fatorConversao) : ""}" placeholder="Opcional"></label><label>Unidade base<select name="unidadeBase"><option value="">Sem conversão adicional</option>${opcoesBase}</select></label></div><p class="info-note">Unidades conhecidas não precisam de conversão. Exemplo: 1 dz = 12 un.</p><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-editar-unidade">Cancelar</button><button class="button button-primary" type="submit">Salvar unidade</button></div></form>`);
  const form = document.getElementById("form-editar-unidade");
  form.querySelector("#cancelar-editar-unidade").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formularioValido(form)) return;
    const dados = new FormData(form);
    const botao = form.querySelector('[type="submit"]');
    definirCarregando(botao, true);
    try {
      await alterarOpcaoCatalogo("unidades", item.id, dados.get("nome"), contexto.usuario, {
        fatorConversao: dados.get("fatorConversao"),
        unidadeBase: dados.get("unidadeBase")
      });
      fecharModal();
      mostrarToast("Unidade atualizada e aplicada aos alimentos cadastrados.");
      await renderizar(container, contexto, "unidades");
    } catch (erro) {
      mostrarToast(erro.message, "erro");
      definirCarregando(botao, false);
    }
  });
}

function formatarNumero(valor) {
  return new Intl.NumberFormat("pt-BR", { maximumFractionDigits: 6 }).format(Number(valor));
}

