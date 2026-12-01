(function () {
  'use strict';
  var C = window.FiadoCore;
  var KEY = 'fiadofacil.v1';
  var DEFAULT_TPL = 'Hola {nombre}, te saluda {bodega}. Tu cuenta pendiente es de {monto}. Puedes pagar por Yape/Plin al {yape}. ¡Gracias!';

  var state = { clients: [], cfg: { shop: '', yape: '', tpl: DEFAULT_TPL } };
  var current = null; // id del cliente abierto

  // ---------- almacenamiento ----------
  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (raw) {
        var data = C.sanitizeBackup(JSON.parse(raw));
        state.clients = data.clients;
        state.cfg = Object.assign({}, state.cfg, data.cfg);
      }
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
  var toastTimer;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.add('hidden'); }, 2500);
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function find(id) { return state.clients.filter(function (c) { return c.id === id; })[0]; }
  function fmtDate(ms) {
    return new Date(ms).toLocaleString('es-PE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  // ---------- vistas ----------
  function show(view) {
    ['vClientes', 'vDetalle', 'vAjustes'].forEach(function (v) { $(v).classList.toggle('hidden', v !== view); });
    $('tabClientes').classList.toggle('on', view !== 'vAjustes');
    $('tabAjustes').classList.toggle('on', view === 'vAjustes');
    $('btnBack').classList.toggle('hidden', view !== 'vDetalle');
    window.scrollTo(0, 0);
  }

  function renderClients() {
    var q = $('search').value.trim().toLowerCase();
    var total = 0, debtors = 0;
    var list = state.clients.map(function (c) { return { c: c, b: C.balance(c) }; });
    list.forEach(function (x) { if (x.b > 0) { total += x.b; debtors++; } });
    list = list.filter(function (x) { return !q || x.c.name.toLowerCase().indexOf(q) !== -1; })
      .sort(function (a, b) { return b.b - a.b || a.c.name.localeCompare(b.c.name); });

    $('grandTotal').textContent = C.formatSoles(total);
    $('countDebtors').textContent = debtors + (debtors === 1 ? ' cliente debe' : ' clientes deben');
    $('title').textContent = state.cfg.shop || 'Fiado Fácil';
    $('subtitle').textContent = 'Cuaderno de fiados';

    $('clientList').innerHTML = list.length ? list.map(function (x) {
      return '<div class="item" data-id="' + esc(x.c.id) + '"><span class="name">' + esc(x.c.name) +
        '</span><span class="bal ' + (x.b > 0 ? 'd' : 'z') + '">' + (x.b > 0 ? C.formatSoles(x.b) : 'Al día') + '</span></div>';
    }).join('') : '<div class="empty">' + (q ? 'Sin resultados' : 'Agrega tu primer cliente abajo 👇') + '</div>';
  }

  function openClient(id) {
    current = id;
    var c = find(id); if (!c) return;
    $('editName').value = c.name; $('editPhone').value = c.phone || '';
    $('amount').value = ''; $('note').value = '';
    renderDetail(); show('vDetalle');
  }

  function renderDetail() {
    var c = find(current); if (!c) return;
    var b = C.balance(c);
    $('title').textContent = c.name;
    $('subtitle').textContent = c.phone || 'Sin celular';
    $('detBal').textContent = C.formatSoles(b);
    $('detBal').style.color = b > 0 ? 'var(--debt)' : 'var(--pay)';
    var movs = c.movs.slice().reverse();
    $('movList').innerHTML = movs.length ? movs.map(function (m, i) {
      var idx = c.movs.length - 1 - i;
      return '<div class="mov"><div><div class="tag ' + (m.type === 'fiado' ? 'd">Fiado' : 'p">Pagó') + '</div>' +
        '<div class="muted">' + esc(fmtDate(m.at)) + (m.note ? ' · ' + esc(m.note) : '') + '</div></div>' +
        '<div style="text-align:right"><div class="bal">' + C.formatSoles(m.cents) + '</div>' +
        '<button class="muted" data-del="' + idx + '" style="padding:4px 8px;font-size:12px">Borrar</button></div></div>';
    }).join('') : '<div class="empty">Sin movimientos</div>';
  }

  // ---------- acciones ----------
  function addClient() {
    var name = $('newName').value.trim();
    var phone = $('newPhone').value.trim();
    if (!name) return toast('Escribe el nombre');
    if (phone && !C.normalizePhone(phone)) return toast('Celular no válido (9 dígitos, empieza con 9)');
    if (state.clients.some(function (c) { return c.name.toLowerCase() === name.toLowerCase(); }))
      return toast('Ya existe un cliente con ese nombre');
    state.clients.push({ id: uid(), name: name, phone: phone, movs: [] });
    save();
    $('newName').value = ''; $('newPhone').value = '';
    renderClients(); toast('Cliente agregado');
  }

  function addMov(type) {
    var c = find(current); if (!c) return;
    var cents = C.parseSoles($('amount').value);
    if (!cents) return toast('Monto no válido. Ej: 12.50');
    if (type === 'abono' && cents > C.balance(c)) {
      if (!confirm('El pago es mayor que la deuda (' + C.formatSoles(C.balance(c)) + '). ¿Registrar igual?')) return;
    }
    c.movs.push({ type: type, cents: cents, note: $('note').value.trim().slice(0, 80), at: Date.now() });
    save();
    $('amount').value = ''; $('note').value = '';
    renderDetail();
    toast(type === 'fiado' ? 'Fiado anotado' : 'Pago registrado');
  }

  function whatsapp() {
    var c = find(current); if (!c) return;
    var phone = C.normalizePhone(c.phone);
    if (!phone) return toast('Agrega un celular válido al cliente');
    var b = C.balance(c);
    if (b <= 0) return toast('Este cliente no debe nada 🎉');
    var msg = C.fillTemplate(state.cfg.tpl || DEFAULT_TPL, {
      nombre: c.name, monto: C.formatSoles(b), bodega: state.cfg.shop || 'tu bodega', yape: state.cfg.yape || '-'
    });
    window.open('https://wa.me/' + phone + '?text=' + encodeURIComponent(msg), '_blank', 'noopener');
  }

  function saveClient() {
    var c = find(current); if (!c) return;
    var name = $('editName').value.trim(), phone = $('editPhone').value.trim();
    if (!name) return toast('Escribe el nombre');
    if (phone && !C.normalizePhone(phone)) return toast('Celular no válido');
    c.name = name; c.phone = phone; save(); renderDetail(); toast('Guardado');
  }

  function delClient() {
    var c = find(current); if (!c) return;
    var b = C.balance(c);
    if (!confirm('¿Eliminar a ' + c.name + '?' + (b > 0 ? ' Todavía debe ' + C.formatSoles(b) + '.' : ''))) return;
    state.clients = state.clients.filter(function (x) { return x.id !== current; });
    save(); current = null; renderClients(); show('vClientes');
  }

  function download(name, text, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: type }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  var today = function () { return new Date().toISOString().slice(0, 10); };

  // ---------- eventos ----------
  function bind() {
    $('btnAddClient').onclick = addClient;
    $('newPhone').addEventListener('keydown', function (e) { if (e.key === 'Enter') addClient(); });
    $('search').oninput = renderClients;
    $('clientList').onclick = function (e) {
      var it = e.target.closest('.item'); if (it) openClient(it.getAttribute('data-id'));
    };
    $('btnFiado').onclick = function () { addMov('fiado'); };
    $('btnAbono').onclick = function () { addMov('abono'); };
    $('btnWa').onclick = whatsapp;
    $('btnSaveClient').onclick = saveClient;
    $('btnDelClient').onclick = delClient;
    $('movList').onclick = function (e) {
      var i = e.target.getAttribute('data-del'); if (i === null) return;
      var c = find(current); if (!c) return;
      if (!confirm('¿Borrar este movimiento?')) return;
      c.movs.splice(Number(i), 1); save(); renderDetail();
    };
    $('btnBack').onclick = function () { renderClients(); show('vClientes'); };
    $('tabClientes').onclick = function () { renderClients(); show('vClientes'); };
    $('tabAjustes').onclick = function () {
      $('shopName').value = state.cfg.shop || ''; $('yape').value = state.cfg.yape || '';
      $('msgTpl').value = state.cfg.tpl || DEFAULT_TPL;
      $('title').textContent = 'Ajustes'; $('subtitle').textContent = 'Fiado Fácil';
      show('vAjustes');
    };
    $('btnSaveCfg').onclick = function () {
      state.cfg.shop = $('shopName').value.trim();
      state.cfg.yape = $('yape').value.trim();
      state.cfg.tpl = $('msgTpl').value.trim() || DEFAULT_TPL;
      if (save()) toast('Ajustes guardados');
    };
    $('btnExport').onclick = function () {
      download('fiado-facil-' + today() + '.json', JSON.stringify(state, null, 1), 'application/json');
    };
    $('btnCsv').onclick = function () {
      download('fiados-' + today() + '.csv', C.toCSV(state.clients), 'text/csv;charset=utf-8');
    };
    $('btnImport').onclick = function () { $('fileImport').click(); };
    $('fileImport').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      var r = new FileReader();
      r.onload = function () {
        try {
          var data = C.sanitizeBackup(JSON.parse(r.result));
          if (!confirm('Esto reemplazará los datos actuales por la copia (' + data.clients.length + ' clientes). ¿Continuar?')) return;
          state.clients = data.clients;
          state.cfg = Object.assign({ shop: '', yape: '', tpl: DEFAULT_TPL }, data.cfg);
          save(); renderClients(); show('vClientes'); toast('Copia restaurada');
        } catch (err) { toast('Archivo no válido: ' + err.message); }
        e.target.value = '';
      };
      r.readAsText(f);
    };
  }

  load(); bind(); renderClients();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
