import { createBackend, hashPin, checkPin, onWriteError } from './data.js';

const C = window.CajaCore;
const L = window.Licencia;
const V = window.VENTAS || { sitio: '' };
const $ = (id) => document.getElementById(id);
const PREF = 'cajafacil.prefs';
const LOCK_AFTER_MS = 2 * 60 * 1000;

let api = null, user = null, profile = null, profileReady = false;
let unlocked = false, hiddenAt = 0;
let esp = 'personal', ym = C.ym(C.today()), movs = [], unsubMonth = null, unsubProfile = null;
let pro = false, lic = null;
let editing = null; // { id?, tipo, cat, pago }
let tab = 'vHome';

// ---------- utilidades ----------
let tt;
function toast(msg) {
  const t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(tt); tt = setTimeout(() => t.classList.add('hidden'), 2600);
}
const esc = C.esc;
function prefs() { try { return JSON.parse(localStorage.getItem(PREF)) || {}; } catch (e) { return {}; } }
function savePrefs(p) { try { localStorage.setItem(PREF, JSON.stringify(Object.assign(prefs(), p))); } catch (e) {} }

const VIEWS = ['vLoading', 'vLogin', 'vPin', 'vHome', 'vAdd', 'vCharts', 'vSettings'];
function show(view) {
  VIEWS.forEach((v) => $(v).classList.toggle('hidden', v !== view));
  $('nav').classList.toggle('hidden', !['vHome', 'vCharts', 'vSettings'].includes(view));
  document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.tab === view));
  window.scrollTo(0, 0);
}
function goTab(v) {
  tab = v;
  if (v === 'vHome') renderHome();
  if (v === 'vCharts') renderCharts();
  if (v === 'vSettings') renderSettings();
  show(v);
}
function loading(msg, retry) {
  $('loadingMsg').textContent = msg; $('btnRetry').classList.toggle('hidden', !retry); show('vLoading');
}
function friendly(e) {
  const code = (e && e.code) || '';
  if (code.includes('network')) return 'Sin conexión. Revisa tu internet e intenta otra vez.';
  if (code.includes('unauthorized-domain')) return 'Este sitio no está autorizado en Firebase (Dominios autorizados).';
  if (code.includes('permission-denied')) return 'Sin permiso para leer tus datos. Revisa las reglas de Firestore.';
  if (code === 'auth/popup-blocked') return 'El navegador frenó la ventana de Google. Toca otra vez "Continuar con Google".';
  if (code.includes('popup')) return 'No se pudo abrir la ventana de Google. Toca otra vez el botón.';
  return (e && e.message) || 'Algo salió mal';
}

// ---------- PIN ----------
let pinMode = 'unlock', pinBuf = '', pinFirst = '', fails = 0, waitUntil = 0;
function openPin(mode) {
  pinMode = mode; pinBuf = ''; pinFirst = '';
  const t = { unlock: 'Escribe tu PIN', create: 'Crea tu PIN', confirm: 'Repite tu PIN' };
  $('pinTitle').textContent = t[mode];
  $('pinSub').textContent = mode === 'create' ? '4 números para proteger tu caja' : (user ? user.email : '');
  $('btnForgot').classList.toggle('hidden', mode !== 'unlock');
  drawDots(); show('vPin');
}
function drawDots() { [...$('dots').children].forEach((d, i) => d.classList.toggle('on', i < pinBuf.length)); }
function shake() { const d = $('dots'); d.classList.remove('shake'); void d.offsetWidth; d.classList.add('shake'); }
async function pinDone() {
  const pin = pinBuf; pinBuf = ''; drawDots();
  if (pinMode === 'create') { pinFirst = pin; pinMode = 'confirm'; $('pinTitle').textContent = 'Repite tu PIN'; return; }
  if (pinMode === 'confirm') {
    if (pin !== pinFirst) { shake(); toast('No coinciden. Crea tu PIN otra vez'); return openPin('create'); }
    const rec = await hashPin(pin);
    await api.saveProfile({ pin: rec }).catch((e) => toast(friendly(e)));
    profile = Object.assign({}, profile, { pin: rec });
    unlocked = true; toast('🔒 PIN guardado'); return enter();
  }
  if (Date.now() < waitUntil) { shake(); return toast('Espera ' + Math.ceil((waitUntil - Date.now()) / 1000) + ' segundos'); }
  if (await checkPin(pin, profile && profile.pin)) { fails = 0; unlocked = true; return enter(); }
  fails++; shake();
  if (fails >= 5) { waitUntil = Date.now() + 30000; fails = 0; toast('Muchos intentos. Espera 30 segundos'); }
  else toast('PIN incorrecto');
}
function pinKey(k) {
  if (k === 'del') { pinBuf = pinBuf.slice(0, -1); return drawDots(); }
  if (k === 'out') { if (confirm('¿Cerrar sesión?')) logout(); return; }
  if (pinBuf.length >= 4) return;
  pinBuf += k; drawDots();
  if (pinBuf.length === 4) setTimeout(pinDone, 120);
}
async function forgotPin() {
  if (!confirm('Para crear un PIN nuevo, vuelve a entrar con tu cuenta de Google.')) return;
  try { await api.reauth(); openPin('create'); }
  catch (e) { if (!String(e.code || '').includes('popup-closed')) toast(friendly(e)); }
}

