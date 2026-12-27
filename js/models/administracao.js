import { collection, doc, GeoPoint, getDocs, Timestamp, writeBatch } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { db } from "../firebase.js";
import { APP_NAME, COLECOES } from "../config.js";
import { temPermissao } from "../utils/permissoes.js";

export const COLECOES_ADMINISTRACAO = Object.freeze([...new Set(Object.values(COLECOES))]);
const EMAIL_USUARIO_PROTEGIDO = "nutrifyalimentos@gmail.com";

function exigirPermissao(perfil, permissao) {
  if (!temPermissao(perfil, permissao)) throw new Error("Seu perfil não tem permissão para esta ação administrativa.");
  if (permissao !== "database_backup" && !temPermissao(perfil, "database_backup")) {
    throw new Error("Esta ação exige também a permissão de backup do banco de dados.");
  }
}

function serializarValor(valor) {
  if (valor === null || valor === undefined || typeof valor !== "object") return valor;
  if (typeof valor.toDate === "function") {
    const data = valor.toDate();
    return { __tipo: "Timestamp", valor: data.toISOString() };
  }
  if (valor instanceof Date) return { __tipo: "Date", valor: valor.toISOString() };
  if (Array.isArray(valor)) return valor.map(serializarValor);
  if (typeof valor.latitude === "number" && typeof valor.longitude === "number") {
    return { __tipo: "GeoPoint", latitude: valor.latitude, longitude: valor.longitude };
  }
  return Object.fromEntries(Object.entries(valor).map(([chave, item]) => [chave, serializarValor(item)]));
}

function desserializarValor(valor) {
  if (valor === null || valor === undefined || typeof valor !== "object") return valor;
  if (Array.isArray(valor)) return valor.map(desserializarValor);
  if (valor.__tipo === "Timestamp") {
    const data = new Date(valor.valor);
    if (!Number.isFinite(data.getTime())) throw new Error("O backup contém um horário inválido.");
    return Timestamp.fromDate(data);
  }
  if (valor.__tipo === "Date") {
    const data = new Date(valor.valor);
    if (!Number.isFinite(data.getTime())) throw new Error("O backup contém uma data inválida.");
    return data;
  }
  if (valor.__tipo === "GeoPoint") {
    if (!Number.isFinite(valor.latitude) || !Number.isFinite(valor.longitude)) throw new Error("O backup contém uma coordenada inválida.");
    return new GeoPoint(valor.latitude, valor.longitude);
  }
  return Object.fromEntries(Object.entries(valor).map(([chave, item]) => [chave, desserializarValor(item)]));
}

export function validarBackupBanco(backup) {
  if (!backup || backup.formato !== "siguan-firestore-json-v1" || typeof backup.colecoes !== "object" || Array.isArray(backup.colecoes)) {
    throw new Error("O arquivo não é um backup JSON válido do SIGUAN.");
  }
  if (backup.projeto !== db.app.options.projectId) {
    throw new Error(`Este backup pertence ao projeto ${backup.projeto || "desconhecido"}, mas o sistema está conectado a ${db.app.options.projectId}.`);
  }
  const nomes = Object.keys(backup.colecoes);
  if (!nomes.length || nomes.some((nome) => !COLECOES_ADMINISTRACAO.includes(nome))) {
    throw new Error("O backup não contém coleções reconhecidas pelo SIGUAN.");
  }
  for (const nome of nomes) {
    const documentos = backup.colecoes[nome];
    if (!Array.isArray(documentos)) throw new Error(`A coleção ${nome} tem um formato inválido no backup.`);
    const ids = new Set();
    for (const registro of documentos) {
      if (!registro || typeof registro.id !== "string" || !registro.id || registro.id.includes("/")
        || !registro.dados || typeof registro.dados !== "object" || Array.isArray(registro.dados) || ids.has(registro.id)) {
        throw new Error(`Há um documento inválido na coleção ${nome}.`);
      }
      ids.add(registro.id);
    }
  }
  return backup;
}

export async function criarBackupBanco(perfil, nomesSelecionados = COLECOES_ADMINISTRACAO) {
  exigirPermissao(perfil, "database_backup");
  if (!Array.isArray(nomesSelecionados) || nomesSelecionados.length === 0) {
    throw new Error("Selecione pelo menos uma coleção para incluir no backup.");
  }
  const selecionados = [...new Set(nomesSelecionados)];
  if (selecionados.some((nome) => !COLECOES_ADMINISTRACAO.includes(nome))) {
    throw new Error("A seleção contém uma coleção que não pertence ao SIGUAN.");
  }
  const colecoes = {};
  let totalDocumentos = 0;
  for (const nome of selecionados) {
    const snapshot = await getDocs(collection(db, nome));
    colecoes[nome] = snapshot.docs.map((registro) => ({
      id: registro.id,
      dados: serializarValor(registro.data())
    }));
    totalDocumentos += snapshot.size;
  }
  return {
    sistema: APP_NAME,
    formato: "siguan-firestore-json-v1",
    projeto: db.app.options.projectId,
    criadoEm: new Date().toISOString(),
    totalDocumentos,
    colecoesIncluidas: selecionados,
    colecoes
  };
}

