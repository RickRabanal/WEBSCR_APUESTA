// Lógica pura (sin DOM). Montos siempre en céntimos (enteros) para evitar errores de redondeo.
(function (root) {
  'use strict';

  // "12.5" | "12,50" | "S/ 3" -> 1250 | 300 ; inválido -> null
  function parseSoles(text) {
    if (text == null) return null;
    var s = String(text).trim().replace(/^s\/\.?\s*/i, '').replace(/\s/g, '').replace(',', '.');
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
    var parts = s.split('.');
    var cents = parseInt(parts[0], 10) * 100;
    if (parts[1]) cents += parseInt((parts[1] + '0').slice(0, 2), 10);
    return cents > 0 ? cents : null;
  }

  function formatSoles(cents) {
    var neg = cents < 0;
    var c = Math.abs(Math.round(cents));
    var soles = Math.floor(c / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    var cent = ('0' + (c % 100)).slice(-2);
    return (neg ? '-' : '') + 'S/ ' + soles + '.' + cent;
  }

  // Celular peruano -> "51XXXXXXXXX" para wa.me ; inválido -> null
  function normalizePhone(text) {
    var d = String(text || '').replace(/\D/g, '');
    if (d.length === 11 && d.indexOf('51') === 0) d = d.slice(2);
    if (/^9\d{8}$/.test(d)) return '51' + d;
    return null;
  }

  function balance(client) {
    var total = 0;
    (client.movs || []).forEach(function (m) {
      total += m.type === 'fiado' ? m.cents : -m.cents;
    });
    return total;
  }

  function fillTemplate(tpl, data) {
    return String(tpl).replace(/\{(nombre|monto|bodega|yape)\}/g, function (_, k) {
      return data[k] == null ? '' : String(data[k]);
    });
  }

  function csvCell(v) {
    var s = String(v == null ? '' : v);
    // Evita inyección de fórmulas en Excel
    if (/^[=+\-@]/.test(s)) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }

  function toCSV(clients) {
    var rows = [['Cliente', 'Celular', 'Fecha', 'Tipo', 'Monto', 'Detalle', 'Saldo cliente']];
    clients.forEach(function (c) {
      var bal = (balance(c) / 100).toFixed(2);
      if (!c.movs.length) rows.push([c.name, c.phone, '', '', '', '', bal]);
      c.movs.forEach(function (m) {
        rows.push([c.name, c.phone, new Date(m.at).toLocaleString('es-PE'),
          m.type === 'fiado' ? 'Fiado' : 'Pago', (m.cents / 100).toFixed(2), m.note, bal]);
      });
    });
    return '﻿' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
  }

  // Valida y limpia una copia de seguridad importada
  function sanitizeBackup(obj) {
    if (!obj || typeof obj !== 'object' || !Array.isArray(obj.clients)) throw new Error('Archivo no válido');
    var clients = obj.clients.map(function (c) {
      if (!c || typeof c.name !== 'string' || !c.name.trim()) throw new Error('Cliente sin nombre');
      var movs = Array.isArray(c.movs) ? c.movs : [];
      return {
        id: String(c.id || Math.random().toString(36).slice(2)),
        name: c.name.trim().slice(0, 60),
        phone: typeof c.phone === 'string' ? c.phone.slice(0, 15) : '',
        movs: movs.map(function (m) {
          var cents = Number(m && m.cents);
          if (!Number.isInteger(cents) || cents <= 0 || cents > 1e9) throw new Error('Monto no válido');
          if (m.type !== 'fiado' && m.type !== 'abono') throw new Error('Tipo no válido');
          return { type: m.type, cents: cents, note: String(m.note || '').slice(0, 80), at: Number(m.at) || Date.now() };
        })
      };
    });
    var cfg = obj.cfg && typeof obj.cfg === 'object' ? obj.cfg : {};
    return { clients: clients, cfg: cfg };
  }

  var api = { parseSoles: parseSoles, formatSoles: formatSoles, normalizePhone: normalizePhone,
    balance: balance, fillTemplate: fillTemplate, toCSV: toCSV, sanitizeBackup: sanitizeBackup };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.FiadoCore = api;
})(this);