// ---------- sesión ----------
async function logout() {
  if (unsubMonth) unsubMonth(); if (unsubProfile) unsubProfile();
  unsubMonth = unsubProfile = null; unlocked = false; profile = null; profileReady = false;
  await api.signOut().catch(() => {});
}

function onUser(u) {
  user = u;
  if (unsubProfile) { unsubProfile(); unsubProfile = null; }
  if (!u) { unlocked = false; profile = null; return show('vLogin'); }
  loading('Abriendo tu caja…');
  profileReady = false;
  unsubProfile = api.watchProfile((data, fromCache) => {
    profile = data;
    syncLicenses(data.lic);
    if (!profileReady) {
      // Sin datos y sin conexión: no asumir que es nuevo (no pisar el PIN guardado en la nube)
      if (!data.pin && fromCache) return loading('Conéctate a internet para abrir tu caja por primera vez en este celular.', true);
      profileReady = true;
      if (!data.pin) return openPin('create');
      if (!unlocked) return openPin('unlock');
      return enter();
    }
  }, (e) => loading(friendly(e), true));
}

// Atajo del ícono (Android): ?accion=in / ?accion=out abre directo la pantalla de anotar
let pendingAction = new URLSearchParams(location.search).get('accion');
function enter() {
  const p = prefs(); if (p.esp === 'negocio' || p.esp === 'personal') esp = p.esp;
  watchMonth(); goTab('vHome');
  if (pendingAction === 'in' || pendingAction === 'out') {
    const a = pendingAction; pendingAction = null;
    const q = new URLSearchParams(location.search); q.delete('accion');
    try { history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash); } catch (e) {}
    openAdd(a);
  }
}

// ---------- movimientos ----------
function watchMonth() {
  if (unsubMonth) unsubMonth();
  movs = []; renderHome();
  unsubMonth = api.watchMonth(esp, C.monthRange(ym), (list) => {
    movs = list;
    if (tab === 'vHome') renderHome();
    if (tab === 'vCharts') renderCharts();
  }, (e) => toast(friendly(e)));
}

function renderHome() {
  document.querySelectorAll('#seg button').forEach((b) => b.classList.toggle('on', b.dataset.esp === esp));
  $('mName').textContent = C.monthName(ym);
  $('mNext').style.visibility = ym >= C.ym(C.today()) ? 'hidden' : 'visible';
  const t = C.totals(movs);
  $('sNeto').textContent = C.formatSoles(t.neto, true);
  $('sNeto').className = 'big ' + (t.neto < 0 ? 'neg' : 'pos');
  $('sIn').textContent = C.formatSoles(t.in);
  $('sOut').textContent = C.formatSoles(t.out);
  const days = C.byDay(movs);
  $('list').innerHTML = days.length ? days.map((d) =>
    '<div class="day"><span>' + esc(C.dayLabel(d.fecha)) + '</span><span>' + C.formatSoles(d.neto, true) + '</span></div>' +
    d.movs.map((m) => {
      const c = C.cat(esp, m.tipo, m.cat), p = C.pago(m.pago);
      return '<div class="mov" data-id="' + esc(m.id) + '"><div class="em">' + c.emoji + '</div><div class="t"><div>' + esc(c.name) +
        '</div><div>' + p.emoji + ' ' + esc(p.name) + (m.nota ? ' · ' + esc(m.nota) : '') + '</div></div>' +
        '<div class="a ' + (m.tipo === 'in' ? 'pos' : 'neg') + '">' + (m.tipo === 'in' ? '+' : '−') + C.formatSoles(m.cents) + '</div></div>';
    }).join('')
  ).join('') : '<div class="empty">Aún no hay movimientos en ' + esc(C.monthName(ym).toLowerCase()) +
    '.<br>Toca <b>➕ Entró</b> o <b>➖ Salió</b> para anotar.</div>';
}

