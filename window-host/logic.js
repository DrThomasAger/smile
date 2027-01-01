// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// Every decision of the Smile Window Host, as pure functions of plain data. Nothing here reads a file, a clock,
// a socket or a terminal. server.js reads the world and writes to it, and asks these functions what to do.
const path = require('path');

// Every number and word the host decides by, named once.
const K = {
  PORT: 4444, HOST: '127.0.0.1',          // the host answers this PC only unless SMILE_HOST says otherwise
  BUFFER: 200000,                          // characters of each window's output kept
  COLS: 100, ROWS: 30, MAX_COLS: 500, MAX_ROWS: 200,
  RETRIES: 2, WAIT_MS: 20000,              // a window has WAIT_MS to follow, and is sent the instruction 1 + RETRIES times
  QUIET_MS: 300, READY_POLL_MS: 50, READY_MAX_MS: 3000,   // a program that keeps redrawing, as Claude Code does, is typed to after READY_MAX_MS
         // a program is typed to once it has drawn and written nothing for QUIET_MS
  ENTER_AFTER_MS: 200,                     // Enter is written this long after the words, see server.js
  RESTART_MS: 500,                         // a kept worker loop starts again this long after it ends
  LEDGER_LINES: 200, JUDGE_MS: 120000, JUDGE_REPLY: 6000, JUDGE_SAID: 400,
  BODY_BYTES: 32 * 1024 * 1024,
  ACK: 'SMILE-ACK-', PLACE: '{ACK}', PROMPTER: 'prompter', WORKER: 'worker', ENDED: '\r\n[process ended]\r\n',
  RESIZE: '\x00resize:',
  MIME: { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.smile': 'text/plain' },
  // First screens a program shows before it takes a prompt, and the keys that answer each. Data, so a new program's
  // screen is one new row. when is tested on the screen's text with every space taken out. Each row answers once
  // per time its screen appears. Seen with Claude Code 2.1.330.
  SCREENS: [
    { name: 'Claude Code asks whether the folder is trusted', when: /Yes,Itrustthisfolder/, keys: ['\x1b[B', '\r'] },
    { name: 'Claude Code offers a text style', when: /Choosethetextstyle/, keys: ['\r'] },
    { name: 'a screen that waits for Enter to confirm', when: /Entertoconfirm/, keys: ['\r'] },
  ],
  // the programs that are AIs, which read first.smile before each instruction. A shell or a REPL is given none,
  // since the lines are words for an AI and a shell would run them as a command. SMILE_FIRST_FOR changes the list.
  AI_PROGRAMS: ['claude', 'gemini', 'codex', 'qwen', 'aider', 'opencode', 'cursor-agent', 'pi', 'goose', 'amp'],
  // What a program shows while it is still working on a reply, read on the end of its output with every space taken
  // out. While one shows, the host waits on instead of sending the instruction again. Seen with Claude Code 2.1.330,
  // whose line reads "esc to interrupt" and "(4s · ↓29 tokens)" while it works.
  BUSY: [
    { name: 'Claude Code is working', when: /esctointerrupt|\(\d+s·[↑↓]?\d*\.?\d*k?tokens/ },
  ],
  BUSY_TAIL: 1500, BUSY_MAX_MS: 600000, BUSY_RECENT_MS: 2000,   // only output written in the last BUSY_RECENT_MS counts, so a busy line left on the screen from before does not   // a reply is waited on for at most 10 minutes past waitMs
  SCREEN_TAIL: 4000, KEY_GAP_MS: 300,
  STALE_MS: 60000,                         // a live window that has written nothing for this long is said to be quiet
  // the only folders and files of the host a browser is given
  SERVED: ['index.html', 'styles/', 'assets/', 'node_modules/@xterm/', 'node_modules/html2canvas/dist/'],
};

// Terminal output with its colour and cursor codes taken out.
const plain = s => String(s ?? '').replace(/\x1b\[[0-9;?]*[ -\/]*[@-~]|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '');
const oneLine = s => String(s ?? '').replace(/[\r\n]+/g, ' ');

// The acknowledgement of one job, and the instruction carrying it.
const ackFor = job => K.ACK + job;
const withAck = (text, ack) => { const t = String(text ?? ''); return t.includes(K.PLACE) ? t.split(K.PLACE).join(ack) : `${t} (: Begin your reply with ${ack} :)`; };
// The wait before Enter for a program, from the tree's predicted delays in waits/model.json, by the program's
// first word. A program the log has not seen, or no model, waits K.ENTER_AFTER_MS. -1 is the words and Enter together.
const programOf = cmd => String(cmd ?? '').trim().split(/\s+/)[0].replace(/^.*[\\/]/, '').replace(/\.(exe|cmd|bat)$/i, '').toLowerCase();
const readsFirst = (cmd, list = K.AI_PROGRAMS) => (list || []).includes(programOf(cmd));
// With a length, the delay learned for the nearest logged length at or above it, and the longest when it is longer than all.
const enterDelay = (model, cmd, chars) => { const p = programOf(cmd), by = model && model.byLength && model.byLength[p];
  if (by && Number.isFinite(chars)) { const ls = Object.keys(by).map(Number).sort((a, b) => a - b); if (ls.length) { const at = ls.find(c => c >= chars) ?? ls[ls.length - 1], d = by[at]; if (Number.isFinite(d)) return d; } }
  const d = model && model.delays ? model.delays[p] : undefined; return Number.isFinite(d) ? d : K.ENTER_AFTER_MS; };

// The lines every CLI reads first, before the instruction, as one line, without the Smile tag line.
const withFirst = (text, first) => { const f = oneLine(String(first ?? '').replace(/^\(: SMILE \(PROMPT SYSTEM\) SYNTAX :\)\s*/i, '')).replace(/\s+/g, ' ').trim(); return f ? `${f} ${text}` : String(text ?? ''); };
const count = (s, ack) => ack ? String(s ?? '').split(ack).length - 1 : 0;
// A window followed when its output since the send names the acknowledgement more often than the typed words do,
// since a terminal shows back what is typed into it.
const followed = (outputSince, typed, ack) => count(plain(outputSince), ack) > count(typed, ack);

// What happens after a window's wait is over. state: { followed, tries, retries, hasValues }
const afterWait = ({ followed: f, tries, retries, hasValues }) => !f ? (tries <= retries ? 'resend' : 'done') : hasValues ? 'judge' : 'done';
// What happens after the judge answers. verdict: { adheres } or { error }
const afterJudge = ({ verdict, tries, retries }) => verdict && verdict.adheres === false && tries <= retries ? 'resend-with-note' : 'done';
const ledgerKind = verdict => !verdict || verdict.error ? 'judge-error' : verdict.adheres ? 'adheres' : 'departs';
const judgeNote = said => ` (: The sworn values judge wrote (: ${oneLine(said)} :) Do the instruction again keeping every sworn value. :)`;

// The judge's prompt from its template, and its answer read.
// Each place is filled in one pass, so words given for one place that name another place are left as they are.
const judgePrompt = (template, { values, instruction, reply }) => { const given = { VALUES: String(values ?? ''), INSTRUCTION: String(instruction ?? ''), REPLY: String(reply ?? '').slice(-K.JUDGE_REPLY) }; const seen = {};
  return String(template).replace(/\{(VALUES|INSTRUCTION|REPLY)\}/g, (m, k) => seen[k] ? m : (seen[k] = true, given[k])); };
const parseJudge = out => { const s = String(out ?? ''), m = /\b(ADHERES|DEPARTS)\b/.exec(s);
  return m ? { adheres: m[1] === 'ADHERES', said: s.trim().slice(0, K.JUDGE_SAID) } : { error: 'the judge answered neither word, ' + s.trim().slice(0, 200) }; };

// Which windows a send goes to. windows: [{ id, alive, role, cmd }], ids: the ticked ones, empty for all.
const targets = (windows, ids) => { const all = (windows || []).filter(w => w && w.alive); if (!(ids && ids.length)) return all;
  const byId = new Map(all.map(w => [w.id, w])); return ids.map(i => byId.get(String(i))).filter(Boolean); };
const prompterOf = windows => (windows || []).find(w => w && w.alive && w.role === K.PROMPTER) || null;
const workersFor = (windows, prompter, ids) => { const want = ids && ids.length ? new Set(ids.map(String)) : null; return (windows || []).filter(w => w && w.alive && w !== prompter && w.id !== (prompter && prompter.id) && (!want || want.has(w.id))); };
const prompterText = ({ text, port, workers }) => `${text} (: You are the Prompter. Prompt these windows yourself, autonomously, with POST (no proxy) to http://localhost:${port}/api/swarm and JSON ids and text, read their replies from GET /api/ledger, and resend until each follows. Windows (: ${(workers || []).map(w => `${w.id} ${w.cmd}`).join(', ') || 'none yet'} :) :)`;

// Windows written down so they open again after the host goes down: kept loops and the Prompter.
const toKeep = windows => (windows || []).filter(w => w.keep || w.role === K.PROMPTER).map(({ id, cmd, cwd, keep, role, answer }) => ({ id, cmd, cwd, keep: !!keep, role, answer: !!answer }));
const restarts = (w, current) => !!(w && w.keep && current === w);

// A request to open a window, checked. Answers { cmd, cwd, keep, role } or { error }.
const spawnRequest = b => { const cmd = typeof (b && b.cmd) === 'string' ? b.cmd.trim() : '';
  if (!cmd) return { error: 'a window needs a command to run' };
  return { cmd, cwd: typeof b.cwd === 'string' && b.cwd ? b.cwd : undefined, answer: !!b.answer, keep: !!b.keep, role: b.role === K.PROMPTER ? K.PROMPTER : K.WORKER }; };
const shotBytes = png => { const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(png ?? '')); return m ? m[1] : null; };
// A message from a window's page: a resize, or keys for the program.
const fromPage = msg => { const d = String(msg ?? '');
  if (!d.startsWith(K.RESIZE)) return { keys: d };
  const [c, r] = d.slice(K.RESIZE.length).split('x').map(Number);
  return Number.isInteger(c) && Number.isInteger(r) && c > 0 && r > 0 && c <= K.MAX_COLS && r <= K.MAX_ROWS ? { cols: c, rows: r } : { ignore: true }; };
const lastLines = (text, n = K.LEDGER_LINES) => String(text ?? '').split('\n').slice(-n).join('\n');
const keepTail = (buf, more) => (String(buf ?? '') + more).slice(-K.BUFFER);

// The output written since a time, from timed pieces { t, d }, as one string.
const recentText = (pieces, since) => (pieces || []).filter(p => p.t >= since).map(p => p.d).join('');
// The busy pattern showing in a window's recent output, or null.
const busyNow = (tail, rules = K.BUSY) => { const s = plain(String(tail ?? '').slice(-K.BUSY_TAIL)).replace(/\s+/g, ''); return (rules || []).find(r => r.when.test(s)) || null; };
// After waitMs, whether to wait on: the window is busy and has not waited past the cap.
const waitOn = ({ busy, waitedMs }) => !!busy && waitedMs < K.BUSY_MAX_MS;

// The first row of screen answers whose screen is showing, or null. tail is the end of a window's output. A row is skipped
// when it was the last one answered and nothing new has been written since, so one screen is answered once.
const screenAnswer = (tail, rules = K.SCREENS, lastAnswered = null) => { const s = plain(String(tail ?? '').slice(-K.SCREEN_TAIL)).replace(/\s+/g, '');
  const r = (rules || []).find(x => x.when.test(s)); return r && r.name !== lastAnswered ? r : null; };

// The state of one window for any program or page that reads the Sangha state, as plain data. w: { id, alive, keep, role, restarts, last }, last
// is when it last wrote, 0 for never. state is one of ended, starting, quiet, running.
const healthOf = (w, now) => { const quietMs = w.last ? Math.max(0, now - w.last) : null;
  const state = !w.alive ? 'ended' : w.last === 0 || w.last == null ? 'starting' : quietMs >= K.STALE_MS ? 'quiet' : 'running';
  return { id: w.id, role: w.role || K.WORKER, keep: !!w.keep, restarts: w.restarts || 0, state, quietMs,
    says: state === 'ended' ? (w.keep ? 'ended, starting again' : 'ended') : state === 'starting' ? 'starting' : state === 'quiet' ? `quiet for ${Math.round(quietMs / 1000)} s` : 'running' }; };
const healthAll = (windows, now) => { const each = (windows || []).map(w => healthOf(w, now)); const n = s => each.filter(h => h.state === s).length;
  return { windows: each, running: n('running'), quiet: n('quiet'), ended: n('ended'), starting: n('starting'), prompter: each.some(h => h.role === K.PROMPTER && h.state !== 'ended') }; };

// The file of the host a web path names, or null. Only what K.SERVED lists is given, and nothing above the root.
const servedFile = (root, pathname) => {
  let p; try { p = decodeURIComponent(String(pathname ?? '')); } catch (e) { return null; }
  if (p === '/' || p === '') p = '/index.html';
  if (p.startsWith('/vendor/')) p = '/node_modules/' + p.slice(8);
  if (p.includes('\0')) return null;
  const rel = path.posix.normalize(p.replace(/\\/g, '/')).replace(/^\/+/, '');
  if (rel.startsWith('..') || !K.SERVED.some(s => s.endsWith('/') ? rel.startsWith(s) : rel === s)) return null;
  return { file: path.join(root, ...rel.split('/')), type: K.MIME[path.extname(rel).toLowerCase()] || 'application/octet-stream' };
};

module.exports = { recentText, busyNow, waitOn, readsFirst, programOf, enterDelay, withFirst, healthOf, healthAll, screenAnswer, K, plain, oneLine, ackFor, withAck, count, followed, afterWait, afterJudge, ledgerKind, judgeNote, judgePrompt, parseJudge,
  targets, prompterOf, workersFor, prompterText, toKeep, restarts, spawnRequest, shotBytes, fromPage, lastLines, keepTail, servedFile };
