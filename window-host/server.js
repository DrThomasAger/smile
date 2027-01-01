// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// Smile Window Host: any command line program (Claude Code, a shell, a REPL) runs as a draggable window inside
// the Smile client, one pseudo terminal each. This file reads the world and writes to it. Every decision is a pure
// function in logic.js, tested alone in test/logic.test.js.
const http = require('http'), fs = require('fs'), path = require('path');
const { spawn: run } = require('child_process');
const { WebSocketServer } = require('ws');
const pty = require('node-pty');
const L = require('./logic'), K = L.K;

const PORT = +process.env.PORT || K.PORT;
const HOST = process.env.SMILE_HOST || K.HOST;
const DATA = process.env.SMILE_DATA || path.join(__dirname, 'data');
const JUDGE = process.env.SMILE_JUDGE || 'claude -p --model claude-haiku-5-5';   // reads the judge prompt on stdin
fs.mkdirSync(path.join(DATA, 'shots'), { recursive: true });
const ledger = path.join(DATA, 'swarm-ledger.jsonl'), saved = path.join(DATA, 'windows.json');
const log = o => fs.appendFileSync(ledger, JSON.stringify({ t: Date.now(), ...o }) + '\n');

const windows = new Map();   // id -> { id, cmd, cwd, keep, role, restarts, term, last, buf, sockets, alive }
let nextId = 1;
const all = () => [...windows.values()];
const save = () => fs.writeFileSync(saved, JSON.stringify(L.toKeep(all())));

// Opens a program in its own pseudo terminal. keep is a worker loop, started again each time it ends, with no
// agent in it. role 'prompter' is the one window the person prompts, which then prompts the rest.
function spawn(cmd, cwd, opts = {}) {
  const id = opts.id || String(nextId++); nextId = Math.max(nextId, +id + 1);
  const win = process.platform === 'win32';
  const term = pty.spawn(win ? 'powershell.exe' : 'bash', win ? ['-NoLogo', '-Command', cmd] : ['-lc', cmd],
    { name: 'xterm-256color', cols: K.COLS, rows: K.ROWS, cwd: cwd && fs.existsSync(cwd) ? cwd : process.cwd(), env: process.env });
  const old = windows.get(id);
  const w = { pieces: [], id, cmd, cwd, answer: !!opts.answer, answered: null, keep: !!opts.keep, role: opts.role || K.WORKER, restarts: old ? old.restarts + 1 : 0, term, last: 0,
    buf: old ? old.buf : '', sockets: old ? old.sockets : new Set(), alive: true, looking: null };
  const tell = d => w.sockets.forEach(s => { try { s.send(d); } catch (e) {} });
  // With answer on, a first screen the program shows is answered with its keys once it has stopped drawing.
  const look = () => { w.looking = null; if (!w.alive || windows.get(id) !== w) return; const r = L.screenAnswer(w.buf, K.SCREENS, w.answered);
    if (!r) { if (!L.screenAnswer(w.buf, K.SCREENS, null)) w.answered = null; return; }
    w.answered = r.name; log({ kind: 'screen-answered', id, screen: r.name });
    r.keys.forEach((k, i) => setTimeout(() => { if (w.alive && windows.get(id) === w) term.write(k); }, i * K.KEY_GAP_MS)); };
  term.onData(d => { w.last = Date.now(); w.buf = L.keepTail(w.buf, d); tell(d);
    w.pieces.push({ t: w.last, d }); while (w.pieces.length && w.pieces[0].t < w.last - K.BUSY_RECENT_MS) w.pieces.shift();
    if (w.answer) { clearTimeout(w.looking); w.looking = setTimeout(look, K.QUIET_MS); } });
  term.onExit(() => { w.alive = false; clearTimeout(w.looking); w.looking = null; w.buf = L.keepTail(w.buf, K.ENDED); tell(K.ENDED);
    if (L.restarts(w, windows.get(id))) setTimeout(() => { if (L.restarts(w, windows.get(id))) { log({ kind: 'restart', id }); spawn(cmd, cwd, { id, keep: true, role: w.role, answer: w.answer }); } }, K.RESTART_MS); });
  windows.set(id, w);
  log({ kind: 'spawn', id, cmd, keep: w.keep, role: w.role });
  save();
  return w;
}