function openAdd(tipo, mov) {
  const cats = C.CATS[esp][tipo];
  editing = mov ? { id: mov.id, tipo, cat: mov.cat, pago: mov.pago } : { tipo, cat: cats[0][0], pago: 'efectivo' };
  $('addTitle').innerHTML = (tipo === 'in' ? '<span class="pos">➕ Entró</span>' : '<span class="neg">➖ Salió</span>') +
    ' <span class="muted">· ' + C.ESPACIOS[esp] + '</span>';
  $('fAmount').value = mov ? (mov.cents / 100).toFixed(2) : '';
  $('fDate').value = mov ? mov.fecha : (ym === C.ym(C.today()) ? C.today() : ym + '-01');
  $('fDate').max = C.today();
  $('fNote').value = mov ? mov.nota || '' : '';
  $('delWrap').classList.toggle('hidden', !mov);
  $('fCats').innerHTML = cats.map((c) => '<button class="tile" data-cat="' + c[0] + '"><span>' + c[1] + '</span>' + esc(c[2]) + '</button>').join('');
  $('fPagos').innerHTML = C.PAGOS.map((p) => '<button class="chip" data-pago="' + p[0] + '">' + p[1] + ' ' + esc(p[2]) + '</button>').join('');
  markForm(); show('vAdd');
  if (!mov) setTimeout(() => $('fAmount').focus(), 50);
}
function markForm() {
  document.querySelectorAll('#fCats .tile').forEach((b) => b.classList.toggle('on', b.dataset.cat === editing.cat));
  document.querySelectorAll('#fPagos .chip').forEach((b) => b.classList.toggle('on', b.dataset.pago === editing.pago));
}
function saveMov() {
  const cents = C.parseSoles($('fAmount').value);
  if (!cents) { toast('Escribe el monto. Ej: 12.50'); return $('fAmount').focus(); }
  let mov;
  try {
    mov = C.cleanMov({ tipo: editing.tipo, cents, cat: editing.cat, pago: editing.pago, nota: $('fNote').value, fecha: $('fDate').value });
  } catch (e) { return toast(e.message); }
  if (mov.fecha > C.today()) return toast('La fecha no puede ser futura');
  if (editing.id) api.update(esp, editing.id, mov); else api.add(esp, mov);
  const newYm = C.ym(mov.fecha);
  if (newYm !== ym) { ym = newYm; watchMonth(); }
  toast(editing.tipo === 'in' ? '✅ Entrada anotada' : '✅ Salida anotada');
  goTab('vHome');
}
function deleteMov() {
  if (!editing || !editing.id || !confirm('¿Borrar este movimiento?')) return;
  api.remove(esp, editing.id); toast('Borrado'); goTab('vHome');
}

