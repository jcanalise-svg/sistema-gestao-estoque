import { listarFuncionarios, atualizarFuncionario, definirStatusFuncionario, removerFuncionario } from "../models/funcionarios.js";
import { enviarRedefinicaoSenhaGestor } from "../models/auth.js";
import { CARGOS_PADRAO, STATUS_USUARIO } from "../config.js";
import { GRUPOS_PERMISSOES, podeAdministrarEquipe, permissoesEfetivas } from "../utils/permissoes.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";
import { dadosDoFormulario, formularioValido, definirCarregando } from "../views/formularios.js";

export async function renderizar(container, contexto, opcoes = {}) {
  if (!podeAdministrarEquipe(contexto.perfil)) {
    container.innerHTML = '<div class="error-state"><h3>Acesso restrito</h3><p>Somente o Gestor pode gerenciar cargos, acessos e equipe.</p></div>';
    return;
  }
  container.innerHTML = '<div class="page-loading">Carregando equipe...</div>';
  try {
    const funcionarios = await listarFuncionarios();
    const contagemEmails = new Map();
    funcionarios.forEach((item) => {
      const email = item.email.trim().toLocaleLowerCase("pt-BR");
      contagemEmails.set(email, (contagemEmails.get(email) || 0) + 1);
    });
    const emailsDuplicados = new Set([...contagemEmails].filter(([, quantidade]) => quantidade > 1).map(([email]) => email));
    const uidAtual = contexto.usuario.uid;
    const perfilDaSessao = funcionarios.find((item) => item.id === uidAtual) || contexto.perfil;
    const cargoDaSessao = perfilDaSessao.role === "chefe" ? "Gestor" : normalizarCargo(perfilDaSessao.cargo || "Administrador");
    const papelDaSessao = perfilDaSessao.role === "chefe" ? "Gestor" : "Funcionário";
    const pendentes = funcionarios.filter((item) => item.status === STATUS_USUARIO.pendente).length;
    const textoPendentes = pendentes === 0 ? "Nenhuma solicitação pendente." : pendentes === 1 ? "1 solicitação pendente." : `${pendentes} solicitações pendentes.`;
    container.innerHTML = `<section class="page-toolbar"><div><h2>${opcoes.modoAdministracao ? "Permissões" : "Equipe, cargos e permissões"}</h2><p>${textoPendentes} Configure cada tela e ação antes de aprovar um usuário.</p></div><button type="button" class="button button-secondary" id="atualizar-funcionarios">Atualizar lista</button></section>
      <section class="info-note active-profile-note"><strong>Perfil desta sessão</strong><span>${escaparHtml(perfilDaSessao.nome || contexto.usuario.nome || "Sem nome")} · ${escaparHtml(perfilDaSessao.email || contexto.usuario.email || "E-mail não informado")}</span><span>Cargo: ${escaparHtml(cargoDaSessao)} · Acesso do sistema: ${escaparHtml(papelDaSessao)} · Status: ${escaparHtml(rotuloStatus(perfilDaSessao.status))}</span><code>UID: ${escaparHtml(uidAtual)}</code></section>
      <section class="info-note permission-explanation">O cargo identifica a função; os acessos são definidos separadamente pelas permissões abaixo. Selecionar um cargo não libera funções automaticamente. A equipe, os desenvolvedores e a administração técnica permanecem exclusivos do Gestor.</section>
      ${emailsDuplicados.size ? '<section class="warning-note duplicate-account-warning">Há e-mails repetidos. A identificação “Conta atual” e o UID mostram qual perfil pertence à sessão autenticada. Confira esses dados antes de excluir qualquer cadastro.</section>' : ""}
      <section class="panel"><div class="filter-row"><label class="search-field"><span>⌕</span><input type="search" id="busca-funcionario" placeholder="Buscar por nome ou e-mail" aria-label="Buscar funcionários"></label><span class="result-count">${funcionarios.length} cadastro(s)</span></div><div id="tabela-funcionarios">${montarTabela(funcionarios, uidAtual, emailsDuplicados)}</div></section>`;
    container.querySelector("#atualizar-funcionarios").addEventListener("click", () => renderizar(container, contexto, opcoes));
    container.querySelector("#busca-funcionario").addEventListener("input", (evento) => {
      const termo = evento.target.value.toLocaleLowerCase("pt-BR");
      const filtrados = funcionarios.filter((item) => `${item.nome} ${item.email}`.toLocaleLowerCase("pt-BR").includes(termo));
      container.querySelector("#tabela-funcionarios").innerHTML = montarTabela(filtrados, uidAtual, emailsDuplicados);
      ligarAcoes(container, funcionarios, contexto);
    });
    ligarAcoes(container, funcionarios, contexto);
  } catch (erro) {
    container.innerHTML = `<div class="error-state"><h3>Erro ao carregar a equipe</h3><p>${escaparHtml(erro.message)}</p><button class="button button-secondary" data-retry>Tentar novamente</button></div>`;
    container.querySelector("[data-retry]")?.addEventListener("click", () => renderizar(container, contexto));
  }
}

