/* Inicializa e exporta as instâncias únicas do Firebase usadas no aplicativo. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { connectFirestoreEmulator, getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "../firebase-config.js";

// Localhost usa os emuladores; o site publicado usa o Firebase real.
const usaEmuladoresLocais = ["localhost", "127.0.0.1", "::1"].includes(location.hostname);

const configuracaoAplicacao = usaEmuladoresLocais
  ? { ...firebaseConfig, apiKey: "demo-key", authDomain: "demo-uan-test.firebaseapp.com", projectId: "demo-uan-test" }
  : firebaseConfig;

const obrigatorios = ["apiKey", "authDomain", "projectId", "appId"];
const faltando = obrigatorios.filter((campo) => !firebaseConfig[campo] || firebaseConfig[campo].startsWith("SEU_") || firebaseConfig[campo] === "SUA_API_KEY_PUBLICA");
if (faltando.length) {
  console.warn(`Configure firebase-config.js. Campos pendentes: ${faltando.join(", ")}.`);
}

const app = initializeApp(configuracaoAplicacao);
export const auth = getAuth(app);
export const db = getFirestore(app);
if (usaEmuladoresLocais) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099");
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
