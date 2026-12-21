/* CraftRuv Studio — параметрический движок корпусной мебели (демонстратор).
 * Работает в браузере (window.CraftRuvEngine) и в Node (module.exports).
 * Это планировочная модель стоимости: цены — допущения, не оферта.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) module.exports = factory();
  else root.CraftRuvEngine = factory();
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MATERIALS = {
    ldsp_white: { id: 'ldsp_white', name: 'ЛДСП 16 мм (белый)', thickness: 16, price_per_m2: 1100 },
    ldsp_oak:   { id: 'ldsp_oak',   name: 'ЛДСП 16 мм (дуб сонома)', thickness: 16, price_per_m2: 1250 },
    mdf_18:     { id: 'mdf_18',     name: 'МДФ 18 мм (эмаль)', thickness: 18, price_per_m2: 2200 },
    plywood_18: { id: 'plywood_18', name: 'Фанера 18 мм', thickness: 18, price_per_m2: 1500 }
  };

  var PRICES = {
    hdf_back_per_m2: 320,
    edge_band_per_m: 35,
    hinge_per_pc: 180,
    handle_per_pc: 250,
    leg_per_pc: 160,
    connector_kit: 900,
    labor_per_m2: 4000,
    margin_pct: 45,
    sheet_w_mm: 2800,
    sheet_h_mm: 2070,
    sheet_utilization: 0.78,
    door_gap_mm: 3,
    back_panel_thickness: 3
  };

  var TYPES = {
    wardrobe:  { id: 'wardrobe',  name: 'Шкаф',    default_w: 800, default_h: 2100, default_d: 550, default_shelves: 4, default_doors: 2 },
    shelving:  { id: 'shelving',  name: 'Стеллаж', default_w: 800, default_h: 1800, default_d: 400, default_shelves: 4, default_doors: 0 },
    nightstand:{ id: 'nightstand',name: 'Тумба',   default_w: 500, default_h: 600,  default_d: 400, default_shelves: 1, default_doors: 1 }
  };

  function clampInt(v, min, max, dflt) {
    v = parseInt(v, 10);
    if (isNaN(v)) v = dflt;
    return Math.max(min, Math.min(max, v));
  }

  function normalizeInput(raw) {
    raw = raw || {};
    var type = TYPES[raw.type] ? raw.type : 'wardrobe';
    var t = TYPES[type];
    var materialId = MATERIALS[raw.materialId] ? raw.materialId : 'ldsp_white';
    var width = clampInt(raw.width, 300, 2400, t.default_w);
    var height = clampInt(raw.height, 300, 2600, t.default_h);
    var depth = clampInt(raw.depth, 250, 800, t.default_d);
    var shelves = clampInt(raw.shelves, 0, 12, t.default_shelves);
    var doors = clampInt(raw.doors, 0, 4, t.default_doors);
    if (type === 'shelving') doors = 0;
    if (raw.doors === 0 || raw.doors === '0') doors = 0;
    return {
      type: type,
      width: width,
      height: height,
      depth: depth,
      shelves: shelves,
      doors: doors,
      materialId: materialId,
      backPanel: raw.backPanel !== false && raw.backPanel !== 'false',
      clientName: (raw.clientName || '').toString().slice(0, 120),
      offerNumber: (raw.offerNumber || 'CR-' + new Date().getFullYear() + '-001').toString().slice(0, 40),
      date: (raw.date || new Date().toISOString().slice(0, 10)).toString()
    };
  }

  function round2(x) { return Math.round(x * 100) / 100; }

  function computeParts(input) {
    var t = MATERIALS[input.materialId];
    var th = t.thickness;
    var w = input.width, h = input.height, d = input.depth;
    var parts = [];
    function add(name, wd, ht, qty, edge, note) {
      if (qty <= 0 || wd <= 0 || ht <= 0) return;
      parts.push({
        name: name, width_mm: wd, height_mm: ht, thickness_mm: th, qty: qty,
        edge_band_m: round2(edge * qty / 1000),
        area_m2: round2((wd * ht / 1e6) * qty),
        note: note || ''
      });
    }
    // боковины: кромка по переднему торцу (высота)
    add('Боковина', d, h, 2, h, 'высота по переднему ребру');
    // крыша и дно
    var innerW = w - 2 * th;
    add('Крыша / дно', innerW, d, 2, innerW, 'кромка по переднему ребру');
    // полки
    if (input.shelves > 0) add('Полка', innerW, d - 20, input.shelves, innerW, 'глубина −20 мм');
    // фасады
    if (input.doors > 0) {
      var doorW = Math.floor((w - 6 - (input.doors - 1) * PRICES.door_gap_mm * 2) / input.doors);
      var doorH = h - 4;
      add('Фасад (дверца)', doorW, doorH, input.doors, 2 * doorH + 2 * doorW, 'зазор 3 мм; кромка 4 стороны');
    }
    // задняя стенка
    if (input.backPanel) {
      parts.push({
        name: 'Задняя стенка (ХДФ 3 мм)', width_mm: w, height_mm: h, thickness_mm: PRICES.back_panel_thickness,
        qty: 1, edge_band_m: 0, area_m2: round2(w * h / 1e6), note: 'ХДФ 3 мм'
      });
    }
    return parts;
  }

  function computeMaterials(parts, input) {
    var t = MATERIALS[input.materialId];
    var panelArea = 0, backArea = 0, edgeM = 0;
    parts.forEach(function (p) {
      if (p.name.indexOf('Задняя стенка') === 0) backArea += p.area_m2;
      else { panelArea += p.area_m2; edgeM += p.edge_band_m; }
    });
    panelArea = round2(panelArea);
    backArea = round2(backArea);
    edgeM = round2(edgeM);
    var sheetArea = (PRICES.sheet_w_mm * PRICES.sheet_h_mm) / 1e6;
    var sheets = panelArea > 0 ? Math.ceil(panelArea / (sheetArea * PRICES.sheet_utilization)) : 0;
    return {
      panel_area_m2: panelArea,
      back_area_m2: backArea,
      edge_band_m: edgeM,
      sheets_needed: sheets,
      sheet_area_m2: round2(sheetArea)
    };
  }

  function estimateCost(input) {
    var parts = computeParts(input);
    var t = MATERIALS[input.materialId];
    var m = computeMaterials(parts, input);
    var panelCost = m.panel_area_m2 * t.price_per_m2;
    var backCost = m.back_area_m2 * PRICES.hdf_back_per_m2;
    var edgeCost = m.edge_band_m * PRICES.edge_band_per_m;
    var doors = input.doors;
    var hinges = input.type === 'nightstand' ? doors * 2 : doors * (input.height > 1500 ? 4 : 2);
    var handles = doors;
    var hardware = hinges * PRICES.hinge_per_pc + handles * PRICES.handle_per_pc + 4 * PRICES.leg_per_pc + PRICES.connector_kit;
    var frontArea = (input.width * input.height) / 1e6;
    var labor = frontArea * PRICES.labor_per_m2;
    var direct = panelCost + backCost + edgeCost + hardware + labor;
    var margin = direct * PRICES.margin_pct / 100;
    var total = direct + margin;
    function r(x) { return Math.round(x); }
    return {
      parts: parts,
      materials: m,
      material_name: t.name,
      lines: [
        { name: 'Материал корпуса (' + t.name + ')', detail: m.panel_area_m2 + ' м²', sum: r(panelCost) },
        { name: 'Задняя стенка ХДФ 3 мм', detail: m.back_area_m2 + ' м²', sum: r(backCost) },
        { name: 'Кромка ПВХ', detail: m.edge_band_m + ' м.п.', sum: r(edgeCost) },
        { name: 'Фурнитура (петли ' + hinges + ', ручки ' + handles + ', ножки 4, крепёж)', detail: 'компл.', sum: r(hardware) },
        { name: 'Работа: раскрой, кромкование, сборка', detail: round2(frontArea) + ' м²', sum: r(labor) }
      ],
      direct_cost: r(direct),
      margin_pct: PRICES.margin_pct,
      margin_sum: r(margin),
      total: r(total),
      total_per_m2: frontArea > 0 ? r(total / frontArea) : 0,
      disclaimer: 'Предварительный расчёт. Цены — плановые допущения, требуют подтверждения. Не является публичной офертой.'
    };
  }

  function formatOffer(input, calc) {
    var t = TYPES[input.type];
    var lines = [];
    lines.push('КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ ' + input.offerNumber + ' от ' + input.date);
    lines.push('CraftRuv Studio (CONVERGENTA)');
    if (input.clientName) lines.push('Клиент: ' + input.clientName);
    lines.push('');
    lines.push('Изделие: ' + t.name + ' ' + input.width + '×' + input.height + '×' + input.depth + ' мм');
    lines.push('Материал: ' + calc.material_name + '; полок: ' + input.shelves + '; дверей: ' + input.doors);
    lines.push('');
    lines.push('Состав:');
    calc.lines.forEach(function (l) { lines.push(' - ' + l.name + ' (' + l.detail + '): ' + l.sum + ' руб.'); });
    lines.push('');
    lines.push('Итого: ' + calc.total + ' руб. (включая маржу ' + calc.margin_pct + '%)');
    lines.push('Ориентир удельной цены: ' + calc.total_per_m2 + ' руб./м².');
    lines.push('');
    lines.push(calc.disclaimer);
    lines.push('Срок действия предложения: 14 календарных дней.');
    return lines.join('\n');
  }

  function partsToCSV(parts) {
    var rows = [['Деталь', 'Ширина, мм', 'Высота, мм', 'Толщина, мм', 'Кол-во', 'Кромка, м.п.', 'Площадь, м²', 'Примечание']];
    parts.forEach(function (p) {
      rows.push([p.name, p.width_mm, p.height_mm, p.thickness_mm, p.qty, p.edge_band_m, p.area_m2, p.note]);
    });
    return rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(';');
    }).join('\n');
  }

  return {
    MATERIALS: MATERIALS, PRICES: PRICES, TYPES: TYPES,
    normalizeInput: normalizeInput,
    computeParts: computeParts,
    computeMaterials: computeMaterials,
    estimateCost: estimateCost,
    formatOffer: formatOffer,
    partsToCSV: partsToCSV
  };
}));
