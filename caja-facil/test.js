const assert = require('assert');
const C = require('./core.js');

assert.strictEqual(C.parseSoles('12.5'), 1250);
assert.strictEqual(C.parseSoles('1500'), 150000);
assert.strictEqual(C.parseSoles('0,10'), 10);
assert.strictEqual(C.parseSoles('0'), null);
assert.strictEqual(C.parseSoles('-3'), null);
assert.strictEqual(C.parseSoles('1.234'), null);
assert.strictEqual(C.formatSoles(120050), 'S/ 1,200.50');
assert.strictEqual(C.formatSoles(-500), '-S/ 5.00');
assert.strictEqual(C.formatSoles(500, true), '+S/ 5.00');

assert.strictEqual(C.addMonths('2026-12', 1), '2027-01');
assert.strictEqual(C.addMonths('2026-01', -1), '2025-12');
assert.strictEqual(C.addMonths('2026-12', -13), '2025-11');
assert.strictEqual(C.monthName('2026-12'), 'Diciembre 2026');
assert.strictEqual(C.monthName('2026-02', true), 'feb');
assert.deepStrictEqual(C.monthRange('2026-02'), { from: '2026-02-01', to: '2026-02-31' });
assert.ok('2026-02-28' >= '2026-02-01' && '2026-02-28' <= '2026-02-31');
assert.ok(!C.isDate('2026-02-30'));
assert.strictEqual(C.dayLabel('2026-12-07', '2026-12-07'), 'Hoy');
assert.strictEqual(C.dayLabel('2026-12-06', '2026-12-07'), 'Ayer');
assert.strictEqual(C.dayLabel('2026-11-30', '2026-12-01'), 'Ayer');
assert.strictEqual(C.dayLabel('2026-12-01', '2026-12-07'), '1 de diciembre');

assert.strictEqual(C.cat('negocio', 'in', 'ventas').name, 'Ventas');
assert.strictEqual(C.cat('personal', 'out', 'inventado').name, 'Otros');
assert.strictEqual(C.pago('yape').name, 'Yape');

assert.throws(() => C.cleanMov({ tipo: 'x', cents: 100, fecha: '2026-12-07' }));
assert.throws(() => C.cleanMov({ tipo: 'in', cents: 1.5, fecha: '2026-12-07' }));
assert.throws(() => C.cleanMov({ tipo: 'in', cents: 100, fecha: '07/12/2026' }));
const m = C.cleanMov({ tipo: 'out', cents: 100, fecha: '2026-12-07', nota: '  pan  ', extra: 'x' });
assert.deepStrictEqual(Object.keys(m).sort(), ['cat', 'cents', 'creado', 'fecha', 'nota', 'pago', 'tipo']);
assert.strictEqual(m.nota, 'pan');

const movs = [
  { tipo: 'in', cents: 10000, cat: 'ventas', pago: 'yape', fecha: '2026-12-07', creado: 2 },
  { tipo: 'in', cents: 5000, cat: 'ventas', pago: 'efectivo', fecha: '2026-12-06', creado: 1 },
  { tipo: 'out', cents: 3000, cat: 'mercaderia', pago: 'efectivo', fecha: '2026-12-07', creado: 3 },
  { tipo: 'out', cents: 1000, cat: 'transporte', pago: 'plin', fecha: '2026-11-20', creado: 0 },
];
assert.deepStrictEqual(C.totals(movs), { in: 15000, out: 4000, neto: 11000 });
const g = C.groupBy(movs, 'in', x => x.pago);
assert.deepStrictEqual(g.map(x => x.key), ['yape', 'efectivo']);
assert.ok(Math.abs(g[0].pct - 2 / 3) < 1e-9);
const bm = C.byMonth(movs, '2026-12', 3);
assert.deepStrictEqual(bm.map(r => r.ym), ['2026-10', '2026-11', '2026-12']);
assert.deepStrictEqual([bm[1].out, bm[2].in, bm[2].out], [1000, 15000, 3000]);
const days = C.byDay(movs);
assert.deepStrictEqual(days.map(d => d.fecha), ['2026-12-07', '2026-12-06', '2026-11-20']);
assert.strictEqual(days[0].movs[0].creado, 3); // lo último anotado primero
assert.strictEqual(days[0].neto, 7000);

assert.ok(C.donutSVG(C.groupBy(movs, 'out', x => x.cat)).includes('stroke-dasharray'));
assert.ok(C.donutSVG([]).includes('<svg'));
assert.ok(C.barsSVG(bm).includes('dic'));

const csv = C.toCSV([{ ...movs[2], esp: 'negocio', nota: '=HACK()' }]);
assert.ok(csv.includes('"Negocio"') && csv.includes(',-30.00,') && csv.includes(`"'=HACK()"`) && csv.includes('"Mercadería"'));

console.log('OK: todas las pruebas pasaron');
