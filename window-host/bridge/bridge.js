// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// The GitHub command bridge, the side that reads the world and writes to it. It polls a private git repository that
// the PC and a cloud session both push to, runs each queued command on the PC, and pushes the answer back. logic.js
// holds every decision as a pure function; this file only does git, child processes, HTTP and the clock.
//
// Start it on the PC, once, inside a checkout of the control repository:
//     node bridge.js --repo "D:/Work/PC Bridge" --host http://127.0.0.1:4444
// It then keeps the PC under prompt control through git alone, with no Remote Control service needed.

const fs = require('fs');
const path = require('path');
const { spawn, execFile } = require('child_process');
const L = require('./logic');

const arg = (name, fallback) => { const i = process.argv.indexOf(name); return i > -1 && process.argv[i + 1] ? process.argv[i + 1] : fallback; };
const REPO = path.resolve(arg('--repo', process.cwd()));
const HOST = arg('--host', L.K.HOST);
const POLL_MS = Number(arg('--poll', L.K.POLL_MS)) || L.K.POLL_MS;
const ONCE = process.argv.includes('--once');
const log = (...a) => console.log(new Date().toISOString(), ...a);

// A git command in the control repository, as a promise of its stdout. A failure rejects with stderr.
const git = args => new Promise((ok, no) =>
  execFile('git', ['-C', REPO, ...args], { maxBuffer: 64 * 1024 * 1024 }, (e, out, err) => e ? no(new Error(err || e.message)) : ok(out)));

// The names in a folder of the repository, or an empty list when the folder is absent.
const names = sub => { const d = path.join(REPO, sub); return fs.existsSync(d) ? fs.readdirSync(d) : []; };
const readJson = p => JSON.parse(fs.readFileSync(p, 'utf8'));

// Run a program on the PC and resolve its code and output. The command runs through the shell so a full command
// line works. It is given the kind's timeout, then stopped.
const runProgram = (cmd, ms) => new Promise(ok => {
  const started = new Date().toISOString(); let out = '', err = '';
  const c = spawn(cmd, { shell: true });
  const t = setTimeout(() => { try { c.kill(); } catch (e) {} }, ms);
  c.stdout.on('data', d => out += d); c.stderr.on('data', d => err += d);
  c.on('error', e => { clearTimeout(t); ok({ code: null, out, err: err + e.message, startedAt: started, endedAt: new Date().toISOString() }); });
  c.on('close', code => { clearTimeout(t); ok({ code, out, err, startedAt: started, endedAt: new Date().toISOString() }); });
});

// One HTTP call to the Window Host, from the plain-data description logic.js builds.
const hostCall = call => fetch(HOST + call.path, { method: call.method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(call.body) }).then(r => r.json());

// Send a prompt to a Window Host window and read what it writes back over the window's output socket.
const runPrompt = (id, command, ms) => new Promise(async ok => {
  const started = new Date().toISOString();
  let ws, hardStop, settle;
  try {
    const spawned = await hostCall(L.spawnCall(command));
    if (!spawned || !spawned.id) return ok({ code: null, out: '', err: 'the Window Host opened no window', startedAt: started, endedAt: new Date().toISOString() });
    let out = '', lastAt = Date.now(), done = false;
    const WebSocket = globalThis.WebSocket;
    ws = new WebSocket(HOST.replace(/^http/, 'ws') + '/ws?id=' + encodeURIComponent(spawned.id));
    const finish = (err = '') => { if (done) return; done = true; clearTimeout(hardStop); clearInterval(settle); try { ws.close(); } catch (e) {} ok({ code: err ? null : 0, out, err, startedAt: started, endedAt: new Date().toISOString() }); };
    ws.onmessage = e => { out += typeof e.data === 'string' ? e.data : ''; lastAt = Date.now(); };
    ws.onerror = e => finish(String(e && e.message || 'window socket error'));
    await hostCall(L.promptCall(spawned.id, command));
    hardStop = setTimeout(() => finish(), ms);                  // the window's own cap
    // return early once the window has gone quiet after writing something, so a quick reply does not wait the full cap
    settle = setInterval(() => { if (out && Date.now() - lastAt > L.SETTLE_MS) finish(); }, 300);
  } catch (e) { clearTimeout(hardStop); clearInterval(settle); try { ws && ws.close(); } catch (_) {} ok({ code: null, out: '', err: String(e), startedAt: started, endedAt: new Date().toISOString() }); }
});

// One answer for one queued id: read the command, check it, run it by its kind, write done/<id>.json.
async function answerOne(id) {
  let command;
  try { command = readJson(L.queuePath(REPO, id)); } catch (e) { command = null; }
  fs.mkdirSync(path.join(REPO, L.K.DONE), { recursive: true });
  const check = L.checkCommand(command);
  if (check.error) {
    fs.writeFileSync(L.donePath(REPO, id), JSON.stringify(L.resultRecord({ id, command, ran: false, error: check.error }), null, 1));
    return log('refused', id, check.error);
  }
  const ms = L.timeoutFor(command);
  const r = command.kind === 'run' ? await runProgram(command.cmd, ms) : await runPrompt(id, command, ms);
  fs.mkdirSync(path.join(REPO, L.K.DONE), { recursive: true });
  fs.writeFileSync(L.donePath(REPO, id), JSON.stringify(L.resultRecord({ id, command, ran: true, ...r }), null, 1));
  log('answered', id, command.kind, 'code', r.code);
}

// One pass: pull, find pending ids, answer each, commit and push the answers.
async function pass() {
  try { await git(['pull', '--no-edit', '--rebase=false']); } catch (e) { log('pull failed, carrying on with the local checkout', e.message); }
  const ids = L.pending(names(L.K.QUEUE), names(L.K.DONE));
  if (!ids.length) return 0;
  log('pending', ids.length, ids.join(', '));
  for (const id of ids) await answerOne(id);
  try {
    await git(['add', L.K.DONE]);
    await git(['commit', '-m', L.commitMessage(ids)]);
    for (let i = 0; i < 4; i++) { try { await git(['push']); break; } catch (e) { log('push retry', i + 1, e.message); await new Promise(r => setTimeout(r, 1000 * (i + 1))); } }
  } catch (e) { log('nothing to commit, or commit failed', e.message); }
  return ids.length;
}

async function loop() {
  log('bridge on', REPO, 'host', HOST, ONCE ? 'one pass' : `every ${POLL_MS} ms`);
  if (ONCE) { await pass(); return; }
  for (;;) { await pass(); await new Promise(r => setTimeout(r, POLL_MS)); }
}

if (require.main === module) loop().catch(e => { console.error(e); process.exit(1); });
module.exports = { pass, answerOne, runProgram };
