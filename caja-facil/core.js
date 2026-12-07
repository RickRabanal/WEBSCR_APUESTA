// Lógica pura de Caja Fácil (sin DOM ni Firebase). Montos en céntimos; fechas "AAAA-MM-DD".
(function (root) {
  'use strict';

  var ESPACIOS = { personal: '👤 Personal', negocio: '🏪 Negocio' };

  var CATS = {
    personal: {
      out: [['comida', '🍞', 'Comida'], ['pasaje', '🚌', 'Pasaje'], ['casa', '🏠', 'Casa'], ['servicios', '💡', 'Luz/agua'],
        ['celular', '📱', 'Celular'], ['salud', '💊', 'Salud'], ['estudios', '🎓', 'Estudios'], ['ropa', '👕', 'Ropa'],
        ['salidas', '🎉', 'Salidas'], ['deudas', '🧾', 'Deudas'], ['otros', '➕', 'Otros']],
      'in': [['sueldo', '💼', 'Sueldo'], ['cachuelo', '🛠️', 'Cachuelo'], ['regalo', '🎁', 'Regalo'], ['otros', '➕', 'Otros']]
    },
    negocio: {
      out: [['mercaderia', '📦', 'Mercadería'], ['alquiler', '🏪', 'Alquiler'], ['servicios', '💡', 'Luz/agua'],
        ['sueldos', '👷', 'Sueldos'], ['transporte', '🚚', 'Transporte'], ['impuestos', '🧾', 'Impuestos'],
        ['equipos', '🔧', 'Equipos'], ['otros', '➕', 'Otros']],
      'in': [['ventas', '🛒', 'Ventas'], ['servicios', '🤝', 'Servicios'], ['cobros', '💵', 'Cobros'], ['otros', '➕', 'Otros']]
    }
  };

  var PAGOS = [['efectivo', '💵', 'Efectivo'], ['yape', '🟣', 'Yape'], ['plin', '🔵', 'Plin'], ['tarjeta', '💳', 'Tarjeta'], ['banco', '🏦', 'Banco']];

  var MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];

  function cat(esp, tipo, id) {
    var list = (CATS[esp] && CATS[esp][tipo]) || [];
    for (var i = 0; i < list.length; i++) if (list[i][0] === id) return { id: id, emoji: list[i][1], name: list[i][2] };
    return { id: id, emoji: '➕', name: 'Otros' };
  }
  function pago(id) {
    for (var i = 0; i < PAGOS.length; i++) if (PAGOS[i][0] === id) return { id: id, emoji: PAGOS[i][1], name: PAGOS[i][2] };
    return { id: id, emoji: '💵', name: 'Efectivo' };
  }

  function parseSoles(text) {
    if (text == null) return null;
    var s = String(text).trim().replace(/^s\/\.?\s*/i, '').replace(/\s/g, '').replace(',', '.');
    if (!/^\d{1,8}(\.\d{1,2})?$/.test(s)) return null;
    var p = s.split('.');
    var cents = parseInt(p[0], 10) * 100 + (p[1] ? parseInt((p[1] + '0').slice(0, 2), 10) : 0);
    return cents > 0 ? cents : null;
  }

  function formatSoles(cents, signed) {
    var c = Math.abs(Math.round(cents));
    var soles = Math.floor(c / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var sign = cents < 0 ? '-' : (signed && cents > 0 ? '+' : '');
    return sign + 'S/ ' + soles + '.' + ('0' + (c % 100)).slice(-2);
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function today(d) { d = d || new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function ym(fecha) { return fecha.slice(0, 7); }
  function addMonths(ymStr, n) {
    var y = +ymStr.slice(0, 4), m = +ymStr.slice(5, 7) - 1 + n;
    y += Math.floor(m / 12); m = ((m % 12) + 12) % 12;
    return y + '-' + pad(m + 1);
  }
  function monthRange(ymStr) { return { from: ymStr + '-01', to: ymStr + '-31' }; }
  function monthName(ymStr, short) {
    var n = MESES[+ymStr.slice(5, 7) - 1];
    return short ? n.slice(0, 3) : n.charAt(0).toUpperCase() + n.slice(1) + ' ' + ymStr.slice(0, 4);
  }
  function isDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var d = new Date(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)));
    return d.getUTCFullYear() === +s.slice(0, 4) && d.getUTCMonth() === +s.slice(5, 7) - 1 && d.getUTCDate() === +s.slice(8, 10);
  }
  function dayLabel(fecha, hoy) {
    hoy = hoy || today();
    if (fecha === hoy) return 'Hoy';
    var d = new Date(+hoy.slice(0, 4), +hoy.slice(5, 7) - 1, +hoy.slice(8, 10) - 1);
    if (fecha === today(d)) return 'Ayer';
    return +fecha.slice(8, 10) + ' de ' + MESES[+fecha.slice(5, 7) - 1];
  }

  // Valida y normaliza un movimiento antes de guardarlo
  function cleanMov(m) {
    if (!m || (m.tipo !== 'in' && m.tipo !== 'out')) throw new Error('Elige Entró o Salió');
    if (!Number.isInteger(m.cents) || m.cents <= 0 || m.cents >= 1e10) throw new Error('Monto no válido');
    if (!isDate(m.fecha)) throw new Error('Fecha no válida');
    return { tipo: m.tipo, cents: m.cents, cat: String(m.cat || 'otros').slice(0, 20), pago: String(m.pago || 'efectivo').slice(0, 20),
      nota: String(m.nota || '').trim().slice(0, 80), fecha: m.fecha, creado: Number(m.creado) || Date.now() };
  }

  function totals(movs) {
    var t = { in: 0, out: 0 };
    movs.forEach(function (m) { t[m.tipo] += m.cents; });
    t.neto = t.in - t.out;
    return t;
  }

  // Suma por clave, ordenado de mayor a menor: [{key, cents, pct}]
  function groupBy(movs, tipo, keyFn) {
    var map = {}, total = 0;
    movs.forEach(function (m) {
      if (m.tipo !== tipo) return;
      var k = keyFn(m); map[k] = (map[k] || 0) + m.cents; total += m.cents;
    });
    return Object.keys(map).map(function (k) { return { key: k, cents: map[k], pct: total ? map[k] / total : 0 }; })
      .sort(function (a, b) { return b.cents - a.cents; });
  }

  // Totales de los últimos n meses terminando en ymEnd: [{ym, in, out}]
  function byMonth(movs, ymEnd, n) {
    var out = [];
    for (var i = n - 1; i >= 0; i--) out.push({ ym: addMonths(ymEnd, -i), in: 0, out: 0 });
    var idx = {}; out.forEach(function (r, i) { idx[r.ym] = i; });
    movs.forEach(function (m) { var i = idx[ym(m.fecha)]; if (i != null) out[i][m.tipo] += m.cents; });
    return out;
  }

  // Agrupa por día (más reciente primero) para la lista
  function byDay(movs) {
    var sorted = movs.slice().sort(function (a, b) { return a.fecha < b.fecha ? 1 : a.fecha > b.fecha ? -1 : (b.creado || 0) - (a.creado || 0); });
    var days = [];
    sorted.forEach(function (m) {
      var last = days[days.length - 1];
      if (!last || last.fecha !== m.fecha) days.push(last = { fecha: m.fecha, movs: [], neto: 0 });
      last.movs.push(m); last.neto += m.tipo === 'in' ? m.cents : -m.cents;
    });
    return days;
  }

  // ---------- Gráficos SVG ----------
  var PALETTE = ['#0f766e', '#d97706', '#7c3aed', '#dc2626', '#2563eb', '#059669', '#db2777', '#65a30d', '#0891b2', '#9333ea', '#78716c'];

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  function donutSVG(groups, size) {
    size = size || 180;
    var r = size / 2 - 14, cx = size / 2, cy = size / 2, C = 2 * Math.PI * r, off = 0;
    var parts = groups.map(function (g, i) {
      var len = g.pct * C;
      var seg = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="' + PALETTE[i % PALETTE.length] +
        '" stroke-width="26" stroke-dasharray="' + len.toFixed(2) + ' ' + (C - len).toFixed(2) + '" stroke-dashoffset="' + (-off).toFixed(2) +
        '" transform="rotate(-90 ' + cx + ' ' + cy + ')"/>';
      off += len; return seg;
    }).join('');
    if (!groups.length) parts = '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" fill="none" stroke="var(--line)" stroke-width="26"/>';
    return '<svg viewBox="0 0 ' + size + ' ' + size + '" width="' + size + '" height="' + size + '" role="img" aria-label="Gráfico de torta">' + parts + '</svg>';
  }

  function barsSVG(rows, width, height) {
    width = width || 320; height = height || 170;
    var max = 0; rows.forEach(function (r) { max = Math.max(max, r.in, r.out); });
    var pad = 22, slot = (width - 8) / rows.length, bw = Math.min(16, slot / 3), h = height - pad - 6;
    var out = rows.map(function (r, i) {
      var x = 4 + i * slot + slot / 2;
      var hi = max ? Math.round(r.in / max * h) : 0, ho = max ? Math.round(r.out / max * h) : 0;
      return '<rect x="' + (x - bw - 1).toFixed(1) + '" y="' + (h - hi + 4) + '" width="' + bw.toFixed(1) + '" height="' + hi + '" rx="3" fill="var(--in)"/>' +
        '<rect x="' + (x + 1).toFixed(1) + '" y="' + (h - ho + 4) + '" width="' + bw.toFixed(1) + '" height="' + ho + '" rx="3" fill="var(--out)"/>' +
        '<text x="' + x.toFixed(1) + '" y="' + (height - 4) + '" text-anchor="middle" font-size="12" fill="var(--muted)">' + esc(monthName(r.ym, true)) + '</text>';
    }).join('');
    return '<svg viewBox="0 0 ' + width + ' ' + height + '" width="100%" role="img" aria-label="Entradas y salidas por mes">' +
      '<line x1="0" y1="' + (h + 4) + '" x2="' + width + '" y2="' + (h + 4) + '" stroke="var(--line)"/>' + out + '</svg>';
  }

  // ---------- Excel (CSV) ----------
  function toCSV(rows) {
    var cell = function (v) {
      if (typeof v === 'number') return v.toFixed(2); // número real para que Excel pueda sumar
      var s = String(v == null ? '' : v); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    var head = [['Fecha', 'Espacio', 'Tipo', 'Categoría', 'Forma de pago', 'Monto', 'Nota']];
    var body = rows.map(function (m) {
      return [m.fecha, ESPACIOS[m.esp].replace(/^\S+\s/, ''), m.tipo === 'in' ? 'Entró' : 'Salió', cat(m.esp, m.tipo, m.cat).name,
        pago(m.pago).name, (m.tipo === 'in' ? 1 : -1) * m.cents / 100, m.nota];
    });
    return '﻿' + head.concat(body).map(function (r) { return r.map(cell).join(','); }).join('\r\n');
  }

  var api = { ESPACIOS: ESPACIOS, CATS: CATS, PAGOS: PAGOS, PALETTE: PALETTE, cat: cat, pago: pago, parseSoles: parseSoles,
    formatSoles: formatSoles, today: today, ym: ym, addMonths: addMonths, monthRange: monthRange, monthName: monthName,
    isDate: isDate, dayLabel: dayLabel, cleanMov: cleanMov, totals: totals, groupBy: groupBy, byMonth: byMonth, byDay: byDay,
    donutSVG: donutSVG, barsSVG: barsSVG, toCSV: toCSV, esc: esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CajaCore = api;
})(typeof self !== 'undefined' ? self : this);
