// Lógica pura de Junta Fácil (sin DOM). Montos en céntimos; fechas como "AAAA-MM-DD".
(function (root) {
  'use strict';

  function parseSoles(text) {
    if (text == null) return null;
    var s = String(text).trim().replace(/^s\/\.?\s*/i, '').replace(/\s/g, '').replace(',', '.');
    if (!/^\d{1,7}(\.\d{1,2})?$/.test(s)) return null;
    var p = s.split('.');
    var cents = parseInt(p[0], 10) * 100 + (p[1] ? parseInt((p[1] + '0').slice(0, 2), 10) : 0);
    return cents > 0 ? cents : null;
  }

  function formatSoles(cents) {
    var c = Math.abs(Math.round(cents));
    var soles = Math.floor(c / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (cents < 0 ? '-' : '') + 'S/ ' + soles + '.' + ('0' + (c % 100)).slice(-2);
  }

  function normalizePhone(text) {
    var d = String(text || '').replace(/\D/g, '');
    if (d.length === 11 && d.indexOf('51') === 0) d = d.slice(2);
    return /^9\d{8}$/.test(d) ? '51' + d : null;
  }

  function isDate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    var p = s.split('-').map(Number);
    var d = new Date(Date.UTC(p[0], p[1] - 1, p[2]));
    return d.getUTCFullYear() === p[0] && d.getUTCMonth() === p[1] - 1 && d.getUTCDate() === p[2];
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // Fecha de la ronda i (0 = primera). Mensual respeta fin de mes: 31-ene -> 28/29-feb -> 31-mar.
  function roundDate(start, freq, i) {
    var p = start.split('-').map(Number);
    var d;
    if (freq === 'mensual') {
      var m = p[1] - 1 + i;
      var y = p[0] + Math.floor(m / 12);
      m = ((m % 12) + 12) % 12;
      var last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
      d = new Date(Date.UTC(y, m, Math.min(p[2], last)));
    } else {
      var days = freq === 'quincenal' ? 14 : 7;
      d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + days * i));
    }
    return d.getUTCFullYear() + '-' + pad(d.getUTCMonth() + 1) + '-' + pad(d.getUTCDate());
  }

  var MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  var DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  function prettyDate(s) {
    var p = s.split('-').map(Number);
    var wd = new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
    return DIAS[wd] + ' ' + p[2] + ' ' + MESES[p[1] - 1] + ' ' + p[0];
  }

  // Quién aporta en la ronda i
  function payers(junta, i) {
    var receiver = junta.members[i];
    return junta.members.filter(function (m) { return junta.receiverPays || m.id !== receiver.id; });
  }

  function pot(junta) {
    var n = junta.members.length - (junta.receiverPays ? 0 : 1);
    return junta.cents * Math.max(n, 0);
  }

  function roundStatus(junta, i) {
    var paidMap = (junta.paid && junta.paid[i]) || {};
    var list = payers(junta, i);
    var paidCount = list.filter(function (m) { return paidMap[m.id]; }).length;
    return {
      date: roundDate(junta.start, junta.freq, i),
      receiver: junta.members[i],
      payers: list,
      paidCount: paidCount,
      total: list.length,
      collected: paidCount * junta.cents,
      delivered: !!(junta.delivered && junta.delivered[i])
    };
  }

  function currentRound(junta) {
    for (var i = 0; i < junta.members.length; i++) {
      if (!(junta.delivered && junta.delivered[i])) return i;
    }
    return -1; // terminada
  }

  function hasActivity(junta) {
    var any = function (o) { return o && Object.keys(o).some(function (k) {
      var v = o[k]; return v === true || (v && typeof v === 'object' && Object.keys(v).some(function (x) { return v[x]; }));
    }); };
    return any(junta.paid) || any(junta.delivered);
  }

  // Fisher–Yates con generador inyectable (para pruebas)
  function shuffle(arr, rand) {
    rand = rand || function () {
      if (root.crypto && root.crypto.getRandomValues) {
        var a = new Uint32Array(1); root.crypto.getRandomValues(a); return a[0] / 4294967296;
      }
      return Math.random();
    };
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rand() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function scheduleText(junta) {
    var freqTxt = { semanal: 'semanal', quincenal: 'quincenal', mensual: 'mensual' }[junta.freq];
    var lines = ['*' + junta.name + '*', 'Cuota ' + freqTxt + ': ' + formatSoles(junta.cents) +
      ' · Pozo: ' + formatSoles(pot(junta)), ''];
    junta.members.forEach(function (m, i) {
      var st = roundStatus(junta, i);
      lines.push((i + 1) + '. ' + prettyDate(st.date) + ' → ' + m.name + (st.delivered ? ' ✅' : ''));
    });
    return lines.join('\n');
  }

  function fillTemplate(tpl, data) {
    return String(tpl).replace(/\{(\w+)\}/g, function (all, k) { return data[k] == null ? all : String(data[k]); });
  }

  function sanitizeBackup(obj) {
    if (!obj || !Array.isArray(obj.juntas)) throw new Error('Archivo no válido');
    return {
      juntas: obj.juntas.map(function (j) {
        if (!j || typeof j.name !== 'string' || !j.name.trim()) throw new Error('Junta sin nombre');
        if (!Number.isInteger(j.cents) || j.cents <= 0 || j.cents > 1e9) throw new Error('Cuota no válida');
        if (['semanal', 'quincenal', 'mensual'].indexOf(j.freq) === -1) throw new Error('Frecuencia no válida');
        if (!isDate(j.start)) throw new Error('Fecha no válida');
        var members = (Array.isArray(j.members) ? j.members : []).map(function (m) {
          if (!m || typeof m.name !== 'string' || !m.name.trim()) throw new Error('Participante sin nombre');
          return { id: String(m.id), name: m.name.trim().slice(0, 40), phone: String(m.phone || '').slice(0, 15) };
        });
        var bools = function (o) {
          var out = {}; if (o && typeof o === 'object') Object.keys(o).forEach(function (k) { if (o[k] === true) out[k] = true; });
          return out;
        };
        var paid = {};
        if (j.paid && typeof j.paid === 'object') Object.keys(j.paid).forEach(function (k) { paid[k] = bools(j.paid[k]); });
        return { id: String(j.id), name: j.name.trim().slice(0, 50), cents: j.cents, freq: j.freq, start: j.start,
          receiverPays: j.receiverPays !== false, yape: String(j.yape || '').slice(0, 15),
          members: members, paid: paid, delivered: bools(j.delivered) };
      })
    };
  }

  var api = { parseSoles: parseSoles, formatSoles: formatSoles, normalizePhone: normalizePhone, isDate: isDate,
    roundDate: roundDate, prettyDate: prettyDate, payers: payers, pot: pot, roundStatus: roundStatus,
    currentRound: currentRound, hasActivity: hasActivity, shuffle: shuffle, scheduleText: scheduleText,
    fillTemplate: fillTemplate, sanitizeBackup: sanitizeBackup };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.JuntaCore = api;
})(typeof self !== 'undefined' ? self : this);
