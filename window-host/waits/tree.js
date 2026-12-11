// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// A small decision tree, readable as if and else branches, trained on logged waits. Pure functions of plain data.
// A row is { features: { name: number | string }, label: true | false }.
const gini = rows => { if (!rows.length) return 0; const p = rows.filter(r => r.label).length / rows.length; return 1 - p * p - (1 - p) * (1 - p); };
const majority = rows => rows.filter(r => r.label).length * 2 >= rows.length && rows.length > 0;

// Every split worth trying: a number below or at a threshold, or a word equal to a value.
const splits = rows => { const out = [];
  for (const f of Object.keys(rows[0]?.features || {})) {
    const vals = [...new Set(rows.map(r => r.features[f]))];
    if (vals.every(v => typeof v === 'number')) { const s = vals.sort((a, b) => a - b); for (let i = 0; i + 1 < s.length; i++) out.push({ f, le: (s[i] + s[i + 1]) / 2 }); }
    else for (const v of vals) out.push({ f, eq: v });
  } return out; };
const test = (s, x) => s.le !== undefined ? x[s.f] <= s.le : x[s.f] === s.eq;

const train = (rows, depth = 4, minRows = 2) => {
  const leaf = { leaf: true, label: majority(rows), n: rows.length };
  if (depth === 0 || rows.length < minRows || gini(rows) === 0) return leaf;
  let best = null;
  for (const s of splits(rows)) { const a = rows.filter(r => test(s, r.features)), b = rows.filter(r => !test(s, r.features));
    if (!a.length || !b.length) continue; const g = (a.length * gini(a) + b.length * gini(b)) / rows.length;
    if (!best || g < best.g - 1e-12) best = { s, a, b, g }; }
  if (!best || best.g >= gini(rows)) return leaf;
  return { split: best.s, yes: train(best.a, depth - 1, minRows), no: train(best.b, depth - 1, minRows), n: rows.length };
};
const predict = (t, x) => t.leaf ? t.label : predict(test(t.split, x) ? t.yes : t.no, x);
const rules = (t, pad = '') => t.leaf ? `${pad}=> ${t.label ? 'submitted' : 'not submitted'} (${t.n} rows)\n`
  : `${pad}if ${t.split.f} ${t.split.le !== undefined ? '<= ' + t.split.le : '= ' + t.split.eq}\n${rules(t.yes, pad + '  ')}${pad}else\n${rules(t.no, pad + '  ')}`;
const f1 = (t, rows) => { let tp = 0, fp = 0, fn = 0; for (const r of rows) { const p = predict(t, r.features); if (p && r.label) tp++; else if (p) fp++; else if (r.label) fn++; }
  const precision = tp + fp ? tp / (tp + fp) : 1, recall = tp + fn ? tp / (tp + fn) : 1; return { f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0, precision, recall, tp, fp, fn }; };
// The same split for any run: every kth row of each label goes to validation.
const holdOut = (rows, k = 3) => { const v = [], tr = []; for (const lab of [true, false]) rows.filter(r => r.label === lab).forEach((r, i) => (i % k === k - 1 ? v : tr).push(r)); return { train: tr, validation: v }; };
// The predicted delay: the smallest gap of the given ones that the tree says is submitted.
const predictDelay = (t, base, gaps) => { for (const g of [...gaps].sort((a, b) => a - b)) if (predict(t, { ...base, gap: g })) return g; return null; };
module.exports = { gini, train, predict, rules, f1, holdOut, predictDelay };
