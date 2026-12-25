const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { Roles } = require('../../js/roles.js');
const { Companies } = require('../../js/companies.js');
const { Progress } = require('../../js/progress.js');
const { Integrations } = require('../../js/integrations.js');

test('every role family has skills, subskills, rounds and a rubric', () => {
  assert.ok(Roles.FAMILIES.length >= 14);
  for (const f of Roles.FAMILIES) {
    const skills = Roles.skillList(f), rounds = Roles.roundList(f);
    assert.ok(skills.length >= 5 && skills.every((s) => s.name && s.subskills.length), f.id);
    assert.ok(rounds.length >= 3 && rounds.every((r) => Roles.KINDS[r.kind] && Companies.BASIS[r.basis]), f.id);
    assert.equal(new Set(rounds.map((r) => r.id)).size, rounds.length, f.id);
  }
});
test('titles map to their family; an unknown title is custom', () => {
  const ids = ['Backend Engineer', 'Product Manager', 'Management Consultant', 'UX Designer', 'Account Executive'].map((t) => Roles.detect(t).id);
  assert.equal(new Set(ids).size, 5);
  assert.ok(!ids.includes('custom'));
  assert.equal(Roles.detect('Pastry Chef').id, 'custom');
});
test('a round is only labelled public, jd or candidate when that source exists', () => {
  const amazon = Companies.find('Amazon'), google = Companies.find('Google');
  assert.equal(Companies.checkBasis('public', { company: amazon, jd: '', notes: '' }), 'public');
  assert.equal(Companies.checkBasis('public', { company: google, jd: '', notes: '' }), 'estimate');
  assert.equal(Companies.checkBasis('public', { company: undefined, jd: '', notes: '' }), 'estimate');
  assert.equal(Companies.checkBasis('jd', { company: amazon, jd: '', notes: '' }), 'estimate');
  assert.equal(Companies.checkBasis('candidate', { company: amazon, jd: '', notes: 'I had two calls' }), 'candidate');
});

const NOW = Date.now(), DAY = 86400000;
const journey = { skills: [{ name: 'SQL', subskills: ['joins'] }, { name: 'Stats', subskills: ['tests'] }], rounds: [{ id: 'r1', name: 'Technical' }, { id: 'r2', name: 'Manager' }] };
test('no evidence means no score', () => {
  assert.equal(Progress.readiness({ journey, evidence: [], sessions: [] }, NOW).score, null);
});
test('recent evidence counts more, and unassessed skills lower readiness', () => {
  const ev = [{ at: NOW - 90 * DAY, skill: 'SQL', subskill: 'joins', score: 20 }, { at: NOW, skill: 'sql', subskill: 'joins', score: 90 }];
  const r = Progress.readiness({ journey, evidence: ev, sessions: [] }, NOW);
  assert.ok(r.levels[0].level > 75 && r.levels[0].trend === 70);
  assert.equal(r.levels[1].level, null);
  assert.ok(r.parts.find((p) => p.id === 'skills').value < 50);
  assert.equal(r.confidence, 'low');
});
test('recommendations name the weak skill, the next round and the unassessed skill', () => {
  const ev = [{ at: NOW, skill: 'SQL', subskill: 'joins', score: 30 }];
  const recs = Progress.recommend(journey, Progress.readiness({ journey, evidence: ev, sessions: [] }, NOW), []);
  assert.deepEqual(recs.map((r) => r.act), ['learn', 'round', 'check']);
});
test('difficulty adapts within 1 to 5', () => {
  assert.deepEqual([Progress.nextDifficulty(3, 9), Progress.nextDifficulty(3, 6), Progress.nextDifficulty(3, 2), Progress.nextDifficulty(5, 10), Progress.nextDifficulty(1, 0)], [4, 3, 2, 5, 1]);
});

test('the registry covers 11 products, its files exist, and it never claims "Tested" itself', () => {
  assert.equal(Integrations.LIST.length, 11);
  for (const x of Integrations.LIST) {
    assert.ok(['Planned', 'Implemented', 'Unavailable', 'Not applicable'].includes(x.status), x.id);
    x.files.forEach((f) => assert.ok(fs.existsSync(path.join(__dirname, '../..', f)), f));
  }
  const chat = Integrations.byId('chat');
  assert.equal(Integrations.statusOf(chat, null), 'Implemented');
  assert.equal(Integrations.statusOf(chat, { results: { chat: { ok: false } } }), 'Implemented');
  assert.equal(Integrations.statusOf(chat, { results: { chat: { ok: true } } }), 'Tested');
  assert.equal(Integrations.statusOf(Integrations.byId('cowork'), { results: { cowork: { ok: true } } }), 'Not applicable');
});
