/* Sends one small real request to each Sarvam product and records what happened.
     SARVAM_API_KEY=... npm run verify:live            (about ₹3 of credits)
     SARVAM_API_KEY=... npm run verify:live -- --dub    (also dubs a few seconds of audio)
   Writes data/sarvam-verification.json, which is the only source of the "Tested" status.
   The key is read from the environment and is never written. No personal data is sent. */
const fs = require('fs');
const path = require('path');
const { Sarvam } = require('../js/sarvam.js');
const { Integrations } = require('../js/integrations.js');
const { handle } = require('../api/sarvam.js');
const { useStore, localStore } = require('../server/store.js');

const KEY = process.env.SARVAM_API_KEY || '';
const OUT = path.join(__dirname, '..', 'data', 'sarvam-verification.json');
const PHRASE = 'I led a small team and reduced the monthly reporting time by forty percent.';

/* Document AI and Dubbing calls go through the same server function as in the app. */
const SESSION = 'a'.repeat(48);   // a throwaway sign-in in memory, for the server function
async function viaHandler(url, init) {
  if (!String(url).startsWith('/')) return fetch(url, init);
  const req = new Request('http://localhost' + url, { method: init.method, headers: init.headers, body: init.body });
  const body = init.body ? Buffer.from(await req.arrayBuffer()) : null;
  const headers = Object.assign(Object.fromEntries(req.headers), { authorization: 'Bearer ' + SESSION });
  const r = await handle({ method: init.method, headers, query: Object.fromEntries(new URL(req.url).searchParams), body });
  return new Response(r.body, { status: r.statusCode, headers: r.headers });
}

/* A one-page certificate as a PDF. */
function samplePdf() {
  const text = 'BT /F1 22 Tf 60 700 Td (Certificate of Completion) Tj 0 -50 Td (Project Management Basics) Tj 0 -50 Td (Issued by Example Academy, 12 March 2026) Tj ET';
  const objs = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>', `<</Length ${text.length}>>stream\n${text}\nendstream`, '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>'];
  let pdf = '%PDF-1.4\n';
  const at = objs.map((o, i) => { const p = pdf.length; pdf += `${i + 1} 0 obj\n${o}\nendobj\n`; return p; });
  const x = pdf.length;
  pdf += `xref\n0 6\n0000000000 65535 f \n${at.map((p) => String(p).padStart(10, '0') + ' 00000 n \n').join('')}trailer<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return new File([pdf], 'certificate.pdf', { type: 'application/pdf' });
}
const must = (ok, what) => { if (!ok) throw new Error('Unexpected reply: ' + what); };

let audio;
const speech = () => (audio = audio || Sarvam.synthesize(PHRASE, { lang: 'en-IN', voice: 'female' }));
const TESTS = {
  factory: async () => { const m = await Sarvam.listModels(); must(m.some((x) => x.id === Sarvam.MODELS.chat), 'no ' + Sarvam.MODELS.chat); return m.length + ' models listed'; },
  chat: async () => {
    const schema = { type: 'object', properties: { question: { type: 'string' } }, required: ['question'], additionalProperties: false };
    const p = await Sarvam.chatJson([{ role: 'user', content: 'Write one interview question for a nurse. Return JSON: {"question":"..."}' }], { maxTokens: 200, schema });
    must(p.question, 'no question');
    const live = await Sarvam.chat([{ role: 'user', content: 'Say hello in one short sentence.' }], { model: Sarvam.MODELS.conversation, maxTokens: 60 });
    must(live, 'no conversation reply'); return 'JSON question and conversations reply';
  },
  prism: async () => { const a = await Sarvam.decide('Q: Describe a success. A: ' + PHRASE, { onTopic: { type: 'noul', instructions: 'Does the answer address the question?' } }); must(a.onTopic, 'no answer'); return 'Probability returned'; },
  bulbul: async () => { const b = await speech(); must(b.size > 5000, 'little audio'); return b.size + ' bytes of audio'; },
  saaras: async () => { const r = await Sarvam.transcribe(await speech(), { lang: 'en-IN' }); must(/report/i.test(r.text), r.text); return 'Transcript matched the spoken sentence'; },
  dictate: async () => { const r = await Sarvam.dictate(await speech(), { lang: 'en-IN' }); must(/report/i.test(r.text), r.text); return 'Clean text matched the spoken sentence'; },
  translate: async () => {
    const a = await Sarvam.translate('Tell me about yourself.', { from: 'en-IN', to: 'hi-IN' }), b = await Sarvam.translate('Tell me about yourself.', { from: 'en-IN', to: 'as-IN' });
    must(/[\u0900-\u097F]/.test(a.text) && /[\u0980-\u09FF]/.test(b.text), a.text + ' / ' + b.text); return 'English to Hindi (Mayura) and to Assamese (Sarvam Translate)';
  },
  docai: async () => { const d = await Sarvam.extractDocument(samplePdf(), { type: 'object', properties: { title: { type: 'string', description: 'Name of the course' } } }, { lang: 'en-IN' }); must(/project/i.test(JSON.stringify(d.result)), JSON.stringify(d.result)); return 'Read the course name from a PDF'; },
  studio: async () => {
    if (!process.argv.includes('--dub')) return null;
    const id = await Sarvam.startDub(await Sarvam.synthesize(PHRASE, { lang: 'en-IN', codec: 'mp3' }), { from: 'en-IN', to: ['hi-IN'] });
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      const s = await Sarvam.dubStatus(id);
      if ((s.exports || []).some((x) => x.download_url)) return 'Hindi dub exported';
      if (s.status === 'failed') throw new Error(s.error || 'dub failed');
    }
    throw new Error('Still running after 5 minutes');
  },
};
const SKIP = { studio: 'Not run: add --dub', agents: 'Not run: needs a browser, a microphone and your own agent' };

(async () => {
  const store = localStore();
  useStore(store);
  await store.set('session:' + SESSION, { email: 'verify@localhost' });
  Sarvam.configure({ getKey: () => KEY, fetch: viaHandler });
  const results = {};
  await Promise.all(Integrations.LIST.filter((x) => x.kind === 'runtime').map(async ({ id }) => {
    const at = new Date().toISOString();
    if (!TESTS[id]) { results[id] = { ok: false, ran: false, detail: SKIP[id] }; return; }
    if (!KEY && id !== 'factory') { results[id] = { ok: false, ran: false, detail: 'Not run: no SARVAM_API_KEY' }; return; }
    try {
      const detail = await TESTS[id]();
      results[id] = detail == null ? { ok: false, ran: false, detail: SKIP[id] } : { ok: true, ran: true, at, detail };
    } catch (e) { results[id] = { ok: false, ran: true, at, detail: String(e.message).slice(0, 200) }; }
  }));
  const ordered = {};
  Integrations.LIST.forEach((x) => { if (results[x.id]) ordered[x.id] = results[x.id]; });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify({ at: new Date().toISOString(), results: ordered }, null, 2) + '\n');
  Object.entries(ordered).forEach(([id, r]) => console.log((r.ok ? 'PASS ' : r.ran ? 'FAIL ' : 'SKIP ') + id + ': ' + r.detail));
  require('./integration-docs.js');
  process.exit(Object.values(ordered).some((r) => r.ran && !r.ok) ? 1 : 0);
})();
