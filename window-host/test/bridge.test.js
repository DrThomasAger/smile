// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// The GitHub command bridge, checked end to end. A bare git repository stands in for GitHub. A cloud side clones it,
// writes a command into queue/ and pushes. The PC side clones it, runs the bridge for one pass, and pushes the
// answer. The cloud side pulls and reads the answer. The real Window Host answers the prompt command.

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const { startHost, until } = require('./helpers');
const L = require('../bridge/logic');

const BRIDGE = path.join(__dirname, '..', 'bridge', 'bridge.js');
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'bridge-'));
const git = (cwd, ...a) => execFileSync('git', ['-C', cwd, ...a], { encoding: 'utf8' });
const writeQueue = (repo, id, obj) => { fs.mkdirSync(path.join(repo, L.K.QUEUE), { recursive: true }); fs.writeFileSync(path.join(repo, L.K.QUEUE, id + '.json'), JSON.stringify(obj)); };

// A bare remote, and a cloud checkout that has pushed an empty first commit so both sides share history.
function world() {
  const remote = tmp();
  git(remote, 'init', '--bare', '-b', 'main');
  const cloud = tmp();
  git(cloud, 'clone', remote, '.');
  git(cloud, 'config', 'user.email', 'a@b.c'); git(cloud, 'config', 'user.name', 'cloud');
  fs.writeFileSync(path.join(cloud, 'README'), 'control'); git(cloud, 'add', '.'); git(cloud, 'commit', '-m', 'first'); git(cloud, 'push', '-u', 'origin', 'main');
  const pc = tmp();
  git(pc, 'clone', remote, '.');
  git(pc, 'config', 'user.email', 'd@e.f'); git(pc, 'config', 'user.name', 'pc');
  return { remote, cloud, pc };
}
const onePass = (repo, host) => execFileSync('node', [BRIDGE, '--repo', repo, '--once', ...(host ? ['--host', host] : [])], { encoding: 'utf8' });

test('L1 pending ids are the queued ones with no answer yet', () => {
  assert.deepStrictEqual(L.pending(['a.json', 'b.json', 'c.json'], ['a.json']), ['b', 'c']);
  assert.deepStrictEqual(L.pending(['x.json', 'note.txt'], []), ['x']);
  assert.deepStrictEqual(L.pending([], ['a.json']), []);
});

test('L2 a command is checked by its kind', () => {
  assert.ok(L.checkCommand({ kind: 'run', cmd: 'echo hi' }).ok);
  assert.ok(L.checkCommand({ kind: 'prompt', text: 'hello' }).ok);
  assert.ok(L.checkCommand({ kind: 'run' }).error);
  assert.ok(L.checkCommand({ kind: 'sing', cmd: 'x' }).error);
  assert.ok(L.checkCommand(null).error);
});

test('L3 a result record trims a very long answer and keeps the end', () => {
  const r = L.resultRecord({ id: '1', command: { kind: 'run' }, ran: true, code: 0, out: 'y'.repeat(L.K.MAX_BYTES + 50), err: '' });
  assert.strictEqual(r.out.length, L.K.MAX_BYTES);
  assert.strictEqual(r.code, 0);
});

test('E1 a run command travels cloud to PC and its answer travels back', () => {
  const { cloud, pc } = world();
  writeQueue(cloud, '1111', { kind: 'run', cmd: 'echo LOTUS 1111 on world 659' });
  git(cloud, 'add', '.'); git(cloud, 'commit', '-m', 'ask'); git(cloud, 'push');

  onePass(pc);                                   // the PC pulls, runs, and pushes the answer

  git(cloud, 'pull', '--no-edit');
  const answer = JSON.parse(fs.readFileSync(path.join(cloud, L.K.DONE, '1111.json'), 'utf8'));
  assert.strictEqual(answer.ran, true);
  assert.strictEqual(answer.code, 0);
  assert.match(answer.out, /LOTUS 1111 on world 659/);
});

test('E2 a malformed command is refused with a reason, not run', () => {
  const { cloud, pc } = world();
  writeQueue(cloud, '2222', { kind: 'run' });
  git(cloud, 'add', '.'); git(cloud, 'commit', '-m', 'bad'); git(cloud, 'push');
  onePass(pc);
  git(cloud, 'pull', '--no-edit');
  const answer = JSON.parse(fs.readFileSync(path.join(cloud, L.K.DONE, '2222.json'), 'utf8'));
  assert.strictEqual(answer.ran, false);
  assert.match(answer.error, /needs cmd/);
});

test('E3 an already answered id is not run again', () => {
  const { cloud, pc } = world();
  writeQueue(cloud, '3333', { kind: 'run', cmd: 'echo first' });
  git(cloud, 'add', '.'); git(cloud, 'commit', '-m', 'ask'); git(cloud, 'push');
  onePass(pc);
  const out2 = onePass(pc);                       // second pass sees the answer already present
  assert.doesNotMatch(out2, /answered 3333/);
});

test('E4 several queued commands are all answered in one pass', () => {
  const { cloud, pc } = world();
  for (const n of ['4444', '5555', '6666']) writeQueue(cloud, n, { kind: 'run', cmd: 'echo ' + n });
  git(cloud, 'add', '.'); git(cloud, 'commit', '-m', 'three'); git(cloud, 'push');
  onePass(pc);
  git(cloud, 'pull', '--no-edit');
  for (const n of ['4444', '5555', '6666']) {
    const a = JSON.parse(fs.readFileSync(path.join(cloud, L.K.DONE, n + '.json'), 'utf8'));
    assert.match(a.out, new RegExp(n));
  }
});

test('E5 a prompt command reaches a real Window Host window and its reply comes back', async () => {
  const host = await startHost();
  const { cloud, pc } = world();
  writeQueue(cloud, '7777', { kind: 'prompt', window: 'bash --norc', text: 'echo PETAL 7777', waitMs: 8000 });
  git(cloud, 'add', '.'); git(cloud, 'commit', '-m', 'prompt'); git(cloud, 'push');
  onePass(pc, host.base);
  git(cloud, 'pull', '--no-edit');
  const a = JSON.parse(fs.readFileSync(path.join(cloud, L.K.DONE, '7777.json'), 'utf8'));
  assert.strictEqual(a.ran, true);
  assert.match(a.out, /PETAL 7777/);
  host.stop();
});

test('E6 a silent prompt command that reaches waitMs exits cleanly without leaking timers', async () => {
  const host = await startHost();
  const { cloud, pc } = world();
  writeQueue(cloud, '8888', { kind: 'prompt', window: 'sleep 10', text: 'noop', waitMs: 500 });
  git(cloud, 'add', '.'); git(cloud, 'commit', '-m', 'timeout'); git(cloud, 'push');
  execFileSync('node', [BRIDGE, '--repo', pc, '--once', '--host', host.base], { encoding: 'utf8', timeout: 5000 });
  git(cloud, 'pull', '--no-edit');
  const a = JSON.parse(fs.readFileSync(path.join(cloud, L.K.DONE, '8888.json'), 'utf8'));
  assert.strictEqual(a.ran, true);
  assert.strictEqual(a.code, 0);
  host.stop();
});

