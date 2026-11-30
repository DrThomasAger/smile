// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// Trains the wait tree on waits/log.jsonl, holds out every third row of each label as validation, prints the rules,
// the F1 on validation, and the predicted delay for each program, and writes them to waits/model.json for the host.
const fs = require('fs'), path = require('path'), T = require('./tree');
const rows = fs.readFileSync(path.join(__dirname, 'log.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)
  .map(r => ({ features: { program: r.program, gap: r.gap }, label: !!r.submitted }));
const { train, validation } = T.holdOut(rows), tree = T.train(train), score = T.f1(tree, validation);
const gaps = [...new Set(rows.map(r => r.features.gap))], programs = [...new Set(rows.map(r => r.features.program))];
const delays = Object.fromEntries(programs.map(p => [p, T.predictDelay(tree, { program: p }, gaps)]));
console.log(T.rules(tree)); console.log(`rows ${rows.length}, train ${train.length}, validation ${validation.length}`, score); console.log('predicted delay', delays);
fs.writeFileSync(path.join(__dirname, 'model.json'), JSON.stringify({ trained: new Date().toISOString(), rows: rows.length, validation: score, delays, tree }, null, 1));