// the tree's predicted waits before Enter, read at each send so a new training is used at once
const readModel = () => { try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'waits', 'model.json'), 'utf8')); } catch (e) { return null; } };
const readFirst = () => { try { return fs.readFileSync(process.env.SMILE_FIRST || path.join(__dirname, 'first.smile'), 'utf8'); } catch (e) { return ''; } };

// The sworn values judge. A model reads what a window wrote against the sworn values with values-judge.smile.
const judge = given => new Promise(res => {
  const c = run(JUDGE, { shell: true, stdio: ['pipe', 'pipe', 'pipe'] }); let out = '';
  const t = setTimeout(() => { c.kill(); res({ error: `the judge gave no answer within ${K.JUDGE_MS / 1000} s` }); }, K.JUDGE_MS);
  c.stdout.on('data', d => out += d); c.on('error', e => { clearTimeout(t); res({ error: e.message }); });
  c.on('close', () => { clearTimeout(t); res(L.parseJudge(out)); });
  c.stdin.on('error', () => {}); c.stdin.end(L.judgePrompt(fs.readFileSync(path.join(__dirname, 'values-judge.smile'), 'utf8'), given));
});

// Prompt to Sangha. Each window is typed the instruction, given waitMs to follow, sent it again when it has not,
// and, when sworn values are given, read by the judge once it has followed.
function swarm({ ids, text, retries = K.RETRIES, waitMs = K.WAIT_MS, values, instruction } = {}) {
  const to = L.targets(all(), ids);
  const job = Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ack = L.ackFor(job);
  const typed = L.withAck(text, ack), first = readFirst();
  const FIRST_FOR = process.env.SMILE_FIRST_FOR ? process.env.SMILE_FIRST_FOR.split(',') : K.AI_PROGRAMS;
  for (const w of to) {
    let tries = 0;
    const active = () => w.alive && windows.get(w.id) === w;
    const send = note => {
      if (!active()) return;
      const mark = w.buf.length; tries++;
      // The words and the Enter are written apart. Written together, Claude Code took them as one paste and kept the
      // Enter as a line inside its box, so nothing was submitted. Found with a real Claude Code window.
      // first.smile goes before the instruction for every AI the host runs, so each reads it first
      const words = L.oneLine((L.readsFirst(w.cmd, FIRST_FOR) ? L.withFirst(typed, first) : typed) + (note || ''));
      const gap = L.enterDelay(readModel(), w.cmd, words.length);
      if (gap < 0) w.term.write(words + '\r'); else { w.term.write(words); setTimeout(() => { if (active()) w.term.write('\r'); }, gap); }
      log({ kind: 'prompt', job, id: w.id, tries, text: words, enterGap: gap });
      const sentAt = Date.now();
      const judge1 = async () => {
        if (windows.get(w.id) !== w) return;
        // a window still working on its reply is waited on, never sent the instruction again mid-reply
        if (L.waitOn({ busy: L.busyNow(L.recentText(w.pieces, Date.now() - K.BUSY_RECENT_MS)), waitedMs: Date.now() - sentAt - waitMs }) && !L.followed(w.buf.slice(mark), typed, ack)) { log({ kind: 'still-working', job, id: w.id, tries }); return setTimeout(judge1, Math.min(waitMs, 5000)); }
        const since = w.buf.slice(mark), f = L.followed(since, typed, ack);
        log({ kind: f ? 'followed' : 'not-followed', job, id: w.id, tries });
        const next = L.afterWait({ followed: f, tries, retries, hasValues: !!values });
        if (next === 'resend') return send();
        if (next !== 'judge') return;
        const verdict = await judge({ values, instruction: instruction || typed, reply: L.plain(since) });
        if (windows.get(w.id) !== w) return;
        log({ kind: L.ledgerKind(verdict), job, id: w.id, tries, said: verdict.said || verdict.error });
        if (L.afterJudge({ verdict, tries, retries }) === 'resend-with-note') send(L.judgeNote(verdict.said));
      };
      setTimeout(judge1, waitMs);
    };
    // typed only once the program has drawn and gone quiet, so the words are shown back once
    const r0 = Date.now(); const ready = () => { if (!active()) return; (w.buf && Date.now() - w.last > K.QUIET_MS) || Date.now() - r0 > K.READY_MAX_MS ? send() : setTimeout(ready, K.READY_POLL_MS); };
    ready();
  }
  return { job, ack, sent: to.map(w => w.id) };
}

