// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// Module J, the decision tree that predicts the wait before Enter.
const test = require('node:test'), assert = require('node:assert'), T = require('../waits/tree'), eq = assert.deepStrictEqual;
const row = (program, gap, label) => ({ features: { program, gap }, label });
// a made-up log where claude needs a gap above 20 ms and bash needs none
const LOG = []; for (const g of [0, 5, 10, 25, 50, 100]) for (let i = 0; i < 3; i++) { LOG.push(row('claude', g, g > 20)); LOG.push(row('bash', g, true)); }

test('J1 gini of an empty set and of a pure set is 0, of an even set is one half', () => { eq(T.gini([]), 0); eq(T.gini([row('a', 1, true)]), 0); eq(T.gini([row('a', 1, true), row('a', 1, false)]), 0.5); });
test('J2 a tree learns the made-up log exactly', () => { const t = T.train(LOG); for (const r of LOG) eq(T.predict(t, r.features), r.label); });
test('J3 the held-out rows are about a third, of both labels, and none is also trained on', () => {
  const { train, validation } = T.holdOut(LOG); eq(train.length + validation.length, LOG.length); assert.ok(validation.some(r => r.label) && validation.some(r => !r.label));
  for (const v of validation) assert.ok(!train.includes(v)); });
test('J4 F1 on the held-out rows is 1 for the made-up log', () => { const { train, validation } = T.holdOut(LOG); eq(T.f1(T.train(train), validation).f1, 1); });
test('J5 the predicted delay is the smallest gap the tree passes, and null when none passes', () => {
  const t = T.train(LOG); eq(T.predictDelay(t, { program: 'claude' }, [0, 5, 10, 25, 50]), 25); eq(T.predictDelay(t, { program: 'bash' }, [0, 5]), 0);
  eq(T.predictDelay(T.train([row('x', 0, false), row('x', 9, false)]), { program: 'x' }, [0, 9]), null); });
test('J6 the rules are readable text naming the feature and its threshold', () => { const s = T.rules(T.train(LOG)); assert.ok(/if gap <= 17\.5|if program = /.test(s), s); assert.ok(s.includes('submitted')); });
test('J7 a tree of nothing, of one row, and with depth 0 is a leaf', () => { assert.ok(T.train([]).leaf); assert.ok(T.train([row('a', 1, true)]).leaf); assert.ok(T.train(LOG, 0).leaf); });
test('J8 F1 counts are exact', () => { const t = { leaf: true, label: true, n: 1 }; eq(T.f1(t, [row('a', 1, true), row('a', 1, false)]), { f1: 2 / 3, precision: 0.5, recall: 1, tp: 1, fp: 1, fn: 0 }); });
