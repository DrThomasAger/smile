// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// Trains the wait tree on waits/log.jsonl, sets aside every third row of each label as validation, prints the tree as if and else branches,
// the F1 on validation, and the predicted delay for each program, and writes them to waits/model.json for the host.
const fs = require('fs'), path = require('path'), T = require('./tree');
const rows = fs.readFileSync(path.join(__dirname, 'log.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)
  .map(r => ({ features: { program: r.program, gap: r.gap, chars: r.chars }, label: !!r.submitted }));
const { train, validation } = T.holdOut(rows), tree = T.train(train), score = T.f1(tree, validation);
const gaps = [...new Set(rows.map(r => r.features.gap))], programs = [...new Set(rows.map(r => r.features.program))];
// the delay for each program at each length seen, so the host can read the length of what it sends
const lengths = [...new Set(rows.map(r => r.features.chars))].sort((a, b) => a - b);
// The tree's delay, raised to the smallest gap at or above it where no logged row of that program failed, since one row
// at gap 0 for claude was not submitted (2026-12-01, 73 characters) and one failing row among the 25 Claude Code rows at that gap is too few for the tree to give it its own leaf.
const clean = (p, d) => [...gaps].sort((a, b) => a - b).filter(g => g >= d).find(g => !rows.some(r => r.features.program === p && r.features.gap === g && !r.label)) ?? d;
const delays = Object.fromEntries(programs.map(p => [p, clean(p, T.predictDelay(tree, { program: p, chars: Math.max(...lengths) }, gaps))]));
const byLength = Object.fromEntries(programs.map(p => [p, Object.fromEntries(lengths.map(c => [c, clean(p, T.predictDelay(tree, { program: p, chars: c }, gaps))]))]));
console.log('by length', JSON.stringify(byLength));
console.log(T.rules(tree)); console.log(`rows ${rows.length}, train ${train.length}, validation ${validation.length}`, score); console.log('predicted delay', delays);
fs.writeFileSync(path.join(__dirname, 'model.json'), JSON.stringify({ trained: new Date().toISOString(), rows: rows.length, validation: score, delays, byLength, tree }, null, 1));