function montarTabela(lista, uidAtual, emailsDuplicados) {
  if (!lista.length) return '<div class="empty-state"><span>♙</span><p>Nenhum usuário encontrado.</p></div>';
  const rows = lista.map((item) => {
    const cargo = item.role === "chefe" ? "Gestor" : normalizarCargo(item.cargo || "Administrador");
    const emailDuplicado = emailsDuplicados.has(item.email.trim().toLocaleLowerCase("pt-BR"));
    const perfilAtual = item.id === uidAtual;
    return `<tr class="${perfilAtual ? "active-profile-row" : ""}"><td><strong>${escaparHtml(item.nome || "Sem nome")}</strong><small class="cell-subtitle">${escaparHtml(item.email)}</small><small class="employee-uid">UID: <code>${escaparHtml(item.id)}</code></small>${perfilAtual ? '<span class="status-pill status-ok">Conta atual</span>' : ""}${emailDuplicado ? '<span class="status-pill status-warning">E-mail duplicado</span>' : ""}</td><td>${escaparHtml(item.setor || "—")}</td><td>${escaparHtml(cargo)}</td><td><span class="status-pill ${classeStatus(item.status)}">${rotuloStatus(item.status)}</span></td><td><div class="table-actions">${item.status === STATUS_USUARIO.pendente ? `<button class="button button-small button-secondary" data-edit="${escaparHtml(item.id)}">Cargo e acessos</button><button class="button button-small button-primary" data-approve="${escaparHtml(item.id)}">Aprovar</button><button class="button button-small button-danger-ghost" data-reject="${escaparHtml(item.id)}">Recusar</button>` : `<button class="button button-small button-secondary" data-edit="${escaparHtml(item.id)}">Editar acessos</button>`}<button class="button button-small button-secondary" data-reset-password="${escaparHtml(item.id)}">Enviar redefinição de senha</button>${item.status === STATUS_USUARIO.aprovado ? `<button class="button button-small button-danger-ghost" data-block="${escaparHtml(item.id)}">Bloquear</button>` : item.status === STATUS_USUARIO.bloqueado ? `<button class="button button-small button-secondary" data-unblock="${escaparHtml(item.id)}">Desbloquear</button>` : ""}<button class="button button-small button-danger-ghost" data-remove="${escaparHtml(item.id)}">Excluir cadastro</button></div></td></tr>`;
  });
  return `<div class="table-wrap"><table class="data-table"><thead><tr><th>Usuário / UID</th><th>Setor</th><th>Cargo / função</th><th>Status</th><th>Ações</th></tr></thead><tbody>${rows.join("")}</tbody></table></div>`;
}

