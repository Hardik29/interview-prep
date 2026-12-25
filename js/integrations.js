'use strict';

/* ============================================================
   Sarvam integration registry: the one source for the in-app capability page,
   the live verification script and docs/SARVAM_INTEGRATIONS.md.

   status is what the code supports: Planned | Implemented | Unavailable | Not applicable.
   "Tested" is never written here. It is earned by a real, successful request and comes from
   data/sarvam-verification.json (written by "npm run verify:live").
   ============================================================ */
const Integrations = (() => {
  const LIST = [
    { id: 'chat', product: 'Sarvam 105B', kind: 'runtime', status: 'Implemented', endpoint: 'POST /v2/chat/completions', model: 'sarvam-105b, sarvam-105b-conversations',
      purpose: 'Resume and job analysis, interview rounds, adaptive questions, scoring, reports, study plans and lessons. The conversations model runs the live interview.',
      files: ['js/sarvam.js', 'js/interview.js', 'js/platform.js', 'js/voice.js', 'app.js'], languages: '10 Indian languages and English',
      limits: '128,000 tokens of context (32,000 for conversations). ₹10 in and ₹25 out per 1M tokens (introductory).', known: 'Scores are model judgements. Prism gives a second opinion.', tab: 'practice' },
    { id: 'factory', product: 'Token Factory', kind: 'runtime', status: 'Implemented', endpoint: 'GET /v2/models', model: 'Live catalogue',
      purpose: 'Lists the models that are available now with context and price, lets you choose the reasoning model, and falls back to Sarvam 105B when the chosen model is gone.',
      files: ['js/sarvam.js', 'js/platform.js'], languages: 'Depends on the model', limits: 'The model list is public and free.', known: 'It serves models. It has no usage or billing API that this app could show.', tab: 'sarvam' },
    { id: 'prism', product: 'Sarvam Prism', kind: 'runtime', status: 'Implemented', endpoint: 'POST /v2/systemone', model: 'sarvam-prism',
      purpose: 'Classifies each answer: skill tested, on topic or not, evidence or not, and a quality level that is compared with the 105B score. Tags stories by competency.',
      files: ['js/sarvam.js', 'js/interview.js', 'js/platform.js'], languages: 'No list is published', limits: '32,768 tokens per question. ₹4 per 1M input tokens.', known: 'Returns probabilities only, never text.', tab: 'practice' },
    { id: 'saaras', product: 'Saaras', kind: 'runtime', status: 'Implemented', endpoint: 'POST /speech-to-text', model: 'saaras:v4',
      purpose: 'Transcribes spoken answers, in code-mixed form or translated to English when the interview mode needs it.',
      files: ['js/sarvam.js', 'js/interview.js', 'js/voice.js'], languages: '22 Indian languages and English', limits: '30 seconds per request. 150 requests a minute. ₹0.49 a minute.', known: 'Long answers are sent in 25-second segments. Language confidence is returned only with automatic detection.', tab: 'practice' },
    { id: 'bulbul', product: 'Bulbul', kind: 'runtime', status: 'Implemented', endpoint: 'POST /text-to-speech', model: 'bulbul:v3',
      purpose: 'Speaks questions, interviewer turns, feedback and lessons, with a choice of voice and speed.',
      files: ['js/sarvam.js', 'js/interview.js', 'js/platform.js', 'js/voice.js'], languages: '10 Indian languages and English', limits: '2,500 characters per request. 150 requests a minute. ₹3 per 1,000 characters.', known: 'Uses v3 because each of its voices covers all 11 languages. v4 Flash voices are made per language.', tab: 'practice' },
    { id: 'dictate', product: 'Dictate', kind: 'runtime', status: 'Implemented', endpoint: 'POST /v2/dictate', model: 'dictate-v1',
      purpose: 'Story bank: a rough spoken memory becomes a clean note and a STAR draft. Saaras writes what you said; Dictate writes what you meant.',
      files: ['js/sarvam.js', 'js/platform.js'], languages: '22 Indian languages and English', limits: '30 seconds per clip. 150 requests a minute. ₹0.50 a minute.', known: 'Longer notes need several clips.', tab: 'studio' },
    { id: 'translate', product: 'Mayura / Sarvam Translate', kind: 'runtime', status: 'Implemented', endpoint: 'POST /translate', model: 'mayura:v1, sarvam-translate:v1',
      purpose: 'Translates questions, feedback, job descriptions, resume insights, gap reports, company guidance and lessons.',
      files: ['js/sarvam.js', 'js/platform.js'], languages: 'Mayura: 10 Indian languages and English. Sarvam Translate: 22 and English', limits: '1,000 characters per request (Mayura) or 2,000 (Sarvam Translate). ₹2 per 1,000 characters.', known: 'There is no glossary option. The app lists technical terms that a translation changed.', tab: 'settings' },
    { id: 'docai', product: 'Document AI', kind: 'runtime', status: 'Implemented', endpoint: 'POST /doc-ai/v1/job/extract, GET .../status, GET .../results', model: 'sarvam-vision-v1',
      purpose: 'Reads scanned resumes and certificates into fields with confidence. You check and edit them before they are saved.',
      files: ['js/sarvam.js', 'js/platform.js', 'netlify/functions/sarvam.js'], languages: '22 Indian languages and English', limits: '₹1 a page. 30 jobs a minute. 4 MB per file here.', known: 'Has no browser access (CORS), so it runs through the site’s server function. PDF.js and Mammoth stay the default for files with real text.', tab: 'resume' },
    { id: 'agents', product: 'Voice Agents', kind: 'runtime', status: 'Implemented', endpoint: '@sarvam/voice-agents-sdk 0.0.42 (browser)', model: 'Your agent on Sarvam Voice Agents',
      purpose: 'Real-time interview with interruption, using an agent you create in the Sarvam dashboard. The transcript feeds the same report.',
      files: ['js/voice.js'], languages: '11 Indian languages and English', limits: 'From ₹3.50 a minute.', known: 'Needs your own agent and its organisation, workspace and app IDs. Without them the live interview uses Saaras, 105B and Bulbul.', tab: 'practice' },
    { id: 'studio', product: 'Content Studio', kind: 'runtime', status: 'Implemented', endpoint: 'POST /dubbing/jobs, POST .../start, GET .../live-status, GET .../export-status', model: 'Dubbing API',
      purpose: 'Dubs a lesson recap into other languages, with audio and subtitles.',
      files: ['js/sarvam.js', 'js/platform.js', 'netlify/functions/sarvam.js'], languages: '11 Indian languages and English', limits: '₹40 per minute of audio, per language.', known: 'Dubbing is the only Content Studio API that adds to this app. Lesson text comes from 105B, not from Content Studio.', tab: 'studio' },
    { id: 'cowork', product: 'CoWork', kind: 'development', status: 'Not applicable', endpoint: 'None documented', model: '',
      purpose: 'Sarvam’s workspace for team tasks and agents. It is not a runtime API, and it was not used to build this release.',
      files: [], languages: '', limits: '', known: 'Do not claim CoWork in a submission unless you use it and record what it did.', tab: '' },
  ];
  const byId = (id) => LIST.find((x) => x.id === id);
  /* "Tested" needs a recorded success. */
  function statusOf(item, verification) {
    const v = verification && verification.results && verification.results[item.id];
    return item.status === 'Implemented' && v && v.ok ? 'Tested' : item.status;
  }
  return { LIST, byId, statusOf };
})();

if (typeof module !== 'undefined') module.exports = { Integrations };
