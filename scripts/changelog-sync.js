'use strict';

const { applyEdits } = require('../src/main/services/changelog');
const { apiBase } = require('../remote/launcher.json');

const API = `https://api.github.com/repos/${process.env.GITHUB_REPOSITORY}/releases`;
const headers = {
  Accept: 'application/vnd.github+json',
  Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
  'Content-Type': 'application/json',
  'User-Agent': 'viciont-changelog',
};

async function getJson(url, opts) {
  const res = await fetch(url, { ...opts, signal: AbortSignal.timeout(20000) });
  if (!res.ok) throw new Error(`${opts?.method || 'GET'} ${url}: HTTP ${res.status}`);
  return res.json();
}

async function main() {
  const { edits } = await getJson(`${apiBase.replace(/\/+$/, '')}/v1/changelog`).catch((e) => {
    if (/HTTP 404$/.test(e.message)) return { edits: [] };
    throw e;
  });
  if (!edits.length) { console.log('No hay cambios del changelog.'); return; }
  const releases = (await getJson(`${API}?per_page=100`, { headers })).filter((r) => !r.draft);
  const list = releases.map((r) => ({ tag: r.tag_name, body: String(r.body || '').replace(/\r\n?/g, '\n').trimEnd() }));
  for (const [i, r] of applyEdits(list, edits).entries()) {
    if (r.body === list[i].body) continue;
    await getJson(`${API}/${releases[i].id}`, { method: 'PATCH', headers, body: JSON.stringify({ body: r.body }) });
    console.log(`Changelog de ${r.tag} actualizado.`);
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
