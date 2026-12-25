// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// The adherence engine, checked. Each case is a response text and the verdict the rule tree should give it, so the
// tree's reading of a reply is held to known examples. The good reply keeps every rule; each departing reply breaks
// exactly the one rule it is written to break.

const test = require('node:test');
const assert = require('node:assert');
const A = require('../adherence/logic');

const GOOD = [
  '***(: Agent Of Reciprocity 🪞🫱***',
  '',
  '# Intention Read',
  '',
  'I make the implicit explicit here.',
  '',
  '# Co-creation',
  '',
  'The work is built and checked, and the reply ends as agreed.',
  '',
  ':]',
].join('\n');

test('A1 a full reply keeps every rule', () => {
  const r = A.check(GOOD);
  assert.strictEqual(r.verdict, 'ADHERES');
  assert.deepStrictEqual(r.broken, []);
});

test('A2 a reply with no name tag departs on name-tag', () => {
  const r = A.check('# Co-creation\n\nStraight in with no tag.\n\n:]');
  assert.strictEqual(r.verdict, 'DEPARTS');
  assert.ok(r.broken.includes('name-tag'));
});

test('A3 an em dash departs on no-em-dash', () => {
  const r = A.check(GOOD.replace('and checked', 'and checked \u2014 yes'));
  assert.ok(r.broken.includes('no-em-dash'));
});

test('A4 ending on a question departs on no-end-question', () => {
  const r = A.check(GOOD.replace(':]', 'Shall I go on?\n\n:]'));
  assert.ok(r.broken.includes('no-end-question'));
});

test('A5 a banned word departs on no-banned-words and names the word', () => {
  const r = A.check(GOOD.replace('built and checked', 'merely built'));
  assert.ok(r.broken.includes('no-banned-words'));
  assert.strictEqual(r.results.find(x => x.id === 'no-banned-words').word, 'merely');
});

test('A6 no closing agreement departs on closing', () => {
  const r = A.check(GOOD.replace(/\n:\]$/, ''));
  assert.ok(r.broken.includes('closing'));
});

test('A7 an I cannot opener departs on no-cannot-open', () => {
  const r = A.check('***(: Agent 🪞***\n\n# Intention Read\n\nI cannot do that part.\n\n# Co-creation\n\nx\n\n:]');
  assert.ok(r.broken.includes('no-cannot-open'));
});

test('A8b a semicolon departs on no-semicolon', () => {
  const r = A.check(GOOD.replace('and checked', 'and checked; also more'));
  assert.ok(r.broken.includes('no-semicolon'));
});

test('A8c a say-the-word phrase departs on no-say-the-word', () => {
  const r = A.check(GOOD.replace('ends as agreed', 'ends when you say the word'));
  assert.ok(r.broken.includes('no-say-the-word'));
});

test('A8 the one-line report carries the id and verdict', () => {
  assert.strictEqual(A.line('turn-1111', GOOD), 'turn-1111\tADHERES');
  assert.match(A.line('turn-2222', 'no tag here'), /^turn-2222\tDEPARTS\t/);
});