// ---------- gráficos ----------
let trendKey = '';
function renderCharts() {
  $('cName').textContent = C.monthName(ym) + ' · ' + C.ESPACIOS[esp];
  $('cNext').style.visibility = ym >= C.ym(C.today()) ? 'hidden' : 'visible';
  const outs = C.groupBy(movs, 'out', (m) => m.cat);
  $('donut').innerHTML = C.donutSVG(outs, 190);
  $('legend').innerHTML = outs.length ? outs.map((g, i) => {
    const c = C.cat(esp, 'out', g.key);
    return '<div><i style="background:' + C.PALETTE[i % C.PALETTE.length] + '"></i>' + c.emoji + ' ' + esc(c.name) +
      ' <span class="muted">' + Math.round(g.pct * 100) + '%</span><b>' + C.formatSoles(g.cents) + '</b></div>';
  }).join('') : '<div class="muted center" style="justify-content:center">Sin salidas este mes</div>';
  const ins = C.groupBy(movs, 'in', (m) => m.pago);
  $('pagos').innerHTML = ins.length ? ins.map((g) => {
    const p = C.pago(g.key);
    return '<div class="hbar"><div class="l"><span>' + p.emoji + ' ' + esc(p.name) + '</span><b>' + C.formatSoles(g.cents) +
      ' <span class="muted">' + Math.round(g.pct * 100) + '%</span></b></div><div class="b"><i style="width:' + Math.max(2, g.pct * 100) + '%"></i></div></div>';
  }).join('') : '<div class="muted center" style="margin-top:10px">Sin entradas este mes</div>';

  $('trendVeil').classList.toggle('hidden', pro);
  const key = esp + ym + pro;
  if (!pro) { $('trend').innerHTML = C.barsSVG(C.byMonth([], ym, 6)); trendKey = ''; return; }
  if (trendKey === key) return;
  trendKey = key;
  const from = C.addMonths(ym, -5) + '-01', to = ym + '-31';
  api.listRange(esp, from, to).then((list) => {
    if (trendKey === key) $('trend').innerHTML = C.barsSVG(C.byMonth(list, ym, 6));
  }).catch((e) => toast(friendly(e)));
}

// ---------- PRO ----------
function refreshPro() {
  if (!L) return Promise.resolve();
  return L.status('caja').then((s) => { pro = s.pro; lic = s.lic; renderPro(); if (tab === 'vCharts') renderCharts(); }).catch(() => {});
}
function renderPro() {
  $('proBadge').textContent = pro ? 'PRO ⭐' : 'Gratis';
  $('proBuy').classList.toggle('hidden', pro);
  $('proInfo').textContent = pro
    ? 'Activada para ' + lic.name + (lic.exp ? ' · vence el ' + lic.exp : ' · de por vida') + '. Incluye gráficos de todos los meses y exportar a Excel.'
    : 'PRO: gráficos de los últimos meses y exportar a Excel.' + (lic && lic.expired ? ' (Tu código venció el ' + lic.exp + ')' : '');
}
// Las licencias se guardan también en la cuenta: al entrar en otro celular, el PRO ya está.
let syncedLic = '';
function syncLicenses(list) {
  if (!L || !Array.isArray(list) || list.join() === syncedLic) return;
  syncedLic = list.join();
  Promise.all(list.map((c) => L.activate(c, 'caja').catch(() => null))).then(refreshPro);
}
function activate(text) {
  L.activate(text, 'caja').then((r) => {
    if (!r.ok) return toast(r.reason || 'Código no válido');
    $('proCode').value = '';
    const list = Array.from(new Set(((profile && profile.lic) || []).concat([r.code])));
    if (api && user) api.saveProfile({ lic: list }).catch(() => {});
    refreshPro().then(() => toast('⭐ ¡PRO activado para ' + r.name + '!'));
  }).catch((e) => toast(e.message || 'No se pudo activar'));
}
function buy() { location.href = '../?plan=caja#comprar'; }

// ---------- ajustes ----------
function renderSettings() {
  $('meName').textContent = (user && user.name) || 'Tu cuenta';
  $('meEmail').textContent = (user && user.email) || '';
  const ph = user && user.photo; $('mePhoto').classList.toggle('hidden', !ph); if (ph) $('mePhoto').src = ph;
  renderPro();
}
async function exportExcel() {
  if (!pro) { if (confirm('Exportar a Excel es parte de PRO.\n\n¿Quieres ver cómo pasar a PRO?')) buy(); return; }
  toast('Preparando tu Excel…');
  const to = C.today(), from = C.addMonths(C.ym(to), -11) + '-01';
  try {
    const parts = await Promise.all(['personal', 'negocio'].map((e) => api.listRange(e, from, to).then((l) => l.map((m) => Object.assign({ esp: e }, m)))));
    const rows = parts[0].concat(parts[1]).sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([C.toCSV(rows)], { type: 'text/csv;charset=utf-8' }));
    a.download = 'caja-facil-' + to + '.csv'; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  } catch (e) { toast(friendly(e)); }
}

