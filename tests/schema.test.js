'use strict';
// Validates every question file in content/ against the schema in SPEC.md §2 and §7.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { normalizeAnswer } = require('../src/answer.js');

const CONTENT = path.join(__dirname, '..', 'content');
const manifest = JSON.parse(fs.readFileSync(path.join(CONTENT, 'manifest.json'), 'utf8'));
const load = (rel) => JSON.parse(fs.readFileSync(path.join(CONTENT, rel), 'utf8'));

const all = [];
for (const entry of manifest) {
  for (const q of load(entry.questions)) all.push({ q, entry });
}
const isNonEmptyString = (s) => typeof s === 'string' && s.trim().length > 0;

test('manifest: files exist and counts match', () => {
  for (const e of manifest) {
    assert.ok(isNonEmptyString(e.lesson), 'lesson name');
    for (const n of e.notes) assert.ok(fs.existsSync(path.join(CONTENT, n)), `notes file ${n}`);
    for (const d of e.data || []) assert.doesNotThrow(() => load(d), `data file ${d} is valid JSON`);
    assert.strictEqual(load(e.questions).length, e.count, `count for ${e.lesson}`);
  }
});

test('all 249 questions load (SPEC §7)', () => {
  assert.strictEqual(all.length, 249);
});

test('question ids are unique', () => {
  const seen = new Set();
  for (const { q } of all) {
    assert.ok(!seen.has(q.id), `duplicate id ${q.id}`);
    seen.add(q.id);
  }
});

test('common fields are valid', () => {
  for (const { q, entry } of all) {
    const where = `question ${q.id}`;
    assert.ok(isNonEmptyString(q.id), where);
    assert.strictEqual(q.lesson, entry.lesson, `${where}: lesson matches manifest`);
    assert.ok(['mcq', 'fill'].includes(q.type), `${where}: type`);
    assert.ok(['slide', 'new'].includes(q.source), `${where}: source`);
    assert.ok(q.slide === null || Number.isInteger(q.slide), `${where}: slide`);
    assert.ok([1, 2, 3].includes(q.difficulty), `${where}: difficulty`);
    assert.ok(isNonEmptyString(q.topic), `${where}: topic`);
    assert.ok(isNonEmptyString(q.question), `${where}: question`);
    assert.ok(q.code === null || typeof q.code === 'string', `${where}: code`);
    assert.ok(isNonEmptyString(q.explanation), `${where}: explanation`);
  }
});

test('mcq: options have id/text/why, ids unique, answer exists', () => {
  for (const { q } of all.filter((x) => x.q.type === 'mcq')) {
    const where = `question ${q.id}`;
    assert.ok(Array.isArray(q.options) && q.options.length >= 2, `${where}: options`);
    const ids = q.options.map((o) => o.id);
    assert.strictEqual(new Set(ids).size, ids.length, `${where}: option ids unique`);
    for (const o of q.options) {
      assert.ok(isNonEmptyString(o.id), `${where}: option id`);
      assert.ok(isNonEmptyString(o.text), `${where}: option ${o.id} text`);
      assert.ok(isNonEmptyString(o.why), `${where}: option ${o.id} why`);
    }
    assert.ok(ids.includes(q.answer), `${where}: answer ${q.answer} exists in options`);
  }
});

test('fill: placeholders match gaps, each gap has an accept that is also in options', () => {
  for (const { q } of all.filter((x) => x.q.type === 'fill')) {
    const where = `question ${q.id}`;
    assert.ok(typeof q.code === 'string', `${where}: fill needs code`);
    assert.ok(Array.isArray(q.gaps) && q.gaps.length > 0, `${where}: gaps`);
    const placeholders = [...q.code.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]).sort();
    const gapIds = q.gaps.map((g) => String(g.id)).sort();
    assert.deepStrictEqual(placeholders, gapIds, `${where}: {{n}} placeholders match gap ids`);
    for (const g of q.gaps) {
      assert.ok(Array.isArray(g.accept) && g.accept.length > 0, `${where} gap ${g.id}: accept`);
      assert.ok(Array.isArray(g.options) && g.options.length >= 2, `${where} gap ${g.id}: options`);
      const opts = g.options.map(normalizeAnswer);
      assert.ok(
        g.accept.some((a) => opts.includes(normalizeAnswer(a))),
        `${where} gap ${g.id}: at least one accept value is also an option`
      );
    }
  }
});
