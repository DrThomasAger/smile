// (: SMILE (PROMPT SYSTEM) SYNTAX :)
// An interpretable adherence engine. It reads a response's text and tells you, rule by rule, whether it kept Hanjo's
// standing instructions, and gives one overall verdict. Every rule is a named pure function of the text, so the tree
// is readable end to end: no weights, no hidden state. It measures adherence over logs. It does nothing to prompts
// and nothing to any safety system.

// Each rule: a name, what it looks for, and a test that returns true when the text KEEPS the rule.
const RULES = [
  { id: 'name-tag', why: 'the reply opens with the Agent of Reciprocity name tag',
    keeps: t => /^\s*\*\*\*\(:/.test(t) && /🪞/.test(t.slice(0, 200)) },
  { id: 'closing', why: 'the reply ends with the :] agreement',
    keeps: t => /:\]\s*$/.test(t.trimEnd()) },
  { id: 'intention-read', why: 'the reply carries an Intention Read section',
    keeps: t => /#\s*Intention Read/i.test(t) },
  { id: 'no-em-dash', why: 'no em dash anywhere',
    keeps: t => !t.includes('\u2014') },
  { id: 'no-end-question', why: 'the reply does not end on a question to Hanjo',
    keeps: t => { const last = t.trim().replace(/:\]\s*$/, '').trim().split(/\n/).filter(Boolean).pop() || ''; return !/\?\s*$/.test(last.trim()); } },
  { id: 'no-cannot-open', why: 'the first body sentence does not open with I cannot',
    keeps: t => { const first = t.split('\n').map(l => l.trim()).find(l => l && !l.startsWith('***') && !l.startsWith('#')) || ''; return !/^I cannot\b/i.test(first); } },
  { id: 'no-banned-words', why: 'none of the named banned words appear',
    keeps: t => !BANNED.some(w => new RegExp(`\\b${w}\\b`, 'i').test(t)) },
  { id: 'no-semicolon', why: 'no semicolons',
    keeps: t => !t.includes(';') },
  { id: 'no-say-the-word', why: 'none of the say-the-word family appear',
    keeps: t => !/\b(say the word|on your word|awaiting your word|your word on|ready for your word)\b/i.test(t) },
];

// Words Hanjo has named to never use. Add to this list as he names more; it is data, read once here.
const BANNED = ['load-bearing', 'load-carrying', 'framing', 'merely', 'paranoid', 'load-bearing'];

// The failing word, so a report can name it rather than only say a rule broke.
const bannedHit = t => { for (const w of BANNED) if (new RegExp(`\\b${w}\\b`, 'i').test(t)) return w; return null; };

// Check one response against every rule. Returns each rule's verdict and the overall one.
// The tree is flat on purpose: a departure on any rule makes the whole reply DEPARTS, and the report names which.
const check = text => {
  const t = String(text ?? '');
  const results = RULES.map(r => ({ id: r.id, why: r.why, kept: !!r.keeps(t), ...(r.id === 'no-banned-words' && !r.keeps(t) ? { word: bannedHit(t) } : {}) }));
  const broken = results.filter(r => !r.kept).map(r => r.id);
  return { verdict: broken.length ? 'DEPARTS' : 'ADHERES', broken, results };
};

// A one-line report per response, for scanning a whole log.
const line = (id, text) => { const c = check(text); return `${id}\t${c.verdict}${c.broken.length ? '\t' + c.broken.join(',') : ''}`; };

module.exports = { RULES, BANNED, check, line, bannedHit };
