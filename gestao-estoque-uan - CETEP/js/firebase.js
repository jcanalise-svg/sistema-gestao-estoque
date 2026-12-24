/* Inicializa e exporta as instâncias únicas do Firebase usadas no aplicativo. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { firebaseConfig } from "../firebase-config.js";

const obrigatorios = ["apiKey", "authDomain", "projectId", "appId"];
const faltando = obrigatorios.filter((campo) => !firebaseConfig[campo] || firebaseConfig[campo].startsWith("SEU_") || firebaseConfig[campo] === "SUA_API_KEY_PUBLICA");
if (faltando.length) {
  console.warn(`Configure firebase-config.js. Campos pendentes: ${faltando.join(", ")}.`);
}

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
