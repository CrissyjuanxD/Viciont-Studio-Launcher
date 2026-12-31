'use strict';

const crypto = require('node:crypto');
const { request, getText } = require('../util/net');
const { readJson, writeJsonAtomic } = require('../util/fsx');

const RELEASES = 'https://api.github.com/repos/CrissyjuanxD/Viciont-Studio-Launcher/releases?per_page=30';
const NOTES = 'https://raw.githubusercontent.com/CrissyjuanxD/Viciont-Studio-Launcher/main/remote/changelog.md';
const HIDDEN = '<!-- oculta -->';
const CACHE = 2;
const TAG_RE = /^v\d+\.\d+\.\d+$/;
const BODY_MAX = 20000;
const TTL = 10 * 60 * 1000;

const clean = (s) => String(s || '').replace(/\r\n?/g, '\n').trimEnd();
const hashBody = (s) => crypto.createHash('sha256').update(clean(s)).digest('hex');
const parts = (tag) => tag.slice(1).split('.').map(Number);
const newest = (a, b) => {
  const x = parts(a.tag);
  const y = parts(b.tag);
  return y[0] - x[0] || y[1] - x[1] || y[2] - x[2];
};

function parseNotes(md) {
  const out = {};
  const parts = clean(md).split(/^# v?(\d+\.\d+\.\d+)[ \t]*$/m);
  for (let i = 1; i < parts.length; i += 2) out[`v${parts[i]}`] = parts[i + 1].trim() || HIDDEN;
  return out;
}

const baseOf = (r, notes) => (Object.hasOwn(notes || {}, r.tag) ? notes[r.tag] : r.body);

function applyEdits(releases, edits, notes = {}) {
  const byTag = new Map((edits || []).map((e) => [e.tag, e]));
  return releases.map((r) => {
    const e = byTag.get(r.tag);
    const base = baseOf(r, notes);
    const own = e && Array.isArray(e.bases) && e.bases.includes(hashBody(base));
    const body = own ? clean(e.body) : base;
    const hidden = body === HIDDEN;
    return { tag: r.tag, version: r.tag.slice(1), at: r.at, hidden, body: hidden ? (base === HIDDEN ? r.body : base) : body };
  });
}

class Changelog {
  constructor({ backend, log, file }) {
    this.backend = backend;
    this.log = log;
    this.file = file;
    this.data = null;
    this.flight = null;
  }

  list({ fresh = false } = {}) {
    this.flight ??= this.load(fresh).finally(() => { this.flight = null; });
    return this.flight;
  }

  async load(fresh) {
    this.data ??= await readJson(this.file, null);
    if (this.data?.v !== CACHE) this.data = { v: CACHE, at: 0, etag: null, releases: [], notes: {}, edits: [] };
    const d = this.data;
    if (!fresh && d.releases.length && Date.now() - d.at < TTL) return this.view();
    const [gh, md, ed] = await Promise.allSettled([this.fetchReleases(d), this.fetchNotes(), this.fetchEdits()]);
    if (gh.status === 'rejected') {
      this.log.warn('No se pudo leer el changelog de GitHub:', gh.reason?.message);
      if (!d.releases.length) throw new Error('No se pudo cargar el changelog. Revisa tu conexión y vuelve a intentarlo.');
    } else {
      Object.assign(d, gh.value, { at: Date.now() });
    }
    if (md.status === 'fulfilled') d.notes = md.value;
    if (ed.status === 'fulfilled') d.edits = ed.value;
    await writeJsonAtomic(this.file, d).catch(() => {});
    return this.view(gh.status === 'rejected');
  }

  view(stale = false) {
    return { releases: applyEdits(this.data.releases, this.data.edits, this.data.notes), stale };
  }

  async fetchReleases(d) {
    const res = await request(RELEASES, {
      headers: { Accept: 'application/vnd.github+json', ...(d.etag && d.releases.length ? { 'If-None-Match': d.etag } : {}) },
      ok: [304], timeout: 10000, retries: 1,
    });
    if (res.status === 304) return {};
    const releases = (Array.isArray(res.data) ? res.data : [])
      .filter((r) => r && !r.draft && !r.prerelease && TAG_RE.test(r.tag_name || ''))
      .map((r) => ({ tag: r.tag_name, at: Date.parse(r.published_at || r.created_at) || 0, body: clean(r.body).slice(0, BODY_MAX) }))
      .sort(newest);
    if (!releases.length) throw new Error('GitHub no devolvió ninguna versión');
    return { etag: res.headers.get('etag'), releases };
  }

  async fetchNotes() {
    return parseNotes(await getText(`${NOTES}?t=${Math.floor(Date.now() / 60000)}`, { timeout: 8000, retries: 1 }));
  }

  async fetchEdits() {
    if (!this.backend.configured()) return [];
    const r = await this.backend.call('/v1/changelog', { timeout: 10000, retries: 1 }).catch((e) => {
      if (e.status === 404) return { edits: [] };
      throw e;
    });
    return (Array.isArray(r?.edits) ? r.edits : []).filter((e) => TAG_RE.test(e?.tag || '') && typeof e.body === 'string');
  }

  async edit(tag, body, hidden) {
    await this.list({ fresh: true });
    const r = this.data.releases.find((x) => x.tag === tag);
    if (!r) throw new Error('Esa versión ya no está entre las últimas.');
    const text = hidden ? HIDDEN : clean(body);
    if (!text) throw new Error('El changelog no puede quedar vacío.');
    if (text.length > BODY_MAX) throw new Error('El changelog es demasiado largo.');
    return { tag, body: text, base: hashBody(baseOf(r, this.data.notes)) };
  }
}

module.exports = { Changelog, applyEdits, parseNotes, hashBody };
