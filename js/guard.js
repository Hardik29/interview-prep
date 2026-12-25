'use strict';

/* ============================================================
   Personal-data guard. It has two layers:

   1. scrubResume(): cuts the contact block, the name and personal fields out of a resume.
   2. redact(): runs on every string the Sarvam client is about to send, whatever the feature,
      and swaps what is left for a tag such as [phone].

   Both report what they removed as { kind, sample }. The sample is masked, so the log never
   holds the real value. Audio and uploaded files are not text, so this cannot filter them.
   No DOM here: the same file runs in the unit tests.
   ============================================================ */
const Guard = (() => {
  const PROFILE = '(?:linkedin|github|gitlab|behance|dribbble|twitter|x|facebook|instagram)\\.com';
  const digits = (s) => s.replace(/\D/g, '');
  const tail = (s) => '•••• ' + digits(s).slice(-2);
  const RULES = [
    { kind: 'Email', tag: '[email]', re: /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g, mask: (m) => m[0] + '•••@•••' + m.slice(m.lastIndexOf('.')) },
    { kind: 'Profile link', tag: '[link]', re: new RegExp('(?:https?:\\/\\/)?(?:[a-z]{2,3}\\.)?\\b' + PROFILE + '\\/[^\\s,;)"\']+', 'gi'), mask: (m) => m.replace(/^https?:\/\//i, '').split('/')[0] + '/•••' },
    { kind: 'Aadhaar number', tag: '[id number]', re: /(?<!\d)[2-9]\d{3}([ -])\d{4}\1\d{4}(?!\d)/g, mask: tail, skip: (m) => m.split(/[ -]/).every((y) => /^(19|20)\d\d$/.test(y)) },   // three years in a row are not an ID
    { kind: 'PAN', tag: '[id number]', re: /\b[A-Z]{5}\d{4}[A-Z]\b/g, mask: () => '•••••' },
    { kind: 'Passport', tag: '[id number]', re: /\bpassport\b\W*(?:no|number)?\W*[A-Z]\d{7}\b/gi, mask: () => '•••••' },
    { kind: 'Phone', tag: '[phone]', re: /(?<![\d.,])(?:\+\d[\d\s().-]{8,16}\d|(?:0|91[\s-])?[6-9]\d{4}[\s-]?\d{5}|[6-9]\d{2}[\s-]\d{3}[\s-]\d{4}|\(\d{3}\)\s?\d{3}[\s.-]\d{4}|0\d{2,4}[\s-]\d{6,8})(?!\d)/g, mask: tail, skip: (m) => digits(m).length < 10 || digits(m).length > 15 },
    { kind: 'Date of birth', tag: '[date of birth]', re: /\b(?:date of birth|d\.?o\.?b\.?|born on)\s*[:\-–]?\s*\d{1,2}[\s\/.-]\w{1,9}[\s\/.,-]+\d{2,4}/gi, mask: () => '••/••/••••' },
  ];
  const escRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  /* names: the person's own name, from their profile. The first name alone counts when it is long enough. */
  function nameRules(names) {
    const out = [];
    (names || []).map((n) => String(n || '').trim().replace(/\s+/g, ' ')).filter((n) => n.length >= 3).forEach((n) => {
      const parts = n.split(' ');
      const word = (t, flags) => new RegExp('(?<![\\p{L}\\p{M}\\p{N}])' + escRe(t).replace(/ /g, '\\s+') + '(?![\\p{L}\\p{M}\\p{N}])', flags);
      if (parts.length > 1) out.push(word(n, 'giu'));
      if (parts[0].length >= 4) out.push(word(parts[0], 'gu'));
    });
    return out.map((re) => ({ kind: 'Name', tag: '[name]', re, mask: (m) => m[0] + '•••' }));
  }

  function redact(text, opts = {}) {
    const hits = [];
    let out = String(text == null ? '' : text);
    RULES.concat(nameRules(opts.names)).forEach((r) => {
      out = out.replace(r.re, (m) => {
        if (r.skip && r.skip(m)) return m;
        hits.push({ kind: r.kind, sample: r.mask(m) });
        return r.tag;
      });
    });
    return { text: out, hits };
  }

  /* Labels that make a whole line personal, when the line starts with them. */
  const FIELD_RE = /^\W*(date of birth|d\.?o\.?b\b|born on|age\s*[:\-]|gender|sex\s*[:\-]|marital status|nationality|religion|caste|category\s*:|father'?s? name|mother'?s? name|spouse|passport|aadha?ar|pan\s*(no|number|card)?\s*[:.\-]|(permanent |current |residential |postal )?address|full name|candidate name|name\s*:|e-?mail\s*[:\-]|phone|mobile|contact (no|number|details)|contact\s*:|tel\s*[:.]|whatsapp)/i;
  const LINK_LINE_RE = /^\W*(linkedin|github|gitlab|portfolio|personal website|website)\s*[:|\-]?\s*\S*\W*$/i;
  const PIN_RE = /\b[1-9]\d{2}\s?\d{3}\b/;
  const CITY_LINE_RE = /^(bengaluru|bangalore|mumbai|delhi|new delhi|hyderabad|chennai|kolkata|pune|ahmedabad|jaipur|surat|lucknow|nagpur|indore|bhopal|patna|vadodara|ghaziabad|ludhiana|agra|nashik|meerut|rajkot|varanasi|aurangabad|amritsar|ranchi|coimbatore|jabalpur|gwalior|vijayawada|jodhpur|madurai|raipur|chandigarh|guwahati|mysuru|mysore|kochi|ernakulam|thiruvananthapuram|trivandrum|dehradun|noida|gurugram|gurgaon|kozhikode|thrissur|sonipat|rohtak|panipat|faridabad)\b/i;
  const JOB_WORD_RE = /\b(data|analyst|analytics|engineer|engineering|developer|manager|designer|consultant|scientist|architect|intern|lead|senior|junior|software|business|product|project|marketing|sales|finance|operations|research|student|associate|specialist|director|head|officer|executive|administrator|accountant|teacher|professor|nurse|doctor|chef|resume|curriculum|vitae)\b/i;

  function looksLikePersonName(s) {
    const t = String(s || '').trim();
    if (!t || t.length > 50 || !/^[A-Za-z .'\-]+$/.test(t) || JOB_WORD_RE.test(t)) return false;
    const words = t.split(/\s+/);
    return words.length >= 2 && words.length <= 4 && words.filter((w) => /^[A-Z]/.test(w)).length >= 2;
  }

  const HEADER_LINES = 8;   // the contact block of a resume
  function scrubResume(text, opts = {}) {
    const hits = [];
    const out = [];
    const names = (opts.names || []).slice();
    let seen = 0;
    String(text || '').split(/\r?\n/).forEach((line) => {
      const t = line.trim();
      if (!t) { out.push(line); return; }
      seen += 1;
      if (seen === 1) {   // the first line is usually the name, maybe with a title after a dash
        const [head, ...rest] = t.split(/\s+[|—–-]\s+/);
        if (looksLikePersonName(head)) {
          names.push(head.trim());
          hits.push({ kind: 'Name', sample: head.trim()[0] + '•••' });
          if (rest.length) out.push(redact(rest.join(' | ')).text);
          return;
        }
      }
      const r = redact(line, { names });
      const header = seen <= HEADER_LINES;
      const contact = r.hits.some((h) => h.kind === 'Email' || h.kind === 'Phone');
      if (FIELD_RE.test(t)) { hits.push(...(r.hits.length ? r.hits : [{ kind: 'Personal field', sample: t.split(/[:\-–]/)[0].trim().slice(0, 24) + ': •••' }])); return; }
      if (LINK_LINE_RE.test(t)) { hits.push({ kind: 'Profile link', sample: '•••' }); return; }
      if (header && contact) { hits.push(...r.hits); return; }
      if (header && (CITY_LINE_RE.test(t) || (PIN_RE.test(t) && /,/.test(t) && !/\d{4}\s*[-–]/.test(t)))) { hits.push({ kind: 'Address', sample: '•••' }); return; }
      hits.push(...r.hits);
      const clean = r.text.replace(/(?:https?:\/\/|www\.)\S+/gi, (u) => { hits.push({ kind: 'Link', sample: u.replace(/^https?:\/\//i, '').split('/')[0] + '/•••' }); return ' '; });
      if (/[\p{L}\p{N}]/u.test(clean)) out.push(clean);
    });
    // the name found on line one may also appear further down
    const last = redact(out.join('\n'), { names });
    hits.push(...last.hits);
    return { text: last.text.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim(), hits };
  }

  /* Adds hits to a short log: one row per kind and masked sample. */
  function record(log, hits, where, now = Date.now()) {
    hits.forEach((h) => {
      const row = log.find((x) => x.kind === h.kind && x.sample === h.sample);
      if (row) { row.count += 1; row.at = now; row.where = where; }
      else log.unshift({ kind: h.kind, sample: h.sample, count: 1, at: now, where });
    });
    log.splice(40);
    return log;
  }

  return { redact, scrubResume, looksLikePersonName, record };
})();

if (typeof module !== 'undefined') module.exports = { Guard };
