// Pruebas de licencias. Uso: node ventas/test.js [ruta a la clave privada JWK]
// Sin clave privada solo se prueban los rechazos.
const assert = require('assert');
const fs = require('fs');
global.localStorage = (() => { const m = {}; return { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); } }; })();
const L = require('./licencia.js');

(async () => {
  // Rechazos
  for (const bad of ['', 'hola', 'abc.def', 'a.b.c', '%%%.%%%']) {
    assert.strictEqual((await L.verify(bad)).ok, false, bad);
  }
  assert.strictEqual(L.extract('https://x/fiado-facil/#activar=AAA.BBB'), 'AAA.BBB');

  // Un código firmado por OTRA clave no debe pasar
  const { subtle } = globalThis.crypto;
  const fake = await subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const forged = await L.sign(fake.privateKey, { p: 'pack', n: 'Pirata', e: '', t: '2026-12-07' });
  assert.strictEqual((await L.verify(forged)).ok, false);

  const privPath = process.argv[2];
  if (privPath) {
    const jwk = JSON.parse(fs.readFileSync(privPath, 'utf8'));
    const key = await subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const code = await L.sign(key, { p: 'fiado', n: 'Bodega Doña Carmen', e: '', t: '2026-12-07' });
    const ok = await L.verify(code);
    assert.ok(ok.ok); assert.strictEqual(ok.plan, 'fiado'); assert.strictEqual(ok.name, 'Bodega Doña Carmen');
    assert.ok(L.covers(ok, 'fiado')); assert.ok(!L.covers(ok, 'junta'));

    // Alterar un solo carácter de los datos invalida la firma
    const [d, s] = code.split('.');
    const tampered = L.b64uEnc(new TextEncoder().encode(JSON.stringify({ p: 'pack', n: 'Bodega Doña Carmen', e: '', t: '2026-12-07' }))) + '.' + s;
    assert.strictEqual((await L.verify(tampered)).ok, false);

    // Vencimiento
    const exp = await L.sign(key, { p: 'pack', n: 'X', e: '2026-12-31', t: '2026-12-01' });
    assert.ok((await L.verify(exp, new Date(2026, 11, 31))).ok);
    const late = await L.verify(exp, new Date(2027, 0, 1));
    assert.strictEqual(late.ok, false); assert.ok(late.expired);

    // Guardado y estado
    assert.strictEqual((await L.status('fiado')).pro, false);
    const r = await L.activate('https://sitio/#activar=' + code, 'junta'); // código de fiado en la app de juntas
    assert.strictEqual(r.ok, false);
    assert.strictEqual((await L.status('fiado')).pro, true);  // pero quedó guardado para Fiado
    assert.strictEqual((await L.status('junta')).pro, false);
    const pack = await L.sign(key, { p: 'pack', n: 'Y', e: '', t: '2026-12-07' });
    assert.ok((await L.activate(pack, 'junta')).ok);
    assert.strictEqual((await L.status('junta')).pro, true);
    assert.ok(code.length < 260, 'código corto: ' + code.length);
    console.log('OK con clave privada · largo del código', code.length);
  }
  console.log('OK: pruebas de licencias pasaron');
})().catch(e => { console.error(e); process.exit(1); });
