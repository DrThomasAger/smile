// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// Logs real waits. For each program, one window is opened and kept, and the words then Enter are sent with each gap
// several times. Each try is one line of waits/log.jsonl: the program, the gap, the length of the words, how long the
// program had been quiet, and whether the words were submitted. node waits/collect.js [repeats]
const os = require('os'), fs = require('fs'), path = require('path');
const pty = require('node-pty'), L = require('../logic');
// a gap of -1 is the words and the Enter in one write
const LENGTHS = (process.env.LENGTHS || '73,110,200,400,1200').split(',').map(Number);
const LOG = path.join(__dirname, 'log.jsonl'), GAPS = [-1, 0, 5, 10, 25, 50, 100, 200], REPEATS = +process.argv[2] || 4;
const PROGRAMS = [
  { name: 'claude', cmd: 'claude --model claude-haiku-5-5', ready: s => /forshortcuts/.test(s), // the words are lower case and the reply asked for is upper case, so the words drawn back on the screen never count
    words: (n, len) => (`reply with only the number ${n} written as jasmine${n} in capital letters. ` + 'lotus '.repeat(400)).slice(0, len), done: (out, n) => out.includes(`JASMINE${n}`), wait: 40000 },
  { name: 'bash', cmd: 'bash --norc', ready: s => /\$|#/.test(s), words: (n, len) => (`echo lotus-$((${n}*1)) # ` + 'jasmine '.repeat(400)).slice(0, len), done: (out, n) => out.includes(`lotus-${n}\r`), wait: 4000 },
  { name: 'node', cmd: 'node', ready: s => />/.test(s), words: (n, len) => (`'jasmine-' + (${n}*1) // ` + 'lotus '.repeat(400)).slice(0, len), done: (out, n) => out.includes(`'jasmine-${n}'`), wait: 4000 },
];
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  let n = 1000;
  for (const p of PROGRAMS) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'waits-'));
    console.error('opening', p.name);
    const t = pty.spawn('bash', ['-lc', p.cmd], { cols: 100, rows: 30, cwd: dir, env: process.env });
    let buf = '', last = Date.now(), answered = null; t.onData(d => { buf += d; last = Date.now(); });
    // a screen is answered only once it has stopped drawing, as the host does, since Down sent mid-draw was lost
    const t0 = Date.now(); while (Date.now() - t0 < 60000) { const r = Date.now() - last > L.K.QUIET_MS && L.screenAnswer(buf, L.K.SCREENS, answered); if (r) { answered = r.name; for (const k of r.keys) { t.write(k); await sleep(300); } }
      if (p.ready(L.plain(buf).replace(/\s+/g, '')) && Date.now() - last > 500) break; await sleep(100); }
    console.error('ready', p.name, Date.now() - t0, 'ms', L.plain(buf).replace(/\s+/g, ' ').slice(-120));
    for (let rep = 0; rep < REPEATS; rep++) for (const len of LENGTHS) for (const gap of GAPS) {
      // a program that keeps redrawing, as Claude Code does, never goes quiet, so the wait for quiet ends at 3 s
      const q0 = Date.now(); while (Date.now() - last < 300 && Date.now() - q0 < 3000) await sleep(20);
      const quiet = Date.now() - last, words = p.words(++n, len), mark = buf.length;
      if (gap < 0) t.write(words + '\r'); else { t.write(words); await sleep(gap); t.write('\r'); }
      const w0 = Date.now(); let ok = false; while (Date.now() - w0 < p.wait) { if (p.done(L.plain(buf.slice(mark)), n)) { ok = true; break; } await sleep(50); }
      if (!ok) { t.write('\x15'); await sleep(200); t.write('\x03'); await sleep(400); }   // clear what was left in the box
      const row = { at: new Date().toISOString(), program: p.name, gap, chars: words.length, quietMs: quiet, submitted: ok, ms: Date.now() - w0 };
      fs.appendFileSync(LOG, JSON.stringify(row) + '\n'); console.log(JSON.stringify(row));
    }
    t.kill();
  }
})();
