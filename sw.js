/* Cache básico do shell PWA; chamadas Firebase permanecem em rede. */
const CACHE_NAME = "gestao-estoque-uan-v70";
const ARQUIVOS_APP = [
  "/", "/index.html", "/manifest.webmanifest",
  "/css/base.css", "/css/layout.css", "/css/components.css", "/css/pages.css",
  "/js/main.js", "/js/controllers/app.js", "/js/controllers/modulos.js", "/js/controllers/fichasTecnicas.js", "/js/controllers/planejamentoCardapios.js", "/js/controllers/referenciasFTP.js", "/js/controllers/administracao.js", "/js/models/equipeDesenvolvedora.js", "/js/models/referenciasFTP.js", "/js/models/associacoesReferenciasFTP.js", "/js/models/administracao.js", "/js/firebase.js", "/js/config.js", "/js/config/rotas.js",
  "/js/models/auth.js", "/js/models/alimentos.js", "/js/models/lotes.js", "/js/models/fichasTecnicas.js", "/js/models/cardapios.js", "/js/models/notasEntrada.js", "/js/models/funcionarios.js", "/js/models/catalogos.js", "/js/models/notificacoesValidade.js", "/js/models/perfil.js",
  "/js/views/modal.js", "/js/views/toast.js", "/js/views/formularios.js",
  "/js/controllers/login.js", "/js/controllers/perfil.js", "/js/controllers/visaoGeral.js", "/js/controllers/alimentos.js", "/js/controllers/estoquePorLote.js", "/js/controllers/importarEstoque.js", "/js/controllers/conferenciaRecebimento.js", "/js/controllers/movimentacoes.js", "/js/controllers/funcionarios.js", "/js/controllers/catalogos.js", "/js/controllers/tabelaTaco.js", "/js/controllers/desenvolvedores.js", "/js/controllers/relatorios.js",
  "/js/views/anotacoes.js", "/js/utils/datas.js", "/js/utils/formatacao.js", "/js/utils/fichasTecnicas.js", "/js/utils/referenciasFTP.js", "/js/utils/referenciasBaseUAN.js", "/js/utils/avatars.js", "/js/utils/permissoes.js", "/js/utils/validacao.js", "/js/utils/sanitizar.js", "/js/utils/estoque.js", "/js/utils/erros.js", "/js/utils/tabelaTaco.js", "/js/models/tabelaTaco.js",
  "/firebase-config.js", "/seed.js", "/images/cetep-logo.jpeg", "/icons/icon-192.png", "/icons/icon-512.png", "/js/utils/ordenacao.js", "/js/utils/ordenacaoLotes.js", "/js/utils/ordenacaoMovimentacoes.js", "/js/utils/conferencia.js", "/js/utils/csv.js", "/js/utils/modeloPlanilha.js", "/js/utils/planilhaEstoque.js", "/js/vendor/xlsx.mjs"
];

self.addEventListener("install", (evento) => {
  evento.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ARQUIVOS_APP)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (evento) => {
  evento.waitUntil(caches.keys().then((chaves) => Promise.all(chaves.filter((chave) => chave !== CACHE_NAME).map((chave) => caches.delete(chave)))).then(() => self.clients.claim()));
});
self.addEventListener("fetch", (evento) => {
  const url = new URL(evento.request.url);
  if (evento.request.method !== "GET" || url.origin !== self.location.origin) return;
  const chavesSensíveis = [...url.searchParams.keys()].filter((chave) => ["email", "password", "senha"].includes(chave.toLowerCase()));
  if (evento.request.mode === "navigate" && chavesSensíveis.length) {
    chavesSensíveis.forEach((chave) => url.searchParams.delete(chave));
    evento.respondWith(fetch(url.href, { credentials: "same-origin", cache: "no-store" }));
    return;
  }
  evento.respondWith(fetch(evento.request).then((resposta) => {
    if (resposta.ok && !url.pathname.endsWith("/sw.js")) {
      const copia = resposta.clone(); caches.open(CACHE_NAME).then((cache) => cache.put(evento.request, copia));
    }
    return resposta;
  }).catch(async () => (await caches.match(evento.request)) || (evento.request.mode === "navigate" ? caches.match("/index.html") : Response.error())));
});

self.addEventListener("notificationclick", (evento) => {
  evento.notification.close();
  evento.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((janelas) => {
    const janelaAberta = janelas.find((cliente) => new URL(cliente.url).origin === self.location.origin);
    if (janelaAberta) return janelaAberta.focus();
    return self.clients.openWindow("/");
  }));
});

