const assert = require('assert');
const C = require('./core.js');

assert.strictEqual(C.parseSoles('100'), 10000);
assert.strictEqual(C.parseSoles('50,5'), 5050);
assert.strictEqual(C.parseSoles('0'), null);
assert.strictEqual(C.formatSoles(120000), 'S/ 1,200.00');
assert.strictEqual(C.normalizePhone('987654321'), '51987654321');
assert.strictEqual(C.normalizePhone('12345'), null);

assert.ok(C.isDate('2026-12-01'));
assert.ok(!C.isDate('2026-02-30'));
assert.ok(!C.isDate('01/12/2026'));

// Fechas
assert.strictEqual(C.roundDate('2026-12-01', 'semanal', 0), '2026-12-01');
assert.strictEqual(C.roundDate('2026-12-29', 'semanal', 1), '2027-01-05');
assert.strictEqual(C.roundDate('2026-12-01', 'quincenal', 2), '2026-12-29');
assert.strictEqual(C.roundDate('2027-01-31', 'mensual', 1), '2027-02-28');
assert.strictEqual(C.roundDate('2027-01-31', 'mensual', 2), '2027-03-31');
assert.strictEqual(C.roundDate('2027-11-15', 'mensual', 3), '2028-02-15');
assert.strictEqual(C.roundDate('2028-01-31', 'mensual', 1), '2028-02-29'); // bisiesto
assert.strictEqual(C.prettyDate('2026-12-01'), 'mar 1 dic 2026');

// Junta
const j = { name: 'Junta del mercado', cents: 10000, freq: 'semanal', start: '2026-12-01', receiverPays: true,
  members: [{ id: 'a', name: 'Ana' }, { id: 'b', name: 'Beto' }, { id: 'c', name: 'Carla' }], paid: {}, delivered: {} };
assert.strictEqual(C.pot(j), 30000);
assert.strictEqual(C.payers(j, 0).length, 3);
j.receiverPays = false;
assert.strictEqual(C.pot(j), 20000);
assert.deepStrictEqual(C.payers(j, 1).map(m => m.id), ['a', 'c']);
j.receiverPays = true;

assert.strictEqual(C.hasActivity(j), false);
j.paid = { 0: { a: true, b: true } };
let st = C.roundStatus(j, 0);
assert.strictEqual(st.paidCount, 2); assert.strictEqual(st.collected, 20000); assert.strictEqual(st.receiver.name, 'Ana');
assert.strictEqual(C.hasActivity(j), true);
assert.strictEqual(C.currentRound(j), 0);
j.delivered = { 0: true };
assert.strictEqual(C.currentRound(j), 1);
j.delivered = { 0: true, 1: true, 2: true };
assert.strictEqual(C.currentRound(j), -1);
// pagos desmarcados no cuentan como actividad
assert.strictEqual(C.hasActivity({ paid: { 0: { a: false } }, delivered: {} }), false);

// Sorteo: mismos elementos, sin perder ni duplicar
const s = C.shuffle([1, 2, 3, 4, 5]);
assert.deepStrictEqual(s.slice().sort(), [1, 2, 3, 4, 5]);
let r = 0; const seq = [0.9, 0.1, 0.5, 0.3];
assert.deepStrictEqual(C.shuffle(['a', 'b', 'c'], () => seq[r++]).slice().sort(), ['a', 'b', 'c']);

const txt = C.scheduleText(j);
assert.ok(txt.includes('1. mar 1 dic 2026 → Ana ✅'));
assert.ok(txt.includes('3. mar 15 dic 2026 → Carla'));

assert.strictEqual(C.fillTemplate('Hola {nombre} {x}', { nombre: 'Ana' }), 'Hola Ana {x}');

// Copia de seguridad
const ok = C.sanitizeBackup({ juntas: [JSON.parse(JSON.stringify(j))] });
assert.strictEqual(ok.juntas[0].members.length, 3);
assert.throws(() => C.sanitizeBackup({ juntas: [{ ...j, cents: -5 }] }));
assert.throws(() => C.sanitizeBackup({ juntas: [{ ...j, start: '2026-13-01' }] }));
assert.throws(() => C.sanitizeBackup({}));

console.log('OK: todas las pruebas pasaron');
