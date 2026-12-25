const test = require('node:test');
const assert = require('node:assert/strict');
const { Guard } = require('../../js/guard.js');
const { Sarvam } = require('../../js/sarvam.js');

test('contact details, ID numbers and the name are replaced and never logged in full', () => {
  const r = Guard.redact('I am Asha Verma: asha.v@mail.co.in, +91 98765 43210, 9876543210, PAN ABCDE1234F, 2345 6789 0123, linkedin.com/in/asha, born on 4 May 1998', { names: ['Asha Verma'] });
  assert.equal(r.text, 'I am [name]: [email], [phone], [phone], PAN [id number], [id number], [link], [date of birth]');
  assert.doesNotMatch(JSON.stringify(r.hits), /Asha|98765|asha\.v|ABCDE/);
});
test('figures, years and tool names in answers survive', () => {
  for (const t of ['Grew from 1,200,000 to 9,876,543,210 rows', '2019 2020 2021', '2019-2021 and 2022-2024', 'Deployed with GitHub Actions', 'Managed a portfolio of 40 clients', 'order 1234567890123', 'Ashapur office']) {
    assert.equal(Guard.redact(t, { names: ['Asha Verma'] }).text, t);
  }
});
test('a resume loses its contact block and keeps its evidence', () => {
  const { text, hits } = Guard.scrubResume(['RAVI KUMAR', 'Staff Nurse', 'ravi@x.in | 90000 00000 | Flat 4, MG Road', 'Pune, Maharashtra 411001', 'Date of Birth: 01/02/1995', 'Gender: Male', 'EXPERIENCE', 'Cut waiting time from 1200000 to 800000 seconds across 12 wards', 'Built CI with GitHub Actions', 'Managed the gender equality programme', 'Referee: Ravi Kumar'].join('\n'));
  assert.equal(text, 'Staff Nurse\nEXPERIENCE\nCut waiting time from 1200000 to 800000 seconds across 12 wards\nBuilt CI with GitHub Actions\nManaged the gender equality programme\nReferee: [name]');
  assert.ok(['Name', 'Email', 'Phone', 'Address', 'Personal field'].every((k) => hits.some((h) => h.kind === k)));
});
test('the log counts repeats and stays short', () => {
  const log = [];
  Guard.record(log, [{ kind: 'Phone', sample: '•••• 10' }], 'chat'); Guard.record(log, [{ kind: 'Phone', sample: '•••• 10' }], 'prism');
  assert.deepEqual([log.length, log[0].count, log[0].where], [1, 2, 'prism']);
  Guard.record(log, Array.from({ length: 90 }, (_, i) => ({ kind: 'Link', sample: 'l' + i })), 'chat');
  assert.equal(log.length, 40);
});
test('the Sarvam client guards JSON and form text for every product', async () => {
  const sent = [];
  Sarvam.configure({ getKey: () => 'k', guard: (t) => Guard.redact(t).text, onResult: () => {}, fetch: async (url, init) => { sent.push(init.body); return new Response(JSON.stringify({ choices: [{ message: { content: 'ok' } }], answers: {}, translated_text: 'x', text: 'x' })); } });
  await Sarvam.chat([{ role: 'user', content: 'a@b.in' }]);
  await Sarvam.decide({ answer: 'a@b.in' }, {});
  await Sarvam.translate('mail a@b.in', { to: 'hi-IN' });
  await Sarvam.dictate(new Blob(['x']), { context: 'a@b.in', vocabulary: ['a@b.in'] });
  const all = sent.map((b) => (b instanceof FormData ? JSON.stringify([...b.entries()]) : b)).join('\n');
  assert.doesNotMatch(all, /a@b\.in/);
  assert.equal(all.match(/\[email\]/g).length, 5);
});