function ligarAcoes(container, funcionarios, contexto) {
  container.querySelectorAll("[data-approve]").forEach((botao) => botao.addEventListener("click", () => alterarStatus(botao.dataset.approve, STATUS_USUARIO.aprovado, container, contexto)));
  container.querySelectorAll("[data-reject]").forEach((botao) => botao.addEventListener("click", () => { if (window.confirm("Recusar esta solicitação de cadastro?")) alterarStatus(botao.dataset.reject, STATUS_USUARIO.recusado, container, contexto); }));
  container.querySelectorAll("[data-block]").forEach((botao) => botao.addEventListener("click", () => { if (window.confirm("Bloquear o acesso deste usuário?")) alterarStatus(botao.dataset.block, STATUS_USUARIO.bloqueado, container, contexto); }));
  container.querySelectorAll("[data-unblock]").forEach((botao) => botao.addEventListener("click", () => alterarStatus(botao.dataset.unblock, STATUS_USUARIO.aprovado, container, contexto)));
  container.querySelectorAll("[data-edit]").forEach((botao) => botao.addEventListener("click", () => abrirFormulario(funcionarios.find((item) => item.id === botao.dataset.edit), container, contexto)));
  container.querySelectorAll("[data-reset-password]").forEach((botao) => botao.addEventListener("click", async () => {
    const item = funcionarios.find((usuario) => usuario.id === botao.dataset.resetPassword);
    if (!item?.email) return mostrarToast("Este cadastro não tem um e-mail válido.", "erro");
    if (!window.confirm(`Enviar um link para redefinir a senha de ${item.nome || item.email} (${item.email})? O usuário escolherá a própria senha pelo link.`)) return;
    botao.disabled = true;
    try {
      await enviarRedefinicaoSenhaGestor(contexto.perfil, item.email);
      mostrarToast(`Link de redefinição enviado para ${item.email}.`);
    } catch (erro) {
      mostrarToast(erro.message, "erro");
    } finally {
      botao.disabled = false;
    }
  }));
  container.querySelectorAll("[data-remove]").forEach((botao) => botao.addEventListener("click", async () => {
    const item = funcionarios.find((usuario) => usuario.id === botao.dataset.remove);
    const avisoContaAtual = item?.id === contexto.usuario.uid ? " Este é o perfil da sua sessão atual; você poderá perder o acesso depois da exclusão." : "";
    if (!item || !confirm(`Remover o cadastro de ${item.nome}? A conta perderá acesso e precisará ser aprovada novamente.${avisoContaAtual}`)) return;
    try { await removerFuncionario(item.id); mostrarToast("Acesso removido."); await renderizar(container, contexto); }
    catch (erro) { mostrarToast(erro.message, "erro"); }
  }));
}

async function alterarStatus(uid, status, container, contexto) {
  try { await definirStatusFuncionario(uid, status); mostrarToast(`Cadastro atualizado: ${rotuloStatus(status)}.`); await renderizar(container, contexto); }
  catch (erro) { mostrarToast(erro.message, "erro"); }
}

