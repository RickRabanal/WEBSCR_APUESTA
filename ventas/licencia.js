// Licencias PRO con firma digital (ECDSA P-256). La app solo tiene la clave PÚBLICA:
// puede comprobar un código, pero nadie puede fabricar uno sin la clave privada del vendedor.
// Código = base64url(datos JSON) + "." + base64url(firma de 64 bytes)
(function (root) {
  'use strict';

  // Si alguna vez se cambia la clave, agrega la nueva AL INICIO y deja las antiguas
  // para que los códigos ya vendidos sigan funcionando.
  var PUBLIC_KEYS = [
    { kty: 'EC', crv: 'P-256', x: '6GU1cUu4lVw3NxH0tnQCcTOb5_imL4SofeC2pMdw-aI', y: '5x0uFGS6MXL0lZg2h4q5hNhJw2YeJBrrAeYG1-i2DX4' }
  ];
  var STORE = 'microapps.licencias';
  var PLANS = ['caja', 'fiado', 'junta', 'pack'];
  var APP_NAMES = { caja: 'Caja Fácil', fiado: 'Fiado Fácil', junta: 'Junta Fácil' };
  var ALG = { name: 'ECDSA', hash: 'SHA-256' };

  function subtle() {
    var c = root.crypto || (typeof globalThis !== 'undefined' && globalThis.crypto);
    if (!c || !c.subtle) throw new Error('Abre la app desde su link https para activar PRO');
    return c.subtle;
  }

  function b64uEnc(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function b64uDec(str) {
    if (!/^[A-Za-z0-9_-]+$/.test(str)) throw new Error('Código no válido');
    str = str.replace(/-/g, '+').replace(/_/g, '/');
    while (str.length % 4) str += '=';
    var bin = atob(str), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function today(now) {
    var d = now || new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }

  // Acepta el código solo o el link completo (…#activar=CÓDIGO)
  function extract(text) {
    var s = String(text || '').trim();
    var m = s.match(/activar=([A-Za-z0-9_.-]+)/);
    return m ? m[1] : s;
  }

  var keysPromise = null;
  function publicKeys() {
    return keysPromise || (keysPromise = Promise.all(PUBLIC_KEYS.map(function (jwk) {
      return subtle().importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    })));
  }

  // -> Promise<{ok, plan, name, exp, expired, reason, code}>
  function verify(text, now) {
    var bad = function (reason) { return { ok: false, reason: reason }; };
    return Promise.resolve().then(function () {
      var code = extract(text);
      var parts = code.split('.');
      if (parts.length !== 2) return bad('Código no válido');
      var data, sig;
      try { data = b64uDec(parts[0]); sig = b64uDec(parts[1]); } catch (e) { return bad('Código no válido'); }
      if (sig.length !== 64 || data.length > 400) return bad('Código no válido');
      return publicKeys().then(function (keys) {
        return Promise.all(keys.map(function (k) { return subtle().verify(ALG, k, sig, data); }));
      }).then(function (results) {
        if (results.indexOf(true) === -1) return bad('Código no válido');
        var p;
        try { p = JSON.parse(new TextDecoder().decode(data)); } catch (e) { return bad('Código no válido'); }
        if (!p || PLANS.indexOf(p.p) === -1 || typeof p.n !== 'string') return bad('Código no válido');
        var exp = typeof p.e === 'string' ? p.e : '';
        var expired = !!exp && today(now) > exp;
        return { ok: !expired, plan: p.p, name: p.n, exp: exp, expired: expired,
          reason: expired ? 'Este código venció el ' + exp : '', code: code };
      });
    });
  }

  function covers(lic, app) { return !!lic && lic.ok && (lic.plan === app || lic.plan === 'pack'); }

  function stored() {
    try {
      var arr = JSON.parse(localStorage.getItem(STORE) || '[]');
      return Array.isArray(arr) ? arr.filter(function (x) { return typeof x === 'string'; }) : [];
    } catch (e) { return []; }
  }
  function store(code) {
    var arr = stored();
    if (arr.indexOf(code) === -1) arr.push(code);
    try { localStorage.setItem(STORE, JSON.stringify(arr)); return true; } catch (e) { return false; }
  }

  // ¿Esta app está en PRO? -> Promise<{pro, lic}>
  function status(app) {
    return Promise.all(stored().map(function (c) { return verify(c).catch(function () { return { ok: false }; }); }))
      .then(function (list) {
        var lic = list.filter(function (l) { return covers(l, app); })
          .sort(function (a, b) { return (a.exp ? 0 : 1) - (b.exp ? 0 : 1) || (a.exp < b.exp ? 1 : -1); })[0];
        if (!lic) lic = list.filter(function (l) { return l.expired && (l.plan === app || l.plan === 'pack'); })[0];
        return { pro: covers(lic, app), lic: lic || null };
      });
  }

  // Verifica y guarda. -> Promise<resultado de verify>
  function activate(text, app) {
    return verify(text).then(function (lic) {
      if (!lic.ok) return lic;
      if (app && !covers(lic, app)) {
        store(lic.code); // sirve para la otra app
        return { ok: false, reason: 'Este código es para ' + APP_NAMES[lic.plan] + '. Ábrelo en esa app.' };
      }
      if (!store(lic.code)) return { ok: false, reason: 'No se pudo guardar el código en este celular' };
      return lic;
    });
  }

  // Revisa si la página se abrió con un link de activación y lo procesa.
  function fromLink(app) {
    var hash = (root.location && root.location.hash) || '';
    if (hash.indexOf('activar=') === -1) return Promise.resolve(null);
    try { history.replaceState(null, '', root.location.pathname + root.location.search); } catch (e) {}
    return activate(hash, app);
  }

  // Solo para el panel del vendedor y las pruebas: firma con la clave privada.
  function sign(privateKey, payload) {
    var data = new TextEncoder().encode(JSON.stringify(payload));
    return subtle().sign(ALG, privateKey, data).then(function (sig) {
      return b64uEnc(data) + '.' + b64uEnc(new Uint8Array(sig));
    });
  }

  var api = { verify: verify, covers: covers, status: status, activate: activate, fromLink: fromLink,
    sign: sign, extract: extract, today: today, b64uEnc: b64uEnc, b64uDec: b64uDec, PLANS: PLANS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Licencia = api;
})(typeof self !== 'undefined' ? self : this);
