const test = require('node:test');
const assert = require('node:assert');
const E = require('../engine.js');

test('normalizeInput clamps and applies defaults', () => {
  const i = E.normalizeInput({ width: '99999', height: '50', depth: '550', shelves: '4', doors: '2' });
  assert.equal(i.width, 2400);
  assert.equal(i.height, 300);
  assert.equal(i.materialId, 'ldsp_white');
  assert.equal(i.type, 'wardrobe');
});

test('parts for wardrobe 800x2100x550', () => {
  const i = E.normalizeInput({ type: 'wardrobe', width: 800, height: 2100, depth: 550, shelves: 4, doors: 2 });
  const p = E.computeParts(i);
  const byName = Object.fromEntries(p.map(x => [x.name, x]));
  assert.equal(byName['Боковина'].qty, 2);
  assert.equal(byName['Боковина'].width_mm, 550);
  assert.equal(byName['Боковина'].height_mm, 2100);
  assert.equal(byName['Крыша / дно'].qty, 2);
  assert.equal(byName['Крыша / дно'].width_mm, 768);
  assert.equal(byName['Полка'].qty, 4);
  assert.equal(byName['Полка'].height_mm, 530);
  assert.equal(byName['Фасад (дверца)'].qty, 2);
  assert.equal(byName['Задняя стенка (ХДФ 3 мм)'].qty, 1);
  const totalArea = p.reduce((a, x) => a + x.area_m2, 0);
  assert.ok(totalArea > 6 && totalArea < 15, 'area ' + totalArea);
});

test('cost grows with width and doors add fronts', () => {
  const base = E.estimateCost(E.normalizeInput({ type: 'wardrobe', width: 800, height: 2100, depth: 550, doors: 0 }));
  const wide = E.estimateCost(E.normalizeInput({ type: 'wardrobe', width: 1200, height: 2100, depth: 550, doors: 0 }));
  const doors = E.estimateCost(E.normalizeInput({ type: 'wardrobe', width: 800, height: 2100, depth: 550, doors: 2 }));
  assert.ok(wide.total > base.total);
  assert.ok(doors.total > base.total);
  assert.ok(doors.total > 25000);
});

test('materials and sheets', () => {
  const i = E.normalizeInput({ type: 'shelving', width: 1000, height: 2000, depth: 400, shelves: 5, doors: 0 });
  const c = E.estimateCost(i);
  assert.ok(c.materials.panel_area_m2 > 3);
  assert.ok(c.materials.sheets_needed >= 1);
  assert.ok(c.materials.edge_band_m > 5);
});

test('offer text and csv', () => {
  const i = E.normalizeInput({ clientName: 'Тест Клиент', offerNumber: 'CR-TEST-1', date: '2026-12-21' });
  const c = E.estimateCost(i);
  const text = E.formatOffer(i, c);
  assert.ok(text.includes('CR-TEST-1'));
  assert.ok(text.includes('Тест Клиент'));
  assert.ok(text.includes('Итого'));
  const csv = E.partsToCSV(c.parts);
  assert.ok(csv.split('\n').length === c.parts.length + 1);
  assert.ok(csv.startsWith('"Деталь"'));
});

test('all furniture types produce parts', () => {
  for (const t of Object.keys(E.TYPES)) {
    const i = E.normalizeInput({ type: t });
    const c = E.estimateCost(i);
    assert.ok(c.parts.length >= 3, t);
    assert.ok(c.total > 5000, t);
  }
});
