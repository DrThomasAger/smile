// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// The second wait, from Enter to the program's reply, for how long the host waits before sending an instruction
// again. Each sent try is a row labelled by whether it replied within a candidate wait, and the smallest candidate
// the tree passes for every program becomes that program's resend wait in waits/model.json.
const fs = require('fs'), path = require('path'), T = require('./tree');
const log = fs.readFileSync(path.join(__dirname, 'log.jsonl'), 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse).filter(r => r.submitted);
const WAITS = [250, 500, 1000, 2000, 4000, 8000, 16000];
const rows = log.flatMap(r => WAITS.map(w => ({ features: { program: r.program, wait: w }, label: r.ms <= w })));
const { train, validation } = T.holdOut(rows), tree = T.train(train, 4), score = T.f1(tree, validation);
const programs = [...new Set(log.map(r => r.program))];
const pick = p => { for (const w of WAITS) if (T.predict(tree, { program: p, wait: w })) return w; return null; };
// the resend wait is twice the smallest wait that always held, so a slower moment still counts as followed
const resend = Object.fromEntries(programs.map(p => [p, pick(p) == null ? null : 2 * pick(p)]));
const most = Object.fromEntries(programs.map(p => [p, Math.max(...log.filter(r => r.program === p).map(r => r.ms))]));
console.log(T.rules(tree)); console.log(`rows ${rows.length}, validation ${validation.length}`, score); console.log('slowest reply seen', most, 'resend wait', resend);
const f = path.join(__dirname, 'model.json'), m = JSON.parse(fs.readFileSync(f, 'utf8'));
fs.writeFileSync(f, JSON.stringify({ ...m, resend: { trained: new Date().toISOString(), validation: score, waits: resend, slowest: most, tree } }, null, 1));