function abrirFormulario(funcionario, container, contexto) {
  if (!funcionario) return;
  const cargoAtual = funcionario.role === "chefe" ? "Gestor" : normalizarCargo(funcionario.cargo);
  const cargoSelecionado = CARGOS_PADRAO.includes(cargoAtual) ? cargoAtual : "Administrador";
  const cargosDisponiveis = CARGOS_PADRAO;
  const permissoes = permissoesEfetivas(funcionario);
  const opcoesCargo = cargosDisponiveis.map((cargo) => `<option value="${escaparHtml(cargo)}" ${cargoSelecionado === cargo ? "selected" : ""}>${escaparHtml(cargo)}</option>`).join("");
  const grupos = GRUPOS_PERMISSOES.map((grupo, indice) => `<fieldset class="permission-group"><legend>${escaparHtml(grupo.titulo)}</legend><div class="permission-list">${grupo.itens.map(([chave, titulo]) => `<label class="checkbox-row"><input type="checkbox" name="perm_${chave}" data-capability="${chave}" ${permissoes[chave] === true ? "checked" : ""}><span>${escaparHtml(titulo)}</span></label>`).join("")}</div></fieldset>`).join("");
  abrirModal("Cargo, função e permissões", `<form id="form-funcionario" class="form-stack">
    <label for="func-nome">Nome completo *</label><input id="func-nome" name="nome" required maxlength="120" value="${escaparHtml(funcionario.nome)}">
    <label for="func-email">E-mail de acesso</label><input id="func-email" name="email" type="email" required maxlength="160" value="${escaparHtml(funcionario.email)}" readonly><small class="muted">O e-mail de login é gerenciado no Firebase Authentication.</small>
    <div class="form-grid"><div><label for="func-setor">Setor</label><input id="func-setor" name="setor" maxlength="80" value="${escaparHtml(funcionario.setor)}"></div><div><label for="func-cargo">Cargo / função *</label><select id="func-cargo" name="cargoPreset" required>${opcoesCargo}</select></div></div>
    <p class="warning-note" id="aviso-acesso-total-gestor" ${cargoSelecionado === "Gestor" ? "" : "hidden"}><strong>Acesso total de Gestor:</strong> ao salvar, este perfil poderá usar todos os módulos e ações, inclusive banco de dados, equipe, desenvolvedores e administração. Conceda esse cargo somente a uma pessoa de confiança.</p>
    <div class="form-grid"><div><label for="func-matricula">Matrícula</label><input id="func-matricula" name="matricula" maxlength="40" value="${escaparHtml(funcionario.matricula)}"></div><div><label for="func-telefone">Telefone / WhatsApp</label><input id="func-telefone" name="telefone" maxlength="30" value="${escaparHtml(funcionario.telefone)}"></div></div>
    <label for="func-admissao">Data de admissão</label><input id="func-admissao" name="dataAdmissao" type="date" value="${escaparHtml(funcionario.dataAdmissao)}">
    <label for="func-observacoes">Observações</label><textarea id="func-observacoes" name="observacoes" rows="2" maxlength="500">${escaparHtml(funcionario.observacoes)}</textarea>
    <div class="form-separator"></div><h3>Telas e funcionalidades</h3>
    <p class="info-note">O cargo não concede acesso por si só; configure as telas e ações na matriz abaixo. Acessar a tela de conferência também permite conferir produtos; criar e encerrar notas são permissões separadas.</p>
    <div class="permission-bulk-actions"><button type="button" class="button button-secondary button-small" id="permissoes-marcar-todas">Marcar todas</button><button type="button" class="button button-secondary button-small" id="permissoes-limpar-todas">Desmarcar todas</button></div>
    <div id="matriz-permissoes" class="permission-groups">${grupos}</div>
    <section class="permission-fixed"><strong>Exclusivo do Gestor</strong><span>Gerenciar usuários e permissões; gerenciar a equipe de desenvolvedores; acessar backup e exclusão do banco.</span></section>
    <section class="permission-fixed"><strong>Disponível para cada usuário</strong><span>Editar o próprio perfil, senha e anotações pessoais.</span></section>
    <div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-func">Cancelar</button><button type="submit" class="button button-primary">Salvar cargo e acessos</button></div>
  </form>`);

  const form = document.getElementById("form-funcionario");
  const cargoInput = form.querySelector("#func-cargo");
  const avisoGestor = form.querySelector("#aviso-acesso-total-gestor");
  const checkboxes = [...form.querySelectorAll("[data-capability]")];
  const dependencias = {
    alimentos_create: "alimentos_view", alimentos_edit: "alimentos_view", alimentos_delete: "alimentos_view",
    estoque_lote_create: "estoque_view", estoque_lote_edit: "estoque_view", estoque_ajustar: "estoque_view",
    recebimentos_create: "recebimentos_view", recebimentos_conferir: "recebimentos_view", recebimentos_encerrar: "recebimentos_view",
    movimentacoes_create: "movimentacoes_view", movimentacoes_edit: "movimentacoes_view", movimentacoes_delete: "movimentacoes_view", movimentacoes_export: "movimentacoes_view",
    catalogos_create: "catalogos_view", catalogos_edit: "catalogos_view", catalogos_delete: "catalogos_view",
    relatorios_export: "relatorios_view",
    ftp_manage: "ftp_view", ftp_plan: "ftp_view",
    ftp_referencias_manage: "ftp_referencias_view",
    cardapios_manage: "cardapios_view",
    database_restore: "database_backup",
    database_delete: "database_backup"
  };
  const editarPerfilGestorAtual = funcionario.id === contexto.usuario.uid && contexto.perfil.role === "chefe";
  const aplicarDependencias = (origem) => {
    if (editarPerfilGestorAtual && origem?.dataset.capability?.startsWith("database_")) {
      origem.checked = true;
      mostrarToast("A Gestora atual mantém acesso às funções administrativas.", "erro");
    }
    if (origem && dependencias[origem.dataset.capability] && origem.checked) {
      form.querySelector(`[data-capability="${dependencias[origem.dataset.capability]}"]`).checked = true;
    }
    for (const [acao, base] of Object.entries(dependencias)) {
      const permissaoBase = form.querySelector(`[data-capability="${base}"]`);
      const permissaoAcao = form.querySelector(`[data-capability="${acao}"]`);
      if (acao === "recebimentos_conferir") {
        permissaoAcao.checked = permissaoBase.checked;
        permissaoAcao.disabled = true;
        continue;
      }
      if (!permissaoBase.checked) permissaoAcao.checked = false;
      permissaoAcao.disabled = !permissaoBase.checked;
    }
  };
  checkboxes.forEach((caixa) => caixa.addEventListener("change", () => aplicarDependencias(caixa)));
  const permissaoMarcarTodas = form.querySelector("#permissoes-marcar-todas");
  const permissaoLimparTodas = form.querySelector("#permissoes-limpar-todas");
  const administrarSelecaoTodas = (marcar) => {
    if (cargoInput.value === "Gestor") {
      mostrarToast("O cargo Gestor já concede acesso total; altere o cargo para configurar permissões individuais.", "erro");
      return;
    }
    checkboxes.forEach((caixa) => {
      if (editarPerfilGestorAtual && caixa.dataset.capability.startsWith("database_")) {
        caixa.checked = true;
        return;
      }
      caixa.checked = marcar;
    });
    aplicarDependencias();
  };
  permissaoMarcarTodas.addEventListener("click", () => administrarSelecaoTodas(true));
  permissaoLimparTodas.addEventListener("click", () => administrarSelecaoTodas(false));
  const aplicarCargo = (cargo) => {
    const acessoTotal = cargo === "Gestor";
    if (avisoGestor) avisoGestor.hidden = !acessoTotal;
    checkboxes.forEach((caixa) => {
      caixa.disabled = acessoTotal;
      if (acessoTotal) caixa.checked = true;
    });
    aplicarDependencias();
  };
  aplicarCargo(cargoSelecionado);
  cargoInput.addEventListener("change", () => aplicarCargo(cargoInput.value));
  form.querySelector("#cancelar-func").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!formularioValido(form)) return;
    const dados = dadosDoFormulario(form);
    aplicarDependencias();
    dados.cargo = cargoInput.value;
    if (editarPerfilGestorAtual && cargoInput.value !== "Gestor") {
      mostrarToast("Você não pode remover o próprio cargo de Gestor por esta tela.", "erro");
      return;
    }
    dados.role = cargoInput.value === "Gestor" ? "chefe" : "funcionario";
    dados.permissions = cargoInput.value === "Gestor"
      ? Object.fromEntries(CHAVES_PERMISSOES.map((chave) => [chave, true]))
      : Object.fromEntries(checkboxes.map((caixa) => [caixa.dataset.capability, caixa.checked]));
    const botao = form.querySelector('[type="submit"]');
    definirCarregando(botao, true);
    try {
      await atualizarFuncionario(funcionario.id, dados);
      if (cargoInput.value === "Gestor" && funcionario.status !== STATUS_USUARIO.aprovado) {
        await definirStatusFuncionario(funcionario.id, STATUS_USUARIO.aprovado);
      }
      fecharModal();
      mostrarToast("Cargo e permissões atualizados.");
      await renderizar(container, contexto);
    } catch (erro) {
      mostrarToast(erro.message, "erro");
    } finally {
      definirCarregando(botao, false);
    }
  });
}

function normalizarCargo(cargo) {
  const equivalencias = {
    "Gestor ou administrador": "Administrador",
    "Nutricionista responsável técnico": "Nutricionista",
    "Nutricionista de produção": "Nutricionista",
    Cozinheiros: "Cozinheiro",
    "Auxiliares de cozinha": "Cozinheiro",
    "Auxiliares de serviços gerais": "Cozinheiro",
    Almoxarife: "Estoquista"
  };
  const normalizado = equivalencias[cargo] || cargo;
  return CARGOS_PADRAO.includes(normalizado) ? normalizado : "Administrador";
}

function classeStatus(status) { return status === "aprovado" ? "status-ok" : status === "pendente" ? "status-warning" : "status-expired"; }
function rotuloStatus(status) { return ({ aprovado: "Aprovado", pendente: "Pendente", recusado: "Recusado", bloqueado: "Bloqueado" })[status] || "Indefinido"; }
