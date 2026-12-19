// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// Every decision of the GitHub command bridge, as pure functions of plain data. Nothing here reads a file, a clock,
// a socket or runs a program. bridge.js reads the world and writes to it, and asks these functions what to do.
// The bridge turns a private git repository into a control channel: a cloud session writes a command file into
// queue/, the PC pulls it, runs it, and writes the answer into done/ and pushes it back. It needs the git remote
// both sides already share, not the Remote Control service, so it keeps working while that service is down.

const path = require('path');

// Every number and word the bridge decides by, named once.
const K = {
  QUEUE: 'queue', DONE: 'done',                 // the two folders in the control repository
  POLL_MS: 5000,                                // how often the loop pulls, when it is not given another value
  RUN_MS: 600000,                               // a run command is given at most ten minutes
  PROMPT_MS: 180000,                            // a prompt to a Window Host window is waited on at most three minutes
  HOST: 'http://127.0.0.1:4444',                // where the Window Host answers on the PC
  KINDS: ['run', 'prompt'],                     // run: a program on the PC. prompt: words to a Window Host window.
  MAX_BYTES: 262144,                            // a captured answer is trimmed to this many characters
};

// A queue file is pending when its id has no answer in done yet. ids are the file names without .json.
const idOf = name => String(name ?? '').replace(/\.json$/i, '');
const isJson = name => /\.json$/i.test(String(name ?? ''));
const pending = (queueNames = [], doneNames = []) => {
  const done = new Set((doneNames || []).filter(isJson).map(idOf));
  return (queueNames || []).filter(isJson).map(idOf).filter(id => id && !done.has(id)).sort();
};

// A command file is well formed when its kind is known and it carries what that kind needs.
const checkCommand = c => {
  if (!c || typeof c !== 'object') return { error: 'a command is a json object' };
  if (!K.KINDS.includes(c.kind)) return { error: `kind is one of ${K.KINDS.join(', ')}` };
  if (c.kind === 'run' && !(typeof c.cmd === 'string' && c.cmd.trim())) return { error: 'a run command needs cmd, a string' };
  if (c.kind === 'prompt' && !(typeof c.text === 'string' && c.text.trim())) return { error: 'a prompt needs text, a string' };
  return { ok: true };
};

// The answer record written to done/<id>.json. ran is false when the command was refused before it started.
const resultRecord = ({ id, command, ran, code, out, err, startedAt, endedAt, error }) => {
  const trim = s => { const t = String(s ?? ''); return t.length > K.MAX_BYTES ? t.slice(-K.MAX_BYTES) : t; };
  return {
    id, kind: command && command.kind, ran: !!ran,
    ...(Number.isInteger(code) ? { code } : {}),
    out: trim(out), err: trim(err),
    ...(error ? { error: String(error) } : {}),
    startedAt: startedAt || null, endedAt: endedAt || null,
  };
};

// The HTTP calls the bridge makes to the Window Host for a prompt command, as plain data.
const spawnCall = command => ({
  method: 'POST', path: '/api/spawn',
  body: { cmd: command.window || command.cmd || 'bash --norc', answer: command.answerFirstScreens !== false },
});
const promptCall = (id, command) => ({
  method: 'POST', path: '/api/swarm',
  body: { ids: [id], text: command.text, ...(command.values ? { values: command.values } : {}) },
});

// Where a queue or done file sits, from the repository root.
const queuePath = (root, id) => path.join(root, K.QUEUE, `${id}.json`);
const donePath = (root, id) => path.join(root, K.DONE, `${id}.json`);

// The commit message for a batch of answers, naming how many and their ids.
const commitMessage = ids => `bridge: ${ids.length} answer${ids.length === 1 ? '' : 's'} (${ids.join(', ')})`;

// The timeout a kind is given. A command may name its own waitMs, up to the kind's cap.
const timeoutFor = command => {
  const cap = command && command.kind === 'prompt' ? K.PROMPT_MS : K.RUN_MS;
  const asked = command && Number.isFinite(command.waitMs) ? command.waitMs : cap;
  return Math.max(1, Math.min(asked, cap));
};
// A prompt stops waiting once its window has written nothing new for this long, so a quick reply returns at once.
const SETTLE_MS = 1500;

module.exports = { K, SETTLE_MS, idOf, isJson, pending, checkCommand, resultRecord, spawnCall, promptCall, queuePath, donePath, commitMessage, timeoutFor };
