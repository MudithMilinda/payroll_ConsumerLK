const pool = require('../config/db');

const defaults = [
  { from: 0, to: 150000, rate: 0, deduction: 0 },
  { from: 150000, to: 233333, rate: 6, deduction: 9000 },
  { from: 233333, to: 275000, rate: 18, deduction: 37000 },
  { from: 275000, to: 316667, rate: 24, deduction: 53500 },
  { from: 316667, to: 358333, rate: 30, deduction: 72500 },
  { from: 358333, to: null, rate: 36, deduction: 94000 },
];

function normalize(slabs) {
  if (!Array.isArray(slabs) || !slabs.length || slabs.length > 100) throw new Error('Add at least one tax slab.');
  const result = slabs.map(s => {
    let rate = s.rate, deduction = s.deduction;
    if (rate == null && typeof s.calc === 'string') {
      if (/^relief from tax$/i.test(s.calc.trim())) { rate = 0; deduction = 0; }
      else {
        const match = s.calc.match(/^(\d+(?:\.\d+)?)%.*less\s+Rs\.?\s*([\d,]+(?:\.\d+)?)/i);
        if (match) { rate = Number(match[1]); deduction = Number(match[2].replace(/,/g, '')); }
      }
    }
    if (s.from === '' || s.from == null || rate === '' || rate == null) throw new Error('Each slab needs a starting amount and rate.');
    const row = { from: Number(s.from), to: s.to === '' || s.to == null ? null : Number(s.to), rate: Number(rate), deduction: Number(deduction ?? 0) };
    if (![row.from, row.rate, row.deduction].every(Number.isFinite) || row.from < 0 || row.rate < 0 || row.rate > 100 || row.deduction < 0 || (row.to !== null && (!Number.isFinite(row.to) || row.to <= row.from))) throw new Error('Invalid tax slab values.');
    return row;
  });
  if (result[0].from !== 0 || result[result.length - 1].to !== null || result.some((s, i) => i > 0 && (result[i - 1].to === null || s.from !== result[i - 1].to))) throw new Error('Slabs must start at 0, be continuous and end with an unlimited range.');

  // Deduction is derived from the preceding progressive slabs so that the
  // `income × rate − deduction` formula remains continuous at every boundary.
  let taxBeforeCurrentSlab = 0;
  return result.map((slab) => {
    const deduction = Math.round(slab.from * slab.rate / 100 - taxBeforeCurrentSlab + Number.EPSILON);
    if (slab.to !== null) taxBeforeCurrentSlab += (slab.to - slab.from) * slab.rate / 100;
    return { ...slab, deduction };
  });
}

async function loadTaxSlabs() {
  await pool.query('CREATE TABLE IF NOT EXISTS tax_settings (id INT PRIMARY KEY, slabs TEXT NOT NULL)');
  await pool.query('INSERT IGNORE INTO tax_settings (id, slabs) VALUES (1, ?)', [JSON.stringify(defaults)]);
  const [rows] = await pool.query('SELECT slabs FROM tax_settings WHERE id = 1');
  return normalize(JSON.parse(rows[0].slabs));
}

function calculateTax(income, slabs) {
  const salary = Number(income) || 0;
  const slab = slabs.find(s => salary > s.from && (s.to === null || salary <= s.to));
  return slab ? Math.max(0, salary * slab.rate / 100 - slab.deduction) : 0;
}
module.exports = { loadTaxSlabs, normalize, calculateTax };
