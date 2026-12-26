const test = require('node:test');
const assert = require('node:assert/strict');
const { Career } = require('../../js/career.js');
const { Progress } = require('../../js/progress.js');
const { Roles } = require('../../js/roles.js');
const PEOPLE = require('../fixtures/profiles.js');

/* Facts as a reader of the fixture post would give them. */
const factsFor = (job, resume) => Career.cleanJobFacts({ ...job, required: job.required.map((skill) => ({ skill, have: Career.mentions(resume, skill) ? 'yes' : 'no' })) });
const scoreFor = (p, job) => Career.jobScore(Career.jobParts(job, factsFor(job, p.resume), { mode: 'Any', city: 'Pune', years: p.years }));

for (const p of PEOPLE) {
  test(p.role + ': own template, job match, resume check, gap and level', () => {
    const fam = Roles.detect(p.role);
    assert.equal(fam.id, p.id);
    assert.ok(Roles.skillList(fam).length >= 6 && Roles.roundList(fam).length >= 4);
    // the job of the same profession scores highest, and the other four score lower
    const scores = PEOPLE.map((o) => [o.id, scoreFor(p, o.job).score]).sort((a, b) => b[1] - a[1]);
    assert.equal(scores[0][0], p.id); assert.ok(scores[0][1] - scores[1][1] >= 15, JSON.stringify(scores));
    // the ATS check finds this profession's words, and the resume picked for the job is this one
    const own = Career.ats(p.resume, p.job.required), other = Career.ats(p.resume, PEOPLE.find((o) => o !== p).job.required);
    assert.ok(own.score > other.score); assert.deepEqual(own.missing, [p.gap]);
    assert.equal(Career.bestResume(PEOPLE.map((o) => ({ id: o.id, name: o.role, text: o.resume })), p.job.required).id, p.id);
    // an early-career person is not blocked from their own profession
    assert.equal(Career.tooSenior(p.job.title, 2, [p.role]), false);
    // a strong resume estimate gives way to weak answers
    const skill = p.job.required[0], at = Date.now();
    const l = Career.mySkills([{ name: skill, level: 80 }], [1, 2, 3].map(() => ({ at, skill, score: 20 })), Progress.skillLevels, at)[0];
    assert.deepEqual([l.estimate, l.proven, l.level], [80, 20, 35]);
  });
}
test('job score: standard weights, chosen weights, and parts that the post does not state', () => {
  assert.deepEqual(Career.WEIGHTS, { pay: 25, skills: 25, career: 20, seniority: 15, place: 10, growth: 5 });
  const parts = { pay: null, skills: 100, career: 50, seniority: 50, place: 50, growth: 50 };
  const r = Career.jobScore(parts);
  assert.deepEqual([r.score, r.known, r.unknown], [67, 75, ['Pay']]);
  assert.equal(Career.jobScore(parts, { skills: 0 }).score, 50);
  assert.equal(Career.jobScore({}).score, null);
  assert.deepEqual(Career.cleanWeights({ pay: -5, skills: 900, career: 'x' }), { pay: 0, skills: 100, career: 20, seniority: 15, place: 10, growth: 5 });
  assert.deepEqual(Career.cleanWeights(Object.fromEntries(Object.keys(Career.WEIGHTS).map((k) => [k, 0]))), Career.WEIGHTS);
});
test('job facts: nothing is made up when the post is silent', () => {
  const f = Career.cleanJobFacts({ payMinLpa: 0, yearsMin: '', mode: 'whatever', required: [{ skill: 'A', have: 'maybe' }, { skill: '' }] });
  assert.deepEqual([f.payMin, f.yearsMin, f.mode, f.career, f.required], [null, null, '', null, [{ skill: 'A', have: 'no' }]]);
  assert.equal(Career.jobParts({ location: 'Pune' }, f, { nowPay: 5 }).pay, null);
});
test('ATS check: short text, missing parts, whole words and other scripts', () => {
  assert.equal(Career.ats('too short', []), null);
  const bare = Career.ats('I did some work in many places and I like people and I am good at many things, please hire me soon.', []);
  assert.ok(bare.score < 40); assert.equal(bare.hasKeywords, false);
  assert.equal(Career.mentions('Based in Seoul', 'SEO'), false);
  assert.equal(Career.mentions('C++ and dashboards', 'Dashboard'), true);
  assert.equal(Career.mentions('मैंने बिक्री संभाली', 'बिक्री'), true);
});
test('assessment: the total comes from the rubric, and an incomplete mark is refused', () => {
  const t = Career.cleanTask({ type: 'nonsense', task: 'Do it', rubric: [{ name: 'A', weight: 75 }, { name: 'B', weight: 25 }] });
  assert.equal(t.type, 'practical');
  assert.equal(Career.gradeTask(t.rubric, [{ name: 'a', score: 10 }, { name: 'B', score: 99 }]).score, 100);
  assert.equal(Career.gradeTask(t.rubric, [{ name: 'A', score: 4 }, { name: 'B', score: 0 }]).score, 30);
  assert.throws(() => Career.gradeTask(t.rubric, [{ name: 'A', score: 4 }]));
  assert.throws(() => Career.cleanTask({ task: 'Do it', rubric: [] }));
});
test('titles that contain two fields go to the right template', () => {
  for (const [t, id] of [['Cloud Data Engineer', 'data-engineering'], ['Data Scientist', 'ai-ml'], ['UX Researcher', 'design'], ['Market Research Analyst', 'marketing'], ['Medical Sales Representative', 'sales'], ['Hospital Operations Manager', 'healthcare'], ['DevOps Engineer', 'cloud'], ['Cybersecurity Consultant', 'cybersecurity'], ['Legal Counsel', 'legal'], ['Research Scientist', 'research'], ['Pastry Chef', 'custom']]) assert.equal(Roles.detect(t).id, id, t);
});
