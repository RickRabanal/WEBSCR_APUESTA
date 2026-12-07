// Datos de Caja Fácil. Dos implementaciones con la misma interfaz:
//  - Firebase (Google + Firestore): datos en la nube, sincronizados entre celulares.
//  - Demo (?demo=1): datos solo en este navegador, para probar o mostrar la app sin cuenta.
const SDK = 'https://www.gstatic.com/firebasejs/12.19.0/';

// En Firebase Hosting (cajafacil.web.app) el login usa el mismo dominio de la página:
// así Safari/iPhone no bloquea el inicio de sesión. En otros sitios usa el dominio por defecto.
const HOST = typeof location !== 'undefined' ? location.hostname : '';
const MISMO_DOMINIO = /\.(web\.app|firebaseapp\.com)$/.test(HOST);

export const firebaseConfig = {
  apiKey: 'AIzaSyBVKBIoWkGA8xVjsMkiqmRf6w8nsY_g7Y4',
  authDomain: MISMO_DOMINIO ? HOST : 'caja-facil-9db2d.firebaseapp.com',
  projectId: 'caja-facil-9db2d',
  storageBucket: 'caja-facil-9db2d.firebasestorage.app',
  messagingSenderId: '763205331164',
  appId: '1:763205331164:web:f9e051e4a8ae87d1962c19'
};

const ESP = ['personal', 'negocio'];
const okEsp = (esp) => { if (!ESP.includes(esp)) throw new Error('Espacio no válido'); };

// ---------- PIN: PBKDF2 con sal, nunca se guarda el PIN en claro ----------
const b64 = (bytes) => btoa(String.fromCharCode(...bytes));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function pbkdf2(pin, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 100000, hash: 'SHA-256' }, base, 256);
  return b64(new Uint8Array(bits));
}
export async function hashPin(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return { salt: b64(salt), hash: await pbkdf2(pin, salt) };
}
export async function checkPin(pin, rec) {
  if (!rec || !rec.salt || !rec.hash) return false;
  return (await pbkdf2(pin, unb64(rec.salt))) === rec.hash;
}

// ---------- Backend Firebase ----------
async function firebaseBackend() {
  const [{ initializeApp }, A, F] = await Promise.all([
    import(SDK + 'firebase-app.js'), import(SDK + 'firebase-auth.js'), import(SDK + 'firebase-firestore.js')
  ]);
  const app = initializeApp(firebaseConfig);
  const auth = A.getAuth(app);
  auth.languageCode = 'es';
  let db;
  try {
    db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) });
  } catch (e) {
    db = F.initializeFirestore(app, {}); // navegador sin almacenamiento persistente
  }
  const provider = new A.GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const uid = () => { if (!auth.currentUser) throw new Error('Inicia sesión'); return auth.currentUser.uid; };
  const userDoc = () => F.doc(db, 'users', uid());
  const movsCol = (esp) => { okEsp(esp); return F.collection(db, 'users', uid(), 'espacios', esp, 'movs'); };
  const fromSnap = (snap) => snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    demo: false,
    onUser(cb) {
      return A.onAuthStateChanged(auth, (u) => cb(u ? { uid: u.uid, name: u.displayName || '', email: u.email || '', photo: u.photoURL || '' } : null));
    },
    // Solo ventana emergente: la redirección falla en Safari/iPhone porque bloquea el almacenamiento
    // entre sitios (la app está en github.io y el login en firebaseapp.com).
    async signIn() {
      try { await A.signInWithPopup(auth, provider); }
      catch (e) {
        if (e && (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')) return;
        throw e; // auth/popup-blocked: la app pide tocar de nuevo (la 2da vez ya no hay espera previa)
      }
    },
    async reauth() { await A.reauthenticateWithPopup(auth.currentUser, provider); },
    signOut() { return A.signOut(auth); },
    watchProfile(cb, onErr) {
      return F.onSnapshot(userDoc(), { includeMetadataChanges: true }, (s) => cb(s.exists() ? s.data() : {}, s.metadata.fromCache), onErr);
    },
    saveProfile(patch) { return F.setDoc(userDoc(), patch, { merge: true }); },
    watchMonth(esp, range, cb, onErr) {
      const q = F.query(movsCol(esp), F.where('fecha', '>=', range.from), F.where('fecha', '<=', range.to), F.orderBy('fecha', 'desc'));
      return F.onSnapshot(q, (s) => cb(fromSnap(s)), onErr);
    },
    async listRange(esp, from, to) {
      const q = F.query(movsCol(esp), F.where('fecha', '>=', from), F.where('fecha', '<=', to), F.orderBy('fecha', 'desc'));
      return fromSnap(await F.getDocs(q));
    },
    // Las escrituras no se esperan: con la caché local se guardan al instante y suben cuando hay señal.
    add(esp, mov) { const ref = F.doc(movsCol(esp)); F.setDoc(ref, mov).catch(report); return ref.id; },
    update(esp, id, mov) { F.setDoc(F.doc(movsCol(esp), id), mov).catch(report); },
    remove(esp, id) { F.deleteDoc(F.doc(movsCol(esp), id)).catch(report); }
  };
}

let reportFn = () => {};
function report(e) { reportFn(e); }
export function onWriteError(fn) { reportFn = fn; }

// ---------- Backend demo (solo este navegador) ----------
function demoBackend() {
  const KEY = 'cajafacil.demo';
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } };
  let state = Object.assign({ profile: {}, movs: { personal: [], negocio: [] }, user: null }, load());
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { report(e); } emit(); };
  let listeners = [];
  const emit = () => listeners.forEach((l) => l());
  const sub = (fn) => { listeners.push(fn); fn(); return () => { listeners = listeners.filter((x) => x !== fn); }; };
  let userCbs = [];
  const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const inRange = (m, from, to) => m.fecha >= from && m.fecha <= to;
  return {
    demo: true,
    onUser(cb) { userCbs.push(cb); cb(state.user); return () => { userCbs = userCbs.filter((x) => x !== cb); }; },
    async signIn() { state.user = { uid: 'demo', name: 'Modo demo', email: 'demo@prueba', photo: '' }; save(); userCbs.forEach((cb) => cb(state.user)); },
    async reauth() {},
    async signOut() { state.user = null; save(); userCbs.forEach((cb) => cb(null)); },
    watchProfile(cb) { return sub(() => cb(Object.assign({}, state.profile), false)); },
    async saveProfile(patch) { state.profile = Object.assign({}, state.profile, patch); save(); },
    watchMonth(esp, range, cb) { okEsp(esp); return sub(() => cb(state.movs[esp].filter((m) => inRange(m, range.from, range.to)))); },
    async listRange(esp, from, to) { okEsp(esp); return state.movs[esp].filter((m) => inRange(m, from, to)); },
    add(esp, mov) { okEsp(esp); const nid = id(); state.movs[esp].push(Object.assign({ id: nid }, mov)); save(); return nid; },
    update(esp, mid, mov) { okEsp(esp); state.movs[esp] = state.movs[esp].map((m) => (m.id === mid ? Object.assign({ id: mid }, mov) : m)); save(); },
    remove(esp, mid) { okEsp(esp); state.movs[esp] = state.movs[esp].filter((m) => m.id !== mid); save(); }
  };
}

export async function createBackend() {
  const demo = new URLSearchParams(location.search).has('demo');
  return demo ? demoBackend() : firebaseBackend();
}
