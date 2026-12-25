'use strict';

/* ============================================================
   Public company facts, checked on 2026-12-26 against the linked official page. The McKinsey page
   blocks automated reading, so its facts come from search-result excerpts of that page.
   A company without facts here can still be a target: its rounds are then labelled as estimates.
   Only add a fact that the linked page states. Never add leaked or confidential material.
   ============================================================ */
const Companies = (() => {
  const LIST = [
    { name: 'Amazon', match: /^amazon|^aws\b/i, source: 'https://www.aboutamazon.com/news/workplace/amazon-interview-guide', style: 'asks for detailed past examples and digs into your own part in them',
      facts: ['Interviews assess candidates through the Leadership Principles.', 'The phone screen mixes technical checks for technical roles, Leadership Principles questions, role scenarios and pay expectations.', 'Amazon recommends the STAR method for behavioural answers.'] },
    { name: 'Microsoft', match: /^microsoft/i, source: 'https://careers.microsoft.com/v2/global/en/hiring-tips/interview-tips.html', style: 'friendly and curious; rewards clarifying questions and reflection',
      facts: ['Interview steps vary by role.', 'Growth mindset is one of the culture aspects that interviews focus on.', 'For problems and code, start with clarifying questions and state your assumptions.', 'Microsoft recommends STAR plus Reflection for specific answers.'] },
    { name: 'McKinsey', match: /^mckinsey/i, source: 'https://www.mckinsey.com/careers/interviewing/en', style: 'structured and conversational; tests how you reason through a client problem',
      facts: ['The problem-solving interview discusses a real client scenario.', 'For the Personal Experience Interview, prepare two examples that you can discuss at length.', 'Solve is a gamified problem-solving assessment.'] },
    { name: 'Deloitte', match: /^deloitte/i, source: 'https://www.deloitte.com/au/en/careers/deloitte-life/blogs/case-study-preparation', style: 'conversational; treats the interviewer as the client',
      facts: ['Case studies use a real or theoretical business scenario, answered verbally, in writing or both (Deloitte Australia).', 'Verbal case interviews are meant to be conversational (Deloitte Australia).'] },
    // Linked for the reader only: these pages could not be read automatically, so no facts are claimed.
    { name: 'Google', match: /^google|^alphabet/i, source: 'https://www.google.com/about/careers/applications/how-we-hire/', style: '', facts: [] },
    { name: 'Meta', match: /^meta\b|^facebook/i, source: 'https://www.metacareers.com/hiring-process/', style: '', facts: [] },
  ];
  const find = (name) => LIST.find((c) => c.match.test(String(name || '').trim())) || null;

  const BASIS = {
    public: { label: 'Public source', note: 'Supported by the company page linked below' },
    jd: { label: 'Job description', note: 'Taken from the job description you added' },
    candidate: { label: 'Your notes', note: 'Taken from interview experiences you added' },
    estimate: { label: 'AI estimate', note: 'A typical round for this role. The company has not confirmed it' },
    template: { label: 'Role template', note: 'A standard round for this profession, not specific to the company' },
  };
  /* The model may only claim a basis that the inputs can support. */
  function checkBasis(claimed, { company, jd, notes }) {
    const c = String(claimed || '').toLowerCase();
    if (c === 'public' && company && company.facts.length) return 'public';
    if (c === 'jd' && String(jd || '').trim()) return 'jd';
    if (c === 'candidate' && String(notes || '').trim()) return 'candidate';
    return c === 'template' ? 'template' : 'estimate';
  }
  return { LIST, find, BASIS, checkBasis };
})();

if (typeof module !== 'undefined') module.exports = { Companies };
