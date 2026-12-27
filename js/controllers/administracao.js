import { apagarBancoDoSistema, COLECOES_ADMINISTRACAO, criarBackupBanco, restaurarBackupBanco, validarBackupBanco } from "../models/administracao.js";
import { temPermissao } from "../utils/permissoes.js";
import { escaparHtml } from "../utils/sanitizar.js";
import { abrirModal, fecharModal } from "../views/modal.js";
import { mostrarToast } from "../views/toast.js";

const FRASE_CONFIRMACAO = "APAGAR SELECIONADAS";
const FRASE_RESTAURACAO = "RESTAURAR SELECIONADAS";

export async function renderizar(container, contexto) {
  const podeBackup = temPermissao(contexto.perfil, "database_backup");
  const podeRestaurar = podeBackup && temPermissao(contexto.perfil, "database_restore");
  const podeExcluir = podeBackup && temPermissao(contexto.perfil, "database_delete");
  if (!podeBackup) {
    container.innerHTML = '<div class="error-state"><h3>Acesso restrito</h3><p>Seu perfil não tem permissão para fazer backup do banco de dados.</p></div>';
    return;
  }

  let colecoesDoBackupAtual = new Set();
  let backupConfirmadoParaExclusao = false;
  let backupParaRestaurar = null;
  container.innerHTML = `<section class="page-toolbar"><div><h2>Administração geral</h2><p>${podeExcluir ? "Faça backup, restaure ou exclua as coleções autorizadas do SIGUAN." : podeRestaurar ? "Faça backup ou restaure as coleções autorizadas do SIGUAN." : "Faça backup das coleções autorizadas do SIGUAN."}</p></div></section>
    <section class="admin-action-grid">
      <article class="panel admin-action-card"><span class="admin-action-icon" aria-hidden="true">⇩</span><h3>Backup do banco</h3><p>Baixa um arquivo JSON com as coleções selecionadas.</p><button type="button" class="button button-primary" id="admin-backup" disabled>Baixar backup selecionado</button><p class="admin-action-status" id="admin-backup-status" aria-live="polite">Selecione as coleções que quer guardar.</p></article>
      ${podeRestaurar ? '<article class="panel admin-action-card"><span class="admin-action-icon" aria-hidden="true">↻</span><h3>Restaurar backup</h3><p>Carregue um arquivo JSON do SIGUAN e escolha as coleções que serão restauradas.</p><button type="button" class="button button-secondary" id="admin-restore-choose">Selecionar arquivo de backup</button><input id="admin-restore-file" type="file" accept=".json,application/json" hidden><p class="admin-action-status" id="admin-restore-status" aria-live="polite">O arquivo precisa ser do mesmo projeto Firebase.</p></article>' : ""}
      ${podeExcluir ? '<article class="panel admin-action-card admin-action-danger"><span class="admin-action-icon" aria-hidden="true">⚠</span><h3>Excluir dados do SIGUAN</h3><p>Remove somente as coleções marcadas para exclusão.</p><button type="button" class="button button-danger" id="admin-delete" disabled>Excluir coleções selecionadas</button><p class="admin-action-status" id="admin-delete-status" aria-live="polite">Faça o backup das coleções que pretende apagar.</p></article>' : ""}
    </section>
    <section class="panel admin-collections hidden" id="admin-restore-selection"></section>
    ${montarSeletorColecoes("backup", "Escolha as coleções para o backup", "Marque as tabelas que deseja incluir no arquivo. Também pode selecionar todas.")}
    ${podeExcluir ? montarSeletorColecoes("exclusao", "Escolha as coleções para excluir", "Marque uma ou mais coleções; para apagar todos os dados do SIGUAN, selecione todas.") : ""}
    ${podeExcluir ? '<p class="warning-note admin-data-warning"><strong>Não exclua a conta protegida:</strong> se selecionar <code>usuarios</code>, a operação será bloqueada enquanto existir o cadastro de <strong>nutrifyalimentos@gmail.com</strong>. Essa conta não deve ser excluída pela Administração geral. As demais exclusões continuam irreversíveis; faça backup antes.</p><p class="info-note admin-backup-scope">Para habilitar a exclusão, faça nesta sessão um backup que inclua todas as coleções selecionadas para apagar.</p>' : ""}`;

  const botaoBackup = container.querySelector("#admin-backup");
  const botaoExcluir = container.querySelector("#admin-delete");
  const statusBackup = container.querySelector("#admin-backup-status");
  const botaoSelecionarBackup = container.querySelector("#admin-restore-choose");
  const arquivoBackup = container.querySelector("#admin-restore-file");
  const statusRestauracao = container.querySelector("#admin-restore-status");
  const painelRestauracao = container.querySelector("#admin-restore-selection");
  const statusExclusao = container.querySelector("#admin-delete-status");
  const caixaBackupTodas = container.querySelector("#admin-select-all-backup");
  const caixaExclusaoTodas = container.querySelector("#admin-select-all-exclusao");
  const caixasBackup = [...container.querySelectorAll('[name="admin-collection-backup"]')];
  const caixasExclusao = [...container.querySelectorAll('[name="admin-collection-exclusao"]')];
  const statusSelecaoBackup = container.querySelector("#admin-backup-selection-status");
  const statusSelecaoExclusao = container.querySelector("#admin-delete-selection-status");
  const colecoesSelecionadas = (caixas) => caixas.filter((caixa) => caixa.checked).map((caixa) => caixa.value);
  const atualizarSelecao = () => {
    const selecionadasBackup = colecoesSelecionadas(caixasBackup);
    const selecionadasExclusao = colecoesSelecionadas(caixasExclusao);
    caixaBackupTodas.checked = selecionadasBackup.length === caixasBackup.length;
    caixaBackupTodas.indeterminate = selecionadasBackup.length > 0 && selecionadasBackup.length < caixasBackup.length;
    if (caixaExclusaoTodas) {
      caixaExclusaoTodas.checked = selecionadasExclusao.length === caixasExclusao.length;
      caixaExclusaoTodas.indeterminate = selecionadasExclusao.length > 0 && selecionadasExclusao.length < caixasExclusao.length;
    }
    statusSelecaoBackup.textContent = selecionadasBackup.length ? `${selecionadasBackup.length} de ${caixasBackup.length} coleção(ões) selecionada(s) para backup.` : "Nenhuma coleção selecionada para backup.";
    if (statusSelecaoExclusao) statusSelecaoExclusao.textContent = selecionadasExclusao.length ? `${selecionadasExclusao.length} de ${caixasExclusao.length} coleção(ões) selecionada(s) para exclusão.` : "Nenhuma coleção selecionada para exclusão.";
    botaoBackup.disabled = selecionadasBackup.length === 0;
    const faltandoNoBackup = selecionadasExclusao.filter((nome) => !colecoesDoBackupAtual.has(nome));
    if (botaoExcluir) botaoExcluir.disabled = selecionadasExclusao.length === 0 || faltandoNoBackup.length > 0 || !backupConfirmadoParaExclusao;
    if (statusExclusao) statusExclusao.textContent = !selecionadasExclusao.length
      ? "Selecione as coleções que deseja apagar."
      : faltandoNoBackup.length
        ? `Faça um novo backup incluindo: ${faltandoNoBackup.join(", ")}.`
        : !backupConfirmadoParaExclusao
          ? "Confirme que o arquivo de backup foi baixado e guardado antes de excluir."
          : "Backup desta sessão confirmado para todas as coleções selecionadas.";
  };
  caixaBackupTodas.addEventListener("change", () => {
    caixasBackup.forEach((caixa) => { caixa.checked = caixaBackupTodas.checked; });
    atualizarSelecao();
  });
  caixaExclusaoTodas?.addEventListener("change", () => {
    caixasExclusao.forEach((caixa) => { caixa.checked = caixaExclusaoTodas.checked; });
    atualizarSelecao();
  });
  caixasBackup.forEach((caixa) => caixa.addEventListener("change", atualizarSelecao));
  caixasExclusao.forEach((caixa) => caixa.addEventListener("change", atualizarSelecao));

  botaoSelecionarBackup?.addEventListener("click", () => arquivoBackup.click());
  arquivoBackup?.addEventListener("change", async () => {
    const arquivo = arquivoBackup.files?.[0];
    if (!arquivo) return;
    statusRestauracao.textContent = "Lendo e validando o arquivo…";
    painelRestauracao.classList.add("hidden");
    backupParaRestaurar = null;
    try {
      backupParaRestaurar = validarBackupBanco(JSON.parse(await arquivo.text()));
      const colecoes = Object.entries(backupParaRestaurar.colecoes);
      statusRestauracao.textContent = `Arquivo válido: ${colecoes.length} coleção(ões), ${backupParaRestaurar.totalDocumentos ?? colecoes.reduce((total, [, documentos]) => total + documentos.length, 0)} documento(s).`;
      painelRestauracao.innerHTML = `<div class="admin-collections-heading"><div><h3>Coleções disponíveis para restaurar</h3><p>Marque o que deseja repor. As coleções selecionadas serão substituídas pelo conteúdo do arquivo.</p></div><label class="checkbox-row"><input type="checkbox" id="admin-select-all-restore"><span>Selecionar todas</span></label></div><div class="admin-collection-options">${colecoes.map(([nome, documentos]) => `<label class="checkbox-row"><input type="checkbox" name="admin-collection-restore" value="${escaparHtml(nome)}"><span>${escaparHtml(nome)}<small>${documentos.length} documento(s) no backup</small></span></label>`).join("")}</div><p id="admin-restore-selection-status" class="admin-action-status" aria-live="polite">Nenhuma coleção selecionada para restauração.</p><button type="button" class="button button-primary" id="admin-restore-submit" disabled>Restaurar coleções selecionadas</button>`;
      painelRestauracao.classList.remove("hidden");
      const caixaRestaurarTodas = painelRestauracao.querySelector("#admin-select-all-restore");
      const caixasRestaurar = [...painelRestauracao.querySelectorAll('[name="admin-collection-restore"]')];
      const botaoRestaurar = painelRestauracao.querySelector("#admin-restore-submit");
      const statusSelecaoRestauracao = painelRestauracao.querySelector("#admin-restore-selection-status");
      const colecoesRestaurar = () => caixasRestaurar.filter((caixa) => caixa.checked).map((caixa) => caixa.value);
      const atualizarRestauracao = () => {
        const selecionadas = colecoesRestaurar();
        caixaRestaurarTodas.checked = selecionadas.length === caixasRestaurar.length;
        caixaRestaurarTodas.indeterminate = selecionadas.length > 0 && selecionadas.length < caixasRestaurar.length;
        botaoRestaurar.disabled = selecionadas.length === 0;
        statusSelecaoRestauracao.textContent = selecionadas.length ? `${selecionadas.length} coleção(ões) selecionada(s) para restauração.` : "Nenhuma coleção selecionada para restauração.";
      };
      caixaRestaurarTodas.addEventListener("change", () => {
        caixasRestaurar.forEach((caixa) => { caixa.checked = caixaRestaurarTodas.checked; });
        atualizarRestauracao();
      });
      caixasRestaurar.forEach((caixa) => caixa.addEventListener("change", atualizarRestauracao));
      botaoRestaurar.addEventListener("click", () => {
        const selecionadas = colecoesRestaurar();
        if (!backupParaRestaurar || !selecionadas.length) return;
        abrirConfirmacaoRestauracao(contexto, backupParaRestaurar, selecionadas, {
          aoProgredir: (resultado) => { statusRestauracao.textContent = `Restaurando ${resultado.colecao}: ${resultado.totalRestaurado} documento(s) gravados, ${resultado.totalRemovido} removidos.`; },
          aoConcluir: (resultado) => {
            statusRestauracao.textContent = `Restauração concluída: ${resultado.totalRestaurado} documento(s) gravados e ${resultado.totalRemovido} removidos das coleções selecionadas.`;
            mostrarToast("Backup restaurado nas coleções selecionadas.");
          },
          aoFalhar: (erro) => {
            statusRestauracao.textContent = `A restauração parou: ${erro.message}`;
            mostrarToast(erro.message, "erro");
          }
        });
      });
    } catch (erro) {
      statusRestauracao.textContent = erro.message;
      mostrarToast(erro.message, "erro");
    } finally {
      arquivoBackup.value = "";
    }
  });

  botaoBackup.addEventListener("click", async () => {
    const nomesBackup = colecoesSelecionadas(caixasBackup);
    if (!nomesBackup.length) return mostrarToast("Selecione as coleções para incluir no backup.", "erro");
    botaoBackup.disabled = true;
    botaoBackup.textContent = "Preparando backup…";
    statusBackup.textContent = `Lendo ${nomesBackup.length} coleção(ões) do Firestore…`;
    try {
      const backup = await criarBackupBanco(contexto.perfil, nomesBackup);
      const blob = new Blob([JSON.stringify(backup, null, 2)], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `siguan-backup-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
      document.body.append(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      colecoesDoBackupAtual = new Set(nomesBackup);
      backupConfirmadoParaExclusao = false;
      statusBackup.textContent = `Backup baixado: ${nomesBackup.length} coleção(ões), ${backup.totalDocumentos} documento(s). Guarde o arquivo em local seguro; confirme abaixo antes de excluir.`;
      atualizarSelecao();
      if (podeExcluir) abrirConfirmacaoBackup(statusBackup, () => {
        backupConfirmadoParaExclusao = true;
        atualizarSelecao();
      });
      atualizarSelecao();
      mostrarToast("Backup do Firestore baixado.");
    } catch (erro) {
      statusBackup.textContent = erro.message;
      mostrarToast(erro.message, "erro");
    } finally {
      botaoBackup.textContent = "Baixar backup selecionado";
      atualizarSelecao();
    }
  });

  botaoExcluir?.addEventListener("click", () => {
    const selecionadas = colecoesSelecionadas(caixasExclusao);
    if (!selecionadas.length) return mostrarToast("Selecione pelo menos uma coleção para excluir.", "erro");
    if (selecionadas.some((nome) => !colecoesDoBackupAtual.has(nome)) || !backupConfirmadoParaExclusao) return mostrarToast("Faça o backup e confirme que guardou o arquivo antes de excluir.", "erro");
    abrirConfirmacao(contexto, selecionadas, {
      aoProgredir: (resultado) => { statusExclusao.textContent = `Exclusão em andamento: ${resultado.totalExcluido} documento(s) removidos.`; },
      aoConcluir: (total) => {
        const removeuPerfil = selecionadas.includes("usuarios");
        const mensagemConclusao = `Concluído: ${total} documento(s) removidos nas coleções selecionadas.${removeuPerfil ? " O perfil atual também foi apagado." : ""}`;
        selecionadas.forEach((nome) => colecoesDoBackupAtual.delete(nome));
        caixasExclusao.forEach((caixa) => { if (selecionadas.includes(caixa.value)) caixa.checked = false; });
        atualizarSelecao();
        statusExclusao.textContent = mensagemConclusao;
        mostrarToast(removeuPerfil ? "Coleções excluídas. A sessão atual perdeu o perfil salvo no sistema." : "Coleções selecionadas excluídas.");
      },
      aoFalhar: (erro) => {
        statusExclusao.textContent = erro.message;
        mostrarToast(erro.message, "erro");
      }
    });
  });
}

function montarSeletorColecoes(tipo, titulo, descricao) {
  const backup = tipo === "backup";
  const sufixo = backup ? "backup" : "exclusao";
  const nomeInput = backup ? "admin-collection-backup" : "admin-collection-exclusao";
  const textoInicial = backup ? "Nenhuma coleção selecionada para backup." : "Nenhuma coleção selecionada para exclusão.";
  return `<section class="panel admin-collections"><div class="admin-collections-heading"><div><h3>${titulo}</h3><p>${descricao}</p></div><label class="checkbox-row"><input type="checkbox" id="admin-select-all-${sufixo}"><span>Selecionar todas</span></label></div><div class="admin-collection-options">${COLECOES_ADMINISTRACAO.map((nome) => `<label class="checkbox-row"><input type="checkbox" name="${nomeInput}" value="${escaparHtml(nome)}"><span>${escaparHtml(nome)}</span></label>`).join("")}</div><p id="admin-${backup ? "backup" : "delete"}-selection-status" class="admin-action-status" aria-live="polite">${textoInicial}</p></section>`;
}

function abrirConfirmacaoBackup(status, aoConfirmar) {
  abrirModal("Confirme o backup", `<form id="form-confirmar-backup" class="form-stack"><p class="warning-note">O arquivo de backup foi baixado pelo navegador. Guarde-o em local seguro antes de excluir qualquer dado.</p><label class="checkbox-row"><input type="checkbox" name="backup-guardado" required><span>Confirmei que o backup foi baixado e está guardado em local seguro.</span></label><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-confirmacao-backup">Cancelar</button><button type="submit" class="button button-primary">Confirmar backup</button></div></form>`);
  const form = document.getElementById("form-confirmar-backup");
  form.querySelector("#cancelar-confirmacao-backup").addEventListener("click", fecharModal);
  form.addEventListener("submit", (evento) => {
    evento.preventDefault();
    if (!form.reportValidity()) return;
    fecharModal();
    aoConfirmar();
    status.textContent += " Backup confirmado para esta sessão.";
    mostrarToast("Backup confirmado. A exclusão só será liberada para as coleções incluídas.");
  });
}

function abrirConfirmacao(contexto, nomesSelecionados, eventos) {
  const removePerfil = nomesSelecionados.includes("usuarios");
  abrirModal("Confirmar exclusão das coleções", `<form id="form-apagar-banco" class="form-stack"><p class="warning-note">Serão apagados os documentos destas coleções: <strong>${nomesSelecionados.map(escaparHtml).join(", ")}</strong>. Esta ação não pode ser desfeita.${removePerfil ? " A coleção usuarios também contém o perfil atual." : ""}</p><label>Digite <strong>${FRASE_CONFIRMACAO}</strong> para confirmar<input name="confirmacao" autocomplete="off" required></label><label class="checkbox-row"><input type="checkbox" name="aceite" required><span>Baixei e conferi o backup; entendo que os dados selecionados serão removidos.</span></label><div id="admin-delete-progress" class="info-note" aria-live="polite">A operação só começa após a confirmação.</div><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-apagar-banco">Cancelar</button><button type="submit" class="button button-danger">Apagar definitivamente</button></div></form>`);
  const form = document.getElementById("form-apagar-banco");
  const progresso = form.querySelector("#admin-delete-progress");
  form.querySelector("#cancelar-apagar-banco").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!form.reportValidity()) return;
    if (form.elements.confirmacao.value.trim() !== FRASE_CONFIRMACAO) {
      progresso.textContent = `A frase não confere. Digite exatamente: ${FRASE_CONFIRMACAO}.`;
      form.elements.confirmacao.focus();
      return;
    }
    const botao = form.querySelector('[type="submit"]');
    botao.disabled = true;
    form.querySelector("#cancelar-apagar-banco").disabled = true;
    progresso.textContent = "Iniciando a exclusão…";
    try {
      const total = await apagarBancoDoSistema(contexto.perfil, contexto.usuario.uid, nomesSelecionados, (resultado) => {
        progresso.textContent = `Excluídos ${resultado.totalExcluido} documento(s); coleção atual: ${resultado.colecao}.`;
        eventos.aoProgredir(resultado);
      });
      fecharModal();
      eventos.aoConcluir(total);
    } catch (erro) {
      progresso.textContent = erro.message;
      botao.disabled = false;
      form.querySelector("#cancelar-apagar-banco").disabled = false;
      eventos.aoFalhar(erro);
    }
  });
}

function abrirConfirmacaoRestauracao(contexto, backup, nomesSelecionados, eventos) {
  const podeAfetarPerfil = nomesSelecionados.includes("usuarios");
  abrirModal("Confirmar restauração", `<form id="form-restaurar-banco" class="form-stack"><p class="warning-note">As coleções selecionadas serão substituídas pelos dados do backup: <strong>${nomesSelecionados.map(escaparHtml).join(", ")}</strong>. Documentos atuais ausentes no arquivo serão removidos.${podeAfetarPerfil ? " A coleção usuarios pode substituir ou remover o perfil atual." : ""}</p><label>Digite <strong>${FRASE_RESTAURACAO}</strong> para confirmar<input name="confirmacao" autocomplete="off" required></label><label class="checkbox-row"><input type="checkbox" name="aceite" required><span>Conferi o projeto e entendo que os documentos atuais dessas coleções serão substituídos.</span></label><div id="admin-restore-progress" class="info-note" aria-live="polite">Projeto do backup: ${escaparHtml(backup.projeto)}.</div><div class="modal-actions"><button type="button" class="button button-secondary" id="cancelar-restauracao">Cancelar</button><button type="submit" class="button button-primary">Restaurar definitivamente</button></div></form>`);
  const form = document.getElementById("form-restaurar-banco");
  const progresso = form.querySelector("#admin-restore-progress");
  form.querySelector("#cancelar-restauracao").addEventListener("click", fecharModal);
  form.addEventListener("submit", async (evento) => {
    evento.preventDefault();
    if (!form.reportValidity()) return;
    if (form.elements.confirmacao.value.trim() !== FRASE_RESTAURACAO) {
      progresso.textContent = `A frase não confere. Digite exatamente: ${FRASE_RESTAURACAO}.`;
      form.elements.confirmacao.focus();
      return;
    }
    const botao = form.querySelector('[type="submit"]');
    botao.disabled = true;
    form.querySelector("#cancelar-restauracao").disabled = true;
    progresso.textContent = "Iniciando a restauração…";
    try {
      const resultado = await restaurarBackupBanco(contexto.perfil, contexto.usuario.uid, backup, nomesSelecionados, (atualizacao) => {
        progresso.textContent = `Coleção ${atualizacao.colecao}: ${atualizacao.totalRestaurado} gravados, ${atualizacao.totalRemovido} removidos.`;
        eventos.aoProgredir(atualizacao);
      });
      fecharModal();
      eventos.aoConcluir(resultado);
    } catch (erro) {
      progresso.textContent = erro.message;
      botao.disabled = false;
      form.querySelector("#cancelar-restauracao").disabled = false;
      eventos.aoFalhar(erro);
    }
  });
}

