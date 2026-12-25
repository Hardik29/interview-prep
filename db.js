'use strict';

/* ============================================================
   Document database for Interview Prep — PouchDB
   (CouchDB-style JSON documents, stored in the browser's IndexedDB)

   Collections are told apart by the _id prefix:
     state            one document — the app state
     target:<id>      one document per target (role, company, package…)
     gap:<id>         one document per gap report
     application:<id> one document per job application (next phase)

   The whole database can be exported to / imported from one JSON file
   (Settings → Database).
   ============================================================ */
const DB = (() => {
  const CDN = 'https://cdn.jsdelivr.net/npm/pouchdb@9/dist/pouchdb.min.js';
  const NAME = 'interview-prep';

  let db = null;
  let mem = new Map();
  let ready = false;
  let readyPromise = null;

  function loadScript() {
    return new Promise((resolve, reject) => {
      if (window.PouchDB) { resolve(); return; }
      const s = document.createElement('script');
      s.src = CDN;
      s.onload = () => (window.PouchDB ? resolve() : reject(new Error('PouchDB did not start.')));
      s.onerror = () => reject(new Error('Could not load the document database (PouchDB) — check your internet connection.'));
      document.head.appendChild(s);
    });
  }

  /* space: '' or a suffix, so that each account has its own database in this browser */
  async function init(space = '') {
    if (readyPromise) return readyPromise;
    readyPromise = (async () => {
      await loadScript();
      db = new window.PouchDB(NAME + space);
      const res = await db.allDocs({ include_docs: true });
      mem = new Map(res.rows.map((r) => [r.id, r.doc]));
      ready = true;
      return true;
    })();
    return readyPromise;
  }

  function isReady() { return ready; }

  function get(id) { return mem.get(id) || null; }

  async function put(doc) {
    if (!doc || !doc._id) throw new Error('A document needs an _id.');
    const existing = mem.get(doc._id);
    if (existing && existing._rev && !doc._rev) doc._rev = existing._rev;
    try {
      const res = await db.put(doc);
      doc._rev = res.rev;
    } catch (e) {
      if (e && e.status === 409) {
        const cur = await db.get(doc._id);
        doc._rev = cur._rev;
        const res = await db.put(doc);
        doc._rev = res.rev;
      } else {
        throw e;
      }
    }
    mem.set(doc._id, doc);
    return doc;
  }

  async function remove(id) {
    const d = mem.get(id);
    if (!d) return;
    try { await db.remove(d); } catch (e) { /* already gone */ }
    mem.delete(id);
  }

  function all(prefix) {
    const out = [];
    mem.forEach((d) => { if (!prefix || String(d._id).startsWith(prefix)) out.push(d); });
    return out;
  }

  async function wipe() {
    const ids = Array.from(mem.keys());
    for (const id of ids) await remove(id);
    mem = new Map();
  }

  function kvGet(key, fallback) {
    const d = mem.get(key);
    if (!d) return fallback;
    try { return JSON.parse(JSON.stringify(d.data)); } catch (e) { return fallback; }
  }

  function kvSet(key, value) {
    return put({ _id: key, data: value });
  }

  async function exportFile() {
    const docs = Array.from(mem.values()).map((d) => Object.assign({}, d));
    const blob = new Blob([JSON.stringify(docs, null, 1)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'interview-prep-docs.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  async function importDocs(docs) {
    if (!Array.isArray(docs)) throw new Error('That is not an Interview Prep database file.');
    for (const raw of docs) {
      if (!raw || !raw._id) continue;
      const doc = Object.assign({}, raw);
      delete doc._rev;
      if (mem.has(doc._id)) doc._rev = mem.get(doc._id)._rev;
      await put(doc);
    }
  }

  async function importFile(file) {
    const text = await file.text();
    await importDocs(JSON.parse(text));
  }

  function exportDocs() {
    return Array.from(mem.values()).map((d) => JSON.parse(JSON.stringify(d)));
  }

  return { init, isReady, get, put, remove, all, wipe, kvGet, kvSet, exportFile, importDocs, importFile, exportDocs };
})();