const body = req => new Promise((ok, no) => { const chunks = []; let n = 0, failed = false;
  req.on('data', c => { if (failed) return; n += c.length; if (n > K.BODY_BYTES) { failed = true; no(new Error('the request is too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => { if (failed) return; try { const b = Buffer.concat(chunks).toString('utf8'); ok(b ? JSON.parse(b) : {}); } catch (e) { no(new Error('the request is not JSON')); } }); req.on('error', e => { if (!failed) { failed = true; no(e); } }); });

const routes = {
  'GET /api/windows': () => all().map(w => ({ id: w.id, cmd: w.cmd, alive: w.alive, keep: w.keep, role: w.role, answer: w.answer, restarts: w.restarts })),
  'GET /api/health': () => L.healthAll(all(), Date.now()),
  'POST /api/spawn': b => { const r = L.spawnRequest(b); if (r.error) return { status: 400, error: r.error }; return { id: spawn(r.cmd, r.cwd, r).id }; },
  'POST /api/kill': b => { const w = windows.get(String(b.id)); if (w) { w.alive = false; clearTimeout(w.looking); w.looking = null; windows.delete(w.id); try { w.term.kill(); } catch (e) {} save(); } return { ok: true }; },
  'POST /api/swarm': b => typeof b.text === 'string' && b.text.trim() ? swarm(b) : { status: 400, error: 'an instruction needs words' },
  'POST /api/prompter': b => {
    if (!(typeof b.text === 'string' && b.text.trim())) return { status: 400, error: 'an instruction needs words' };
    const p = L.prompterOf(all()); if (!p) return { status: 409, error: 'no prompter window is open' };
    return swarm({ ...b, ids: [p.id], text: L.prompterText({ text: b.text, port: PORT, workers: L.workersFor(all(), p, b.ids) }) });
  },
  'POST /api/shot': b => { const bytes = L.shotBytes(b.png); if (!bytes) return { status: 400, error: 'a screenshot is a png data address' };
    const f = path.join(DATA, 'shots', `${Date.now()}-${Math.random().toString(36).slice(2, 6)}.png`); fs.writeFileSync(f, Buffer.from(bytes, 'base64')); return { file: f }; },
};

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, 'http://x');
  const json = (o, status = 200) => { res.statusCode = status; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
  try {
    if (u.pathname === '/api/ledger') return res.end(fs.existsSync(ledger) ? L.lastLines(fs.readFileSync(ledger, 'utf8')) : '');
    const route = routes[`${req.method} ${u.pathname}`];
    if (route) { const r = await route(req.method === 'POST' ? await body(req) : {}); return r && r.error ? json({ error: r.error }, r.status || 400) : json(r); }
    if (u.pathname.startsWith('/api/')) return json({ error: 'no such call' }, 404);
    const s = L.servedFile(__dirname, u.pathname);
    if (!s || !fs.existsSync(s.file) || !fs.statSync(s.file).isFile()) { res.statusCode = 404; return res.end(); }
    res.setHeader('content-type', s.type);
    fs.createReadStream(s.file).on('error', () => { if (!res.headersSent) res.statusCode = 500; res.end(); }).pipe(res);
  } catch (e) { json({ error: String(e.message || e) }, 400); }
});

new WebSocketServer({ server }).on('connection', (s, req) => {
  const w = windows.get(new URL(req.url, 'http://x').searchParams.get('id'));
  if (!w) return s.close();
  w.sockets.add(s); s.send(w.buf);
  s.on('message', m => { const d = L.fromPage(m); const now = windows.get(w.id) || w;   // a kept loop that started again has a new terminal
    try { if (d.cols) now.term.resize(d.cols, d.rows); else if (d.keys != null && now.alive) now.term.write(d.keys); } catch (e) {} });
  s.on('close', () => w.sockets.delete(s));
});

// windows that were running before the host went down are opened again
if (fs.existsSync(saved)) { let was = []; try { was = JSON.parse(fs.readFileSync(saved, 'utf8')); } catch (e) {} for (const w of was) if (L.spawnRequest(w).cmd) spawn(w.cmd, w.cwd, w); }
server.listen(PORT, HOST, () => console.log(`Smile Window Host on http://localhost:${PORT}`));
module.exports = { spawn, swarm, windows, server };