export async function apagarBancoDoSistema(perfil, usuarioUid, nomesSelecionados, aoAtualizar = () => {}) {
  exigirPermissao(perfil, "database_delete");
  if (!usuarioUid) throw new Error("Não foi possível validar a sessão atual.");
  if (!Array.isArray(nomesSelecionados) || nomesSelecionados.length === 0) {
    throw new Error("Selecione pelo menos uma coleção para excluir.");
  }

  const selecionados = [...new Set(nomesSelecionados)];
  if (selecionados.some((nome) => !COLECOES_ADMINISTRACAO.includes(nome))) {
    throw new Error("A seleção contém uma coleção que não pertence ao SIGUAN.");
  }
  if (selecionados.includes(COLECOES.usuarios)) {
    const usuarios = await getDocs(collection(db, COLECOES.usuarios));
    const usuarioProtegido = usuarios.docs.find((registro) =>
      String(registro.data()?.email || "").trim().toLowerCase() === EMAIL_USUARIO_PROTEGIDO
    );
    if (usuarioProtegido) {
      throw new Error(`Exclusão cancelada: a coleção usuarios contém a conta protegida ${EMAIL_USUARIO_PROTEGIDO}. Esta conta não deve ser excluída pela Administração geral.`);
    }
  }
  const nomes = selecionados.filter((nome) => nome !== COLECOES.usuarios);
  if (selecionados.includes(COLECOES.usuarios)) nomes.push(COLECOES.usuarios);
  let totalExcluido = 0;
  const tamanhoLote = 400;

  for (const nome of nomes) {
    const snapshot = await getDocs(collection(db, nome));
    const documentos = [...snapshot.docs];
    if (nome === COLECOES.usuarios) {
      documentos.sort((a, b) => Number(a.id === usuarioUid) - Number(b.id === usuarioUid));
    }
    for (let inicio = 0; inicio < documentos.length; inicio += tamanhoLote) {
      const lote = documentos.slice(inicio, inicio + tamanhoLote);
      const batch = writeBatch(db);
      lote.forEach((registro) => batch.delete(doc(db, nome, registro.id)));
      await batch.commit();
      totalExcluido += lote.length;
      aoAtualizar({ colecao: nome, totalExcluido });
    }
  }
  return totalExcluido;
}

export async function restaurarBackupBanco(perfil, usuarioUid, backup, nomesSelecionados, aoAtualizar = () => {}) {
  exigirPermissao(perfil, "database_restore");
  if (!usuarioUid) throw new Error("Não foi possível validar a sessão atual.");
  validarBackupBanco(backup);
  if (!Array.isArray(nomesSelecionados) || nomesSelecionados.length === 0) {
    throw new Error("Selecione pelo menos uma coleção para restaurar.");
  }
  const selecionados = [...new Set(nomesSelecionados)];
  if (selecionados.some((nome) => !Object.hasOwn(backup.colecoes, nome))) {
    throw new Error("A seleção inclui uma coleção que não existe no arquivo de backup.");
  }

  let totalRestaurado = 0;
  let totalRemovido = 0;
  const tamanhoLote = 400;
  for (const nome of selecionados) {
    const atual = await getDocs(collection(db, nome));
    const documentosBackup = backup.colecoes[nome];
    const idsBackup = new Set(documentosBackup.map((registro) => registro.id));
    const operacoes = [
      ...atual.docs.filter((registro) => !idsBackup.has(registro.id)).map((registro) => ({ tipo: "excluir", id: registro.id })),
      ...documentosBackup.map((registro) => ({ tipo: "definir", id: registro.id, dados: desserializarValor(registro.dados) }))
    ];
    if (nome === COLECOES.usuarios) {
      operacoes.sort((a, b) => Number(a.id === usuarioUid) - Number(b.id === usuarioUid));
    }

    for (let inicio = 0; inicio < operacoes.length; inicio += tamanhoLote) {
      const lote = operacoes.slice(inicio, inicio + tamanhoLote);
      const batch = writeBatch(db);
      for (const operacao of lote) {
        const referencia = doc(db, nome, operacao.id);
        if (operacao.tipo === "excluir") batch.delete(referencia);
        else batch.set(referencia, operacao.dados);
      }
      await batch.commit();
      totalRemovido += lote.filter((operacao) => operacao.tipo === "excluir").length;
      totalRestaurado += lote.filter((operacao) => operacao.tipo === "definir").length;
      aoAtualizar({ colecao: nome, totalRestaurado, totalRemovido });
    }
  }
  return { totalRestaurado, totalRemovido };
}

