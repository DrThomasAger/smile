// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// Module K, first.smile before each instruction for AIs only. bash stands in for an AI here through SMILE_FIRST_FOR.
const test = require('node:test'), assert = require('node:assert');
process.env.SMILE_FIRST_FOR = 'cat';
const { startHost, until } = require('./helpers');
let h; test.before(async () => h = await startHost()); test.after(() => h.stop());
const sent = async (cmd) => { const id = (await h.json('/api/spawn', { cmd })).id; const { job } = await h.json('/api/swarm', { ids: [id], text: 'lotus', waitMs: 60000 });
  return (await until(async () => (await h.ledger()).find(e => e.job === job && e.kind === 'prompt'))).text; };
test('K1 a program on the AI list is typed first.smile before the instruction', async () => assert.ok((await sent('cat')).startsWith('(-: First, for every AI and every CLI (-:')));
test('K2 a shell is typed the instruction alone', async () => assert.ok((await sent('bash --norc')).startsWith('lotus')));
