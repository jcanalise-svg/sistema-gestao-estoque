/* Autenticação e criação automática de perfis de usuário. */
import { createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithPopup, signOut, onAuthStateChanged, sendPasswordResetEmail, EmailAuthProvider, reauthenticateWithCredential, reauthenticateWithPopup, updatePassword, linkWithCredential } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { doc, getDoc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { auth, db, googleProvider } from "../firebase.js";
import { COLECOES, PERFIL, STATUS_USUARIO } from "../config.js";
import { textoLimpo } from "../utils/sanitizar.js";

export async function entrarComEmail(email, senha) {
  try {
    const credencial = await signInWithEmailAndPassword(auth, email.trim(), senha);
    return credencial.user;
  } catch (erro) {
    throw new Error(mensagemAuth(erro));
  }
}

export async function entrarComGoogle() {
  try {
    const credencial = await signInWithPopup(auth, googleProvider);
    return credencial.user;
  } catch (erro) {
    throw new Error(mensagemAuth(erro));
  }
}

export async function enviarEmailRedefinicao(email) {
  try {
    if (!email?.trim()) throw new Error("Informe seu e-mail para receber o link de redefinição.");
    await sendPasswordResetEmail(auth,email.trim());
  } catch (erro) { throw new Error(mensagemAuth(erro)); }
}

export async function enviarRedefinicaoSenhaGestor(perfilGestor, email) {
  try {
    if (perfilGestor?.role !== PERFIL.chefe || perfilGestor?.status !== STATUS_USUARIO.aprovado) {
      throw new Error("Somente um Gestor aprovado pode solicitar redefinição de senha para outros usuários.");
    }
    if (!email?.trim()) throw new Error("O usuário não tem um e-mail válido cadastrado.");
    await sendPasswordResetEmail(auth, email.trim());
  } catch (erro) {
    if (erro instanceof Error && !erro.code) throw erro;
    throw new Error(mensagemAuth(erro));
  }
}

export async function alterarSenha(usuario, senhaNova) {
  try {
    const provedores=usuario?.providerData?.map((item)=>item.providerId)||[];
    const credencial=EmailAuthProvider.credential(usuario.email,senhaNova);
    if(provedores.includes("password")) {
      await updatePassword(usuario,senhaNova);
      return;
    }
    if(provedores.includes("google.com")) {
      const sessao=await reauthenticateWithPopup(usuario,googleProvider);
      await linkWithCredential(sessao.user,credencial);
      return;
    }
    throw new Error("Este tipo de conta não permite trocar a senha por esta tela.");
  } catch(erro) {
    if(erro?.code === "auth/requires-recent-login") throw new Error("Por segurança, saia e entre novamente na conta antes de alterar a senha.");
    if(["auth/wrong-password","auth/invalid-credential","auth/invalid-login-credentials"].includes(erro?.code)) throw new Error("Não foi possível confirmar a conta para alterar a senha.");
    if(erro?.code==="auth/credential-already-in-use") throw new Error("Este e-mail já está vinculado a outra conta com senha.");
    throw new Error(mensagemAuth(erro));
  }
}

export async function cadastrarConta(dados) {
  try {
    let usuario;
    try {
      const credencial = await createUserWithEmailAndPassword(auth, dados.email.trim(), dados.password);
      usuario = credencial.user;
    } catch (erro) {
      // A autenticação pode ter criado a conta antes de uma falha ao gravar o
      // perfil pendente. Permite que a pessoa conclua a solicitação na tentativa seguinte.
      if (erro?.code !== "auth/email-already-in-use") throw erro;
      const credencial = await signInWithEmailAndPassword(auth, dados.email.trim(), dados.password);
      usuario = credencial.user;
    }

    const perfilExistente = await buscarPerfil(usuario.uid);
    if (!perfilExistente) await criarPerfilFuncionario(usuario, dados);
    return usuario;
  } catch (erro) {
    throw new Error(mensagemAuth(erro));
  }
}

export async function buscarPerfil(uid) {
  try {
    const referencia = doc(db, COLECOES.usuarios, uid);
    const snapshot = await getDoc(referencia);
    return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
  } catch (erro) {
    throw new Error(`Não foi possível verificar seu cadastro: ${mensagemAuth(erro)}`);
  }
}

export async function criarPerfilFuncionario(usuario, dados = {}) {
  try {
    const referencia = doc(db, COLECOES.usuarios, usuario.uid);
    const perfil = {
      nome: textoLimpo(dados.nome || usuario.displayName || "Funcionário", 120),
      email: textoLimpo(usuario.email || dados.email, 160),
      setor: textoLimpo(dados.setor, 80),
      cargo: textoLimpo(dados.cargo, 80),
      matricula: "",
      telefone: "",
      dataAdmissao: "",
      observacoes: "",
      anotacoesPessoais: "",
      fotoPath: "",
      role: PERFIL.funcionario,
      status: STATUS_USUARIO.pendente,
      permissions: {},
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };
    await setDoc(referencia, perfil);
    return { id: usuario.uid, ...perfil };
  } catch (erro) {
    throw new Error(`Não foi possível solicitar seu acesso: ${mensagemAuth(erro)}`);
  }
}
export async function sair() {
  try {
    await signOut(auth);
  } catch (erro) {
    throw new Error(`Não foi possível sair: ${mensagemAuth(erro)}`);
  }
}

export function observarAutenticacao(callback) {
  try {
    return onAuthStateChanged(auth, callback);
  } catch (erro) {
    throw new Error(`Não foi possível observar a sessão: ${mensagemAuth(erro)}`);
  }
}

export function mensagemAuth(erro) {
  const mensagens = {
    "auth/invalid-credential": "E-mail ou senha incorretos.",
    "auth/user-not-found": "Usuário não encontrado.",
    "auth/wrong-password": "E-mail ou senha incorretos.",
    "auth/email-already-in-use": "Este e-mail já possui cadastro.",
    "auth/weak-password": "A senha deve ter pelo menos 6 caracteres.",
    "auth/invalid-email": "Informe um e-mail válido.",
    "auth/popup-closed-by-user": "A janela de autenticação foi fechada.",
    "auth/popup-blocked": "O navegador bloqueou a janela de autenticação. Permita pop-ups e tente novamente.",
    "auth/operation-not-allowed": "Este método de login não está habilitado no Firebase Authentication.",
    "auth/network-request-failed": "Falha de conexão. Verifique sua internet e tente novamente.",
    "auth/too-many-requests": "Muitas tentativas. Aguarde e tente novamente.",
    "permission-denied": "Acesso não autorizado para esta operação.",
    "unavailable": "Serviço temporariamente indisponível. Tente novamente."
  };
  if (mensagens[erro?.code]) return mensagens[erro.code];
  if (erro?.code) return "Não foi possível concluir a autenticação. Tente novamente.";
  return erro?.message || "Ocorreu um erro inesperado.";
}

