/* Inicializa e exporta as instâncias únicas do Firebase usadas no aplicativo. */
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js";
import { connectAuthEmulator, getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js";
import { connectFirestoreEmulator, getFirestore } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js";
import { connectStorageEmulator, getStorage } from "https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js";
import { firebaseConfig } from "../firebase-config.js";

const hostname = location.hostname;
const emuladorAndroid = hostname === "10.0.2.2";
export const usaEmuladores = ["localhost", "127.0.0.1", "::1"].includes(hostname) || emuladorAndroid;
const hostEmulador = emuladorAndroid ? "10.0.2.2" : "127.0.0.1";

const obrigatorios = ["apiKey", "authDomain", "projectId", "appId"];
const faltando = obrigatorios.filter((campo) => !firebaseConfig[campo] || firebaseConfig[campo].startsWith("SEU_") || firebaseConfig[campo] === "SUA_API_KEY_PUBLICA");
if (faltando.length) {
  console.warn(`Configure firebase-config.js. Campos pendentes: ${faltando.join(", ")}.`);
}

const configApp = usaEmuladores
  ? { ...firebaseConfig, apiKey: "demo-key", authDomain: "demo-uan-test.firebaseapp.com", projectId: "demo-uan-test", storageBucket: "demo-uan-test.appspot.com" }
  : firebaseConfig;

const app = initializeApp(configApp);
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
if (usaEmuladores) {
  connectAuthEmulator(auth, `http://${hostEmulador}:9099`);
  connectFirestoreEmulator(db, hostEmulador, 8081);
  connectStorageEmulator(storage, hostEmulador, 9199);
}
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });
