(function () {
  'use strict';
  var C = window.JuntaCore;
  var KEY = 'juntafacil.v1';
  var state = { juntas: [] };
  var current = null;   // id de la junta abierta
  var openRound = null; // índice del turno desplegado

  // ---------- versión PRO ----------
  var V = window.VENTAS || { sitio: '', gratis: { juntas: 1 } };
  var L = window.Licencia;
  var pro = false, lic = null;
  var FREE_MAX = (V.gratis && V.gratis.juntas) || 1;
  var BUY_URL = '../?plan=junta#comprar';

  function refreshPro() {
    if (!L) return Promise.resolve();
    return L.status('junta').then(function (s) { pro = s.pro; lic = s.lic; renderPro(); }).catch(function () {});
  }
  function renderPro() {
    $('proBadge').textContent = pro ? 'PRO ⭐' : 'Gratis';
    $('proBuy').classList.toggle('hidden', pro);
    var feat = 'juntas ilimitadas y mensajes sin publicidad.';
    $('proInfo').textContent = pro ?
      'Activada para ' + lic.name + (lic.exp ? ' · vence el ' + lic.exp : ' · de por vida') + '. Incluye ' + feat :
      'Gratis: ' + FREE_MAX + (FREE_MAX === 1 ? ' junta' : ' juntas') + ' y los mensajes llevan el link de la app. PRO: ' + feat +
      (lic && lic.expired ? ' (Tu código venció el ' + lic.exp + ')' : '');
  }
  function askPro(reason) {
    if (confirm(reason + '\n\n¿Quieres ver cómo pasar a PRO?')) location.href = BUY_URL;
  }
  function activate(text) {
    if (!L) return;
    L.activate(text, 'junta').then(function (r) {
      if (!r.ok) return toast(r.reason || 'Código no válido');
      $('proCode').value = '';
      refreshPro().then(function () { toast('⭐ ¡PRO activado para ' + r.name + '!'); });
    }).catch(function (e) { toast(e.message || 'No se pudo activar'); });
  }

  // ---------- almacenamiento ----------
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) state = C.sanitizeBackup(JSON.parse(raw));
    } catch (e) { toast('No se pudieron leer los datos guardados'); }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); return true; }
    catch (e) { toast('⚠️ No se pudo guardar. Descarga una copia de seguridad.'); return false; }
  }

  // ---------- utilidades ----------
  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }
  var tt;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(tt); tt = setTimeout(function () { t.classList.add('hidden'); }, 2500);
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function junta() { return state.juntas.filter(function (j) { return j.id === current; })[0]; }
  function todayStr() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function openWa(phone, text) {
    if (!pro && V.sitio) text += '\n\n🤝 Junta organizada con Junta Fácil: ' + V.sitio + 'junta-facil/';
    var url = 'https://wa.me/' + (phone || '') + '?text=' + encodeURIComponent(text);
    window.open(url, '_blank', 'noopener');
  }

  // ---------- vistas ----------
  function show(view) {
    ['vList', 'vJunta', 'vAjustes'].forEach(function (v) { $(v).classList.toggle('hidden', v !== view); });
    $('tabList').classList.toggle('on', view !== 'vAjustes');
    $('tabAjustes').classList.toggle('on', view === 'vAjustes');
    $('btnBack').classList.toggle('hidden', view !== 'vJunta');
    window.scrollTo(0, 0);
  }

  function renderList() {
    $('title').textContent = 'Junta Fácil';
    $('subtitle').textContent = 'Tu junta ordenada, sin peleas';
    $('juntaList').innerHTML = state.juntas.length ? state.juntas.map(function (j) {
      var i = j.members.length ? C.currentRound(j) : -2;
      var info;
      if (i === -2) info = 'Agrega participantes';
      else if (i === -1) info = '✅ Terminada';
      else {
        var st = C.roundStatus(j, i);
        info = 'Turno ' + (i + 1) + '/' + j.members.length + ': ' + esc(st.receiver.name) + ' · ' + C.prettyDate(st.date) +
          ' · pagaron ' + st.paidCount + '/' + st.total;
      }
      return '<div class="item click" data-id="' + esc(j.id) + '"><div><div class="name">' + esc(j.name) + '</div>' +
        '<div class="muted">' + info + '</div></div><div class="muted">›</div></div>';
    }).join('') : '<div class="empty">Aún no tienes juntas. Crea una abajo 👇</div>';
  }

  function renderJunta() {
    var j = junta(); if (!j) return;
    var locked = C.hasActivity(j);
    var cur = C.currentRound(j);
    $('title').textContent = j.name;
    $('subtitle').textContent = ({ semanal: 'Semanal', quincenal: 'Quincenal', mensual: 'Mensual' })[j.freq] +
      ' · ' + j.members.length + ' participantes';
    $('sCuota').textContent = C.formatSoles(j.cents);
    $('sPozo').textContent = C.formatSoles(C.pot(j));
    if (!j.members.length) { $('sNow').textContent = '—'; $('sDate').textContent = '—'; }
    else if (cur === -1) { $('sNow').textContent = '✅ Terminada'; $('sDate').textContent = '—'; }
    else {
      var st = C.roundStatus(j, cur);
      $('sNow').textContent = st.receiver.name;
      $('sDate').textContent = C.prettyDate(st.date);
    }

    // Participantes
    $('mCount').textContent = j.members.length;
    $('memberEdit').classList.toggle('hidden', locked);
    $('memberLock').classList.toggle('hidden', !locked);
    $('members').innerHTML = j.members.length ? j.members.map(function (m, i) {
      var ctrls = locked ? '' :
        '<div class="row" style="flex:0">' +
        (i > 0 ? '<button class="small" data-up="' + i + '" aria-label="Subir">↑</button>' : '') +
        '<button class="small" data-rm="' + i + '" aria-label="Quitar" style="color:var(--warn)">✕</button></div>';
      return '<div class="item"><div><div class="name">' + (i + 1) + '. ' + esc(m.name) + '</div>' +
        '<div class="muted">' + esc(m.phone || 'Sin celular') + '</div></div>' + ctrls + '</div>';
    }).join('') : '<div class="empty">Agrega a los participantes</div>';

    // Turnos
    $('rounds').innerHTML = j.members.length < 2 ? '<div class="empty">Necesitas al menos 2 participantes</div>' :
      j.members.map(function (m, i) {
        var st = C.roundStatus(j, i);
        var pill = st.delivered ? '<span class="pill done">Entregado</span>' :
          i === cur ? '<span class="pill cur">Ahora</span>' : '<span class="pill next">Pendiente</span>';
        var pct = st.total ? Math.round(st.paidCount * 100 / st.total) : 0;
        var body = '';
        if (openRound === i) {
          body = '<div class="round-b">' + st.payers.map(function (p) {
            var paid = !!(j.paid[i] && j.paid[i][p.id]);
            var wa = !paid && C.normalizePhone(p.phone) && !st.delivered ?
              '<button class="small wa" data-remind="' + esc(p.id) + '">💬 Recordar</button>' : '';
            return '<div class="item"><label class="check" style="margin:0"><input type="checkbox" data-pay="' + esc(p.id) + '"' +
              (paid ? ' checked' : '') + (st.delivered ? ' disabled' : '') + '> ' + esc(p.name) +
              (p.id === m.id ? ' <span class="muted">(cobra)</span>' : '') + '</label>' + wa + '</div>';
          }).join('') +
          '<div class="muted" style="margin:8px 0">Recaudado: <b>' + C.formatSoles(st.collected) + '</b> de ' + C.formatSoles(C.pot(j)) + '</div>' +
          (st.delivered ? '<button class="block" data-undeliver="' + i + '">Deshacer entrega</button>' :
            '<button class="ok block" data-deliver="' + i + '">Marcar pozo entregado a ' + esc(m.name) + '</button>') +
          '</div>';
        }
        return '<div class="round' + (i === cur ? ' cur' : '') + '"><div class="round-h" data-open="' + i + '"><div style="flex:1">' +
          '<div class="name">' + (i + 1) + '. ' + esc(m.name) + '</div>' +
          '<div class="muted">' + C.prettyDate(st.date) + ' · pagaron ' + st.paidCount + '/' + st.total + '</div>' +
          '<div class="bar"><i style="width:' + pct + '%"></i></div></div>' + pill + '</div>' + body + '</div>';
      }).join('');
  }

  function openJunta(id) { current = id; var j = junta(); openRound = j && j.members.length ? C.currentRound(j) : null; renderJunta(); show('vJunta'); }

  // ---------- acciones ----------
  function createJunta() {
    var name = $('jName').value.trim();
    var cents = C.parseSoles($('jCuota').value);
    var start = $('jStart').value;
    var yape = $('jYape').value.trim();
    if (!name) return toast('Escribe el nombre de la junta');
    if (!cents) return toast('Cuota no válida. Ej: 100');
    if (!C.isDate(start)) return toast('Elige la fecha de la primera entrega');
    if (yape && !C.normalizePhone(yape)) return toast('Número Yape/Plin no válido');
    if (!pro && state.juntas.length >= FREE_MAX)
      return askPro('La versión gratis permite ' + FREE_MAX + (FREE_MAX === 1 ? ' junta' : ' juntas') + ' a la vez.');
    var j = { id: uid(), name: name, cents: cents, freq: $('jFreq').value, start: start,
      receiverPays: $('jRecv').checked, yape: yape, members: [], paid: {}, delivered: {} };
    state.juntas.push(j); save();
    $('jName').value = ''; $('jCuota').value = ''; $('jYape').value = '';
    openJunta(j.id); toast('Junta creada. Ahora agrega participantes');
  }

  function addMember() {
    var j = junta(); if (!j || C.hasActivity(j)) return;
    var name = $('mName').value.trim(), phone = $('mPhone').value.trim();
    if (!name) return toast('Escribe el nombre');
    if (phone && !C.normalizePhone(phone)) return toast('Celular no válido (9 dígitos, empieza con 9)');
    if (j.members.length >= 60) return toast('Máximo 60 participantes');
    j.members.push({ id: uid(), name: name, phone: phone });
    if (openRound == null) openRound = 0;
    save(); $('mName').value = ''; $('mPhone').value = ''; $('mName').focus();
    renderJunta();
  }

  function draw() {
    var j = junta(); if (!j || C.hasActivity(j)) return;
    if (j.members.length < 2) return toast('Agrega al menos 2 participantes');
    if (!confirm('¿Sortear el orden de los turnos al azar? El orden actual se reemplazará.')) return;
    j.members = C.shuffle(j.members); save(); openRound = 0; renderJunta();
    toast('🎲 Turnos sorteados. ¡Envía el calendario al grupo!');
  }

  function remind(memberId) {
    var j = junta(); var i = openRound; if (!j || i == null) return;
    var p = j.members.filter(function (m) { return m.id === memberId; })[0]; if (!p) return;
    var st = C.roundStatus(j, i);
    var msg = 'Hola ' + p.name + ' 👋, te recuerdo tu cuota de la *' + j.name + '*: ' + C.formatSoles(j.cents) +
      ' para el ' + C.prettyDate(st.date) + ' (turno de ' + st.receiver.name + ').' +
      (j.yape ? ' Puedes pagar por Yape/Plin al ' + j.yape + '.' : '') + ' ¡Gracias!';
    openWa(C.normalizePhone(p.phone), msg);
  }

  // ---------- eventos ----------
  function bind() {
    $('jStart').value = todayStr();
    $('btnCreate').onclick = createJunta;
    $('juntaList').onclick = function (e) { var it = e.target.closest('[data-id]'); if (it) openJunta(it.getAttribute('data-id')); };
    $('btnAddMember').onclick = addMember;
    $('mPhone').addEventListener('keydown', function (e) { if (e.key === 'Enter') addMember(); });
    $('btnDraw').onclick = draw;
    $('btnShare').onclick = function () {
      var j = junta(); if (!j) return;
      if (j.members.length < 2) return toast('Agrega al menos 2 participantes');
      openWa('', C.scheduleText(j) + (j.yape ? '\n\nPagos por Yape/Plin: ' + j.yape : ''));
    };
    $('members').onclick = function (e) {
      var j = junta(); if (!j || C.hasActivity(j)) return;
      var up = e.target.getAttribute('data-up'), rm = e.target.getAttribute('data-rm');
      if (up !== null) {
        var k = Number(up), t = j.members[k - 1]; j.members[k - 1] = j.members[k]; j.members[k] = t;
        save(); renderJunta();
      } else if (rm !== null) {
        if (!confirm('¿Quitar a ' + j.members[Number(rm)].name + '?')) return;
        j.members.splice(Number(rm), 1); save(); renderJunta();
      }
    };
    $('rounds').addEventListener('click', function (e) {
      var j = junta(); if (!j) return;
      var t = e.target;
      var head = t.closest('[data-open]');
      if (head) { var i = Number(head.getAttribute('data-open')); openRound = openRound === i ? null : i; renderJunta(); return; }
      if (t.hasAttribute('data-remind')) return remind(t.getAttribute('data-remind'));
      if (t.hasAttribute('data-deliver')) {
        var d = Number(t.getAttribute('data-deliver')), st = C.roundStatus(j, d);
        if (st.paidCount < st.total && !confirm('Faltan ' + (st.total - st.paidCount) + ' por pagar. ¿Marcar entregado igual?')) return;
        j.delivered[d] = true; save();
        var next = C.currentRound(j); openRound = next >= 0 ? next : null;
        renderJunta(); toast('Pozo entregado a ' + st.receiver.name + ' ✅');
        return;
      }
      if (t.hasAttribute('data-undeliver')) {
        if (!confirm('¿Deshacer la entrega de este turno?')) return;
        delete j.delivered[Number(t.getAttribute('data-undeliver'))]; save(); renderJunta();
      }
    });
    $('rounds').addEventListener('change', function (e) {
      var j = junta(); var id = e.target.getAttribute('data-pay'); if (!j || id === null || openRound == null) return;
      j.paid[openRound] = j.paid[openRound] || {};
      if (e.target.checked) j.paid[openRound][id] = true; else delete j.paid[openRound][id];
      save(); renderJunta();
    });
    $('btnDelJunta').onclick = function () {
      var j = junta(); if (!j) return;
      if (!confirm('¿Eliminar la junta "' + j.name + '"? No se puede deshacer.')) return;
      state.juntas = state.juntas.filter(function (x) { return x.id !== current; });
      save(); current = null; renderList(); show('vList');
    };
    $('btnBack').onclick = function () { renderList(); show('vList'); };
    $('tabList').onclick = function () { renderList(); show('vList'); };
    $('tabAjustes').onclick = function () {
      $('title').textContent = 'Ajustes'; $('subtitle').textContent = 'Junta Fácil'; show('vAjustes');
    };
    $('btnBuyPro').onclick = function () { location.href = BUY_URL; };
    $('btnActivate').onclick = function () { activate($('proCode').value); };
    $('btnExport').onclick = function () {
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' }));
      a.download = 'junta-facil-' + todayStr() + '.json'; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    };
    $('btnImport').onclick = function () { $('fileImport').click(); };
    $('fileImport').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var data = C.sanitizeBackup(JSON.parse(r.result));
          if (confirm('Esto reemplazará tus juntas por la copia (' + data.juntas.length + ' juntas). ¿Continuar?')) {
            state = data; save(); renderList(); show('vList'); toast('Copia restaurada');
          }
        } catch (err) { toast('Archivo no válido: ' + err.message); }
        e.target.value = '';
      };
      r.readAsText(f);
    };
  }

  load(); bind(); renderList();
  // Link de activación: al abrir la app o si ya estaba abierta (solo cambia el #)
  function checkLink() {
    if (!L) return Promise.resolve();
    return L.fromLink('junta').then(function (r) {
      if (!r) return;
      if (!r.ok) return toast(r.reason || 'Código no válido');
      return refreshPro().then(function () { toast('⭐ ¡PRO activado para ' + r.name + '!'); });
    }).catch(function (e) { toast(e.message || 'No se pudo activar'); });
  }
  refreshPro().then(checkLink);
  window.addEventListener('hashchange', checkLink);
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
