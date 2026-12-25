/* Converte códigos comuns do Firebase em mensagens compreensíveis para a equipe. */
const MENSAGENS = Object.freeze({
  "permission-denied": "Você não tem permissão para esta operação. Solicite acesso ao Gestor da UAN.",
  "unavailable": "O serviço está temporariamente indisponível. Verifique a conexão e tente novamente.",
  "deadline-exceeded": "A operação demorou mais que o esperado. Tente novamente.",
  "network-request-failed": "Falha de conexão. Verifique sua internet e tente novamente.",
  "not-found": "O registro não foi encontrado. Atualize a tela e tente novamente.",
  "already-exists": "Este registro já existe.",
  "unauthenticated": "Sua sessão expirou. Entre novamente no sistema."
});

export function mensagemErroFirebase(erro) {
  if (erro?.code && MENSAGENS[erro.code]) return MENSAGENS[erro.code];
  if (erro?.code) return "Não foi possível concluir a operação. Tente novamente.";
  return erro?.message || "Ocorreu um erro inesperado. Tente novamente.";
}
