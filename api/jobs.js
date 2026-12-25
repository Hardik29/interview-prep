/* Openings in India from the Adzuna API. The keys stay on the server.
   Set ADZUNA_APP_ID and ADZUNA_APP_KEY (free at https://developer.adzuna.com).
   The query is a job title and a city: no resume text reaches this function. */
const { json, serve, sessionFor } = require('../server/http.js');

async function handle({ headers, query }) {
  if (!(await sessionFor(headers))) return json(401, { error: 'Sign in first.' });
  const { ADZUNA_APP_ID: id, ADZUNA_APP_KEY: key } = process.env;
  if (!id || !key) return json(200, { configured: false, jobs: [] });
  const what = String(query.q || '').trim().slice(0, 80);
  if (!what) return json(400, { error: 'Send a job title.' });
  const url = 'https://api.adzuna.com/v1/api/jobs/in/search/1?' + new URLSearchParams({
    app_id: id, app_key: key, results_per_page: '40', what, where: String(query.where || '').trim().slice(0, 60), max_days_old: '45',
  });
  let res;
  try { res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(20000) }); }
  catch (e) { return json(502, { error: 'Adzuna did not answer.' }); }
  if (!res.ok) return json(502, { error: 'Adzuna answered with error ' + res.status + '.' });
  const data = await res.json().catch(() => ({}));
  return json(200, {
    configured: true,
    jobs: (data.results || []).map((j) => ({
      id: 'adz-' + j.id, source: 'Adzuna', title: j.title || '', company: (j.company && j.company.display_name) || '',
      location: (j.location && j.location.display_name) || 'India', url: /^https:\/\//.test(j.redirect_url) ? j.redirect_url : '',
      tags: j.category && j.category.label ? [j.category.label] : [], date: Date.parse(j.created) || 0, desc: j.description || '',
    })),
  });
}

module.exports = serve(handle);
module.exports.handle = handle;