// ---------- eventos ----------
function bind() {
  $('btnGoogle').onclick = async () => {
    $('btnGoogle').disabled = true;
    try { await api.signIn(); } catch (e) { toast(friendly(e)); }
    $('btnGoogle').disabled = false;
  };
  $('btnRetry').onclick = () => location.reload();
  $('keys').onclick = (e) => { const b = e.target.closest('button'); if (b) pinKey(b.dataset.k || b.textContent.trim()); };
  document.addEventListener('keydown', (e) => {
    if ($('vPin').classList.contains('hidden')) return;
    if (/^\d$/.test(e.key)) pinKey(e.key); else if (e.key === 'Backspace') pinKey('del');
  });
  $('btnForgot').onclick = forgotPin;

  $('seg').onclick = (e) => {
    const b = e.target.closest('[data-esp]'); if (!b || b.dataset.esp === esp) return;
    esp = b.dataset.esp; savePrefs({ esp }); watchMonth(); renderHome();
  };
  const move = (n) => { const next = C.addMonths(ym, n); if (next > C.ym(C.today())) return; ym = next; watchMonth(); tab === 'vCharts' ? renderCharts() : renderHome(); };
  $('mPrev').onclick = () => move(-1); $('mNext').onclick = () => move(1);
  $('cPrev').onclick = () => move(-1); $('cNext').onclick = () => move(1);
  $('btnIn').onclick = () => openAdd('in');
  $('btnOut').onclick = () => openAdd('out');
  $('list').onclick = (e) => {
    const it = e.target.closest('.mov'); if (!it) return;
    const m = movs.find((x) => x.id === it.dataset.id); if (m) openAdd(m.tipo, m);
  };
  $('fCats').onclick = (e) => { const b = e.target.closest('[data-cat]'); if (b) { editing.cat = b.dataset.cat; markForm(); } };
  $('fPagos').onclick = (e) => { const b = e.target.closest('[data-pago]'); if (b) { editing.pago = b.dataset.pago; markForm(); } };
  $('fAmount').addEventListener('keydown', (e) => { if (e.key === 'Enter') saveMov(); });
  $('btnSave').onclick = saveMov;
  $('btnDel').onclick = deleteMov;
  $('btnCloseAdd').onclick = () => goTab('vHome');

  $('nav').onclick = (e) => { const b = e.target.closest('[data-tab]'); if (b) goTab(b.dataset.tab); };
  document.addEventListener('click', (e) => { if (e.target.closest('[data-buy]')) buy(); });
  $('btnActivate').onclick = () => activate($('proCode').value);
  $('btnExport').onclick = exportExcel;
  $('btnChangePin').onclick = () => openPin('create');
  $('btnLogout').onclick = () => { if (confirm('¿Cerrar sesión en este celular?')) logout(); };

  // Bloquear con PIN si la app estuvo en segundo plano un rato
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (unlocked && hiddenAt && Date.now() - hiddenAt > LOCK_AFTER_MS && profile && profile.pin) { unlocked = false; openPin('unlock'); }
  });
  window.addEventListener('hashchange', checkLink);
}

function checkLink() {
  if (!L) return;
  L.fromLink('caja').then((r) => {
    if (!r) return;
    if (!r.ok) return toast(r.reason || 'Código no válido');
    const list = Array.from(new Set(((profile && profile.lic) || []).concat([r.code])));
    if (api && user && profile) api.saveProfile({ lic: list }).catch(() => {});
    refreshPro().then(() => toast('⭐ ¡PRO activado para ' + r.name + '!'));
  }).catch((e) => toast(e.message || 'No se pudo activar'));
}

async function start() {
  bind();
  loading('Cargando…');
  onWriteError((e) => toast(friendly(e)));
  try { api = await createBackend(); }
  catch (e) { return loading('No se pudo cargar. Revisa tu internet.', true); }
  $('demoBanner').classList.toggle('hidden', !api.demo);
  refreshPro().then(checkLink);
  api.onUser(onUser);
}
start();

if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
