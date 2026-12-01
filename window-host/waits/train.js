// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// Trains the wait tree on waits/log.jsonl, holds out every third row of each label as validation, prints the rules,
// the F1 on validation, and the predicted delay for each program, and writes them to waits/model.json for the host.
const fs = require('fs'), path = require('path'), T = require('./tree');
const rows = fs.readFileSync(path.join(__dirname, 'log.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)
  .map(r => ({ features: { program: r.program, gap: r.gap, chars: r.chars }, label: !!r.submitted }));
const { train, validation } = T.holdOut(rows), tree = T.train(train), score = T.f1(tree, validation);
const gaps = [...new Set(rows.map(r => r.features.gap))], programs = [...new Set(rows.map(r => r.features.program))];
// the delay for each program at each length seen, so the host can read the length of what it sends
const lengths = [...new Set(rows.map(r => r.features.chars))].sort((a, b) => a - b);
const delays = Object.fromEntries(programs.map(p => [p, T.predictDelay(tree, { program: p, chars: Math.max(...lengths) }, gaps)]));
const byLength = Object.fromEntries(programs.map(p => [p, Object.fromEntries(lengths.map(c => [c, T.predictDelay(tree, { program: p, chars: c }, gaps)]))]));
console.log('by length', JSON.stringify(byLength));
console.log(T.rules(tree)); console.log(`rows ${rows.length}, train ${train.length}, validation ${validation.length}`, score); console.log('predicted delay', delays);
fs.writeFileSync(path.join(__dirname, 'model.json'), JSON.stringify({ trained: new Date().toISOString(), rows: rows.length, validation: score, delays, byLength, tree }, null, 1));
