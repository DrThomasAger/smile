// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// Logs how long Claude Code takes to finish replies of real length. One window is kept. Each try asks for n
// sentences about a kind subject and ends with an upper-case end word, and the time from Enter to the end word is
// logged to waits/reply_log.jsonl with n and the length of the instruction. node waits/collect_reply.js [repeats]
const os = require('os'), fs = require('fs'), path = require('path'), pty = require('node-pty'), L = require('../logic');
const LOG = path.join(__dirname, 'reply_log.jsonl'), SIZES = [1, 3, 9, 27], REPEATS = +process.argv[2] || 3;
const SUBJECTS = ['jasmine', 'lotus flowers', 'a quiet brook', 'morning light', 'kind gardeners'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'reply-'));
  const t = pty.spawn('bash', ['-lc', 'claude --model claude-haiku-5-5'], { cols: 120, rows: 40, cwd: dir, env: process.env });
  let buf = '', last = Date.now(), answered = null; t.onData(d => { buf += d; last = Date.now(); });
  const t0 = Date.now(); while (Date.now() - t0 < 60000) { const r = Date.now() - last > L.K.QUIET_MS && L.screenAnswer(buf, L.K.SCREENS, answered);
    if (r) { answered = r.name; for (const k of r.keys) { t.write(k); await sleep(300); } } if (/forshortcuts/.test(L.plain(buf).replace(/\s+/g, ''))) break; await sleep(100); }
  let n = 2000;
  for (let rep = 0; rep < REPEATS; rep++) for (const size of SIZES) {
    const end = `LOTUSEND${++n}`, words = `write ${size} gentle sentences about ${SUBJECTS[n % SUBJECTS.length]}, then on its own line the word lotusend${n} in capital letters`;
    const q0 = Date.now(); while (Date.now() - last < 300 && Date.now() - q0 < 3000) await sleep(20);
    const mark = buf.length; t.write(words); t.write('\r');
    const w0 = Date.now(); let ok = false; while (Date.now() - w0 < 180000) { if (L.plain(buf.slice(mark)).includes(end)) { ok = true; break; } await sleep(50); }
    const row = { at: new Date().toISOString(), program: 'claude', sentences: size, chars: words.length, replied: ok, ms: Date.now() - w0 };
    fs.appendFileSync(LOG, JSON.stringify(row) + '\n'); console.log(JSON.stringify(row));
    if (!ok) { t.write('\x1b'); await sleep(500); }
  }
  t.kill();
})();
