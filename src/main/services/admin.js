'use strict';

const path = require('node:path');
const fs = require('node:fs');
const fsp = fs.promises;
const crypto = require('node:crypto');
const { EventEmitter } = require('node:events');
const { shell } = require('electron');
const { readJson, writeJsonAtomic, exists, statOrNull, hashFile, hashBuffer, ensureDir, normalizeRel, safeJoin, rmrf, listFiles, linkOrCopy, renameRetry } = require('../util/fsx');
const { pool, downloadAll } = require('../util/downloader');
const { getText, getBuffer } = require('../util/net');
const { TaskProgress } = require('../util/progress');
const { send, readSlice } = require('../util/upload');
const { openZip } = require('../util/zip');
const kv = require('../util/kvfile');
const { readSecure, writeSecure } = require('../core/secure');
const { configFile } = require('../core/paths');
const { NICK_RE } = require('../auth/offline');
const modrinth = require('./modrinth');
const modrinthApp = require('./modrinthApp');
const { LOADERS } = require('../game/loaders');
const { PACK_RE, isZipPack, packFiles, packId, writeZip } = require('../util/rpack');

const ID_RE = /^[a-z0-9][a-z0-9-]{1,47}$/;
const KEY_FILE = configFile('admin.dat');
const SINGLE_MAX = 64 * 1024 * 1024;
const PART = 48 * 1024 * 1024;
const MIN_API = 3;
const BATCH_API = 5;
const SYNC_API = 7;
const STORAGE_API = 9;
const DISCORD_API = 11;
const ACCESS_API = 12;
const PLAYERS_API = 13;
const RP_API = 15;
const PACKS_API = 16;
const REMOTE_API = 17;
const CHANGELOG_API = 19;
const MAX_SERVER_PACKS = 8;
const ACCESS_KEYS = ['allow', 'deny', 'discord'];
const ACCESS_RULES = { allow: ['add', 'remove'], discord: ['add', 'remove'], deny: ['remove', 'add'] };
const BATCH_FILE_MAX = 4 * 1024 * 1024;
const BATCH_BYTES = 16 * 1024 * 1024;
const BATCH_COUNT = 300;
const DIFF_MAX = 2 * 1024 * 1024;
const CAND_TTL = 60 * 1000;
const UPDATE_TTL = 15 * 60 * 1000;
const UPDATE_DIRS = { mods: 'mod', resourcepacks: 'resourcepack', shaderpacks: 'shader', datapacks: 'datapack' };
const TYPE_LOADERS = { resourcepack: ['minecraft'], shader: ['iris', 'optifine', 'canvas', 'vanilla'], datapack: ['datapack'] };
const TIERS = { release: ['release'], beta: ['release', 'beta'], alpha: null };
const brief = (v) => ({ id: v.id, number: v.number, type: v.type, date: v.date });
const BINARY_EXT = /\.(jar|zip|rar|7z|gz|png|jpe?g|gif|webp|bmp|ico|ogg|mp3|wav|mp4|webm|mov|avi|dat|dat_old|nbt|mca|mcr|class|exe|dll|so|ttf|otf|woff2?|pdf|bin|db|sqlite)$/i;
const TYPE_DIRS = { mod: 'mods', resourcepack: 'resourcepacks', shader: 'shaderpacks', datapack: 'datapacks' };
const MERGE_FILES = new Set(['options.txt', 'optionsof.txt', 'optionsshaders.txt']);
const ONCE_FILES = new Set(['servers.dat']);
const UUID_RE = /^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/i;
const MEDIA_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'video/mp4': 'mp4', 'video/webm': 'webm' };
const MEDIA_KINDS = ['icon', 'background', 'banner'];
const MEDIA_LABELS = { icon: 'Icono', background: 'Fondo', banner: 'Banner' };
const PROTECTABLE = ['mods', 'config', 'resourcepacks'];

const SKIP_TOP = new Set(['logs', 'crash-reports', 'screenshots', '.cache', 'cache', 'local', 'downloads', 'backups', '.vsl',
  'customskinloader', '.fabric', '.mixin.out', 'essential', 'usercache.json', 'usernamecache.json', 'launcher_profiles.json',
  'command_history.txt', 'patchouli_books', 'modernfix', '.curseclient', 'minecraftinstance.json', 'mmc-pack.json',
  'instance.cfg', 'profile.json', 'natives', 'libraries', 'versions', 'assets', 'icon.png', '.optifine', 'realms_persistence.json']);
const SUGGESTED = new Set(['mods', 'config', 'defaultconfigs', 'kubejs', 'resourcepacks', 'shaderpacks', 'scripts', 'global_packs',
  'datapacks', 'options.txt', 'optionsof.txt', 'optionsshaders.txt', 'servers.dat', 'fancymenu_data', 'customization', 'paxi',
  'openloader', 'resources', 'emotes']);
const IGNORE_FILE_RE = /(^|\/)(desktop\.ini|thumbs\.db|\.ds_store)$|\.(log|tmp|part)$|(^|\/)\.git(\/|$)/i;
const isCslPath = (rel) => /^mods\/[^/]*customskinloader[^/]*\.jar(\.disabled)?$/i.test(rel);
const MOD_RE = /^mods\/[^/]+\.jar$/i;
const OFF_RE = /^mods\/[^/]+\.jar\.disabled$/i;
const OFF_EXT = '.disabled';
const onName = (rel) => rel.slice(0, -OFF_EXT.length);
const topOf = (rel) => String(rel).split('/')[0];
const NO_EDIT = 'No tienes el permiso «Editar y publicar»: puedes ver esta instancia, pero no cambiarla. Pídeselo a quien administra el panel web de Viciont Studios.';
const NO_CREATE = 'No tienes el permiso «Crear instancias». Pídeselo a quien administra el panel web de Viciont Studios.';
const NO_SYNC = 'Para cambiar los archivos de esta instancia necesitas el permiso «Sincronizar con su carpeta». Pídeselo a quien administra el panel web de Viciont Studios.';
const NO_VIEW = 'No tienes el permiso «Ver jugadores». Pídeselo a quien administra el panel web de Viciont Studios.';
const NO_ADD = 'No tienes el permiso «Añadir jugadores». Pídeselo a quien administra el panel web de Viciont Studios.';
const NO_REMOVE = 'No tienes el permiso «Retirar o eliminar jugadores». Pídeselo a quien administra el panel web de Viciont Studios.';
const MANY_PACKS = 'Para usar varios packs del servidor, primero actualiza el servidor (API 16): pega el código nuevo en Cloudflare y pulsa Deploy.';
const accessKey = (k, x) => (k === 'discord' ? String(x) : String(x).toLowerCase());

function err(message, code) { return Object.assign(new Error(message), { code }); }

function cleanMeta(m = {}, id) {
  const str = (v, n) => String(v ?? '').trim().slice(0, n);
  const lt = m.loader && LOADERS[m.loader.type] ? m.loader.type : 'vanilla';
  const loader = { type: lt, version: lt === 'vanilla' ? '' : str(m.loader?.version, 60) };
  const allow = [...new Set((Array.isArray(m.allow) ? m.allow : []).map((x) => str(x, 40)).filter((x) => NICK_RE.test(x) || UUID_RE.test(x)))].slice(0, 500);
  const serverPacks = serverPacksOf(m);
  return {
    id,
    name: str(m.name, 60) || id,
    summary: str(m.summary, 180),
    description: str(m.description, 5000),
    mc: str(m.mc, 40),
    loader,
    visibility: m.visibility === 'private' ? 'private' : 'public',
    listed: m.visibility === 'private' && Boolean(m.listed),
    allow,
    memory: { recommended: Math.min(32768, Math.max(0, Math.round(Number(m.memory?.recommended) || 0))) },
    server: str(m.server, 120),
    tags: (Array.isArray(m.tags) ? m.tags : []).map((t) => str(t, 24)).filter(Boolean).slice(0, 6),
    order: Math.max(-9999, Math.min(9999, Math.round(Number(m.order) || 0))),
    accent: /^#[0-9a-f]{6}$/i.test(m.accent || '') ? m.accent : '',
    changelog: str(m.changelog, 2000),
    showFolder: m.showFolder !== false,
    protect: [...new Set((Array.isArray(m.protect) ? m.protect : []).filter((x) => PROTECTABLE.includes(x)))].sort(),
    discord: [...new Set((Array.isArray(m.discord) ? m.discord : []).map((x) => String(x)).filter((x) => /^\d{17,20}$/.test(x)))].slice(0, 5),
    deny: [...new Set((Array.isArray(m.deny) ? m.deny : []).map((x) => str(x, 40)).filter((x) => NICK_RE.test(x)))].slice(0, 500),
    serverPack: serverPacks[0] || '',
    serverPacks,
  };
}

function serverPacksOf(m) {
  const out = [];
  for (const p of Array.isArray(m?.serverPacks) ? m.serverPacks : [m?.serverPack]) {
    const c = normalizeRel(p || '') || '';
    if (PACK_RE.test(c) && !out.some((x) => x.toLowerCase() === c.toLowerCase())) out.push(c);
  }
  return out.slice(0, MAX_SERVER_PACKS);
}
const rpsOf = (inst) => (Array.isArray(inst?.rps) ? inst.rps : inst?.rp ? [inst.rp] : []);

const mediaFrom = (inst) => ({
  icon: inst?.media?.icon ? { key: inst.media.icon } : null,
  background: inst?.media?.background ? { key: inst.media.background, type: inst.media.backgroundType } : null,
  banner: inst?.media?.banner ? { key: inst.media.banner } : null,
});

const defaultPolicy = (rel) => {
  const lower = rel.toLowerCase();
  if (MERGE_FILES.has(lower)) return 'merge';
  if (ONCE_FILES.has(lower)) return 'once';
  return 'always';
};

function inheritedPolicy(ws, rel) {
  const b = ws.base?.[rel]?.policy;
  if (b === 'once' && MERGE_FILES.has(rel.toLowerCase())) return 'merge';
  return b || defaultPolicy(rel);
}
const effPolicy = (ws, rel) => ws.policies?.[rel] || inheritedPolicy(ws, rel);

const sameFiles = (a, b) => {
  if (a.length !== b.length) return false;
  const m = new Map(b.map((f) => [f.path, String(f.sha1).toLowerCase()]));
  return a.every((f) => m.get(f.path) === String(f.sha1).toLowerCase());
};

const keyMap = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

function sortMerge(ws, rel, changed) {
  const now = new Map(changed.map((c) => [c.key, c.to]));
  const old = ws.localKeys?.[rel];
  const kept = {};
  if (Array.isArray(old)) {
    for (const k of old) if (now.has(k)) kept[k] = now.get(k);
  } else {
    for (const [k, v] of Object.entries(keyMap(old))) if (now.get(k) === v) kept[k] = v;
  }
  const picked = {};
  for (const [k, v] of Object.entries(keyMap(ws.mergePick?.[rel]))) if (now.get(k) === v) picked[k] = v;
  const pending = [];
  const hidden = [];
  for (const c of changed) {
    if (picked[c.key] === c.to) pending.push({ ...c, confirmed: true });
    else if (kept[c.key] === c.to) hidden.push(c);
    else pending.push({ ...c, confirmed: false });
  }
  return { kept, picked, pending, hidden };
}

function storeMerge(ws, rel, kept, picked) {
  ws.localKeys = { ...keyMap(ws.localKeys) };
  ws.mergePick = { ...keyMap(ws.mergePick) };
  if (Object.keys(kept).length) ws.localKeys[rel] = kept; else delete ws.localKeys[rel];
  if (Object.keys(picked).length) ws.mergePick[rel] = picked; else delete ws.mergePick[rel];
}

function newWs(owner, baseVersion, base) {
  const include = new Set(SUGGESTED);
  for (const rel of Object.keys(base)) include.add(topOf(rel));
  return { owner: owner || null, baseVersion, base, include: [...include], policies: {}, known: {}, localKeys: {}, hash: {}, syncedAt: Date.now() };
}

class Admin extends EventEmitter {
  constructor({ getDirs, backend, accounts, instances, log }) {
    super();
    this.getDirs = getDirs;
    this.backend = backend;
    this.accounts = accounts;
    this.instances = instances;
    this.log = log;
    this.saved = {};
    this.sessions = new Map();
    this.tasks = new Map();
    this.grants = new Map();
    this.pub = new Map();
    this.manifests = new Map();
    this.pubSyncs = new Map();
    this.metaLocks = new Map();
    this.apiOk = 0;
  }

  withMeta(id, fn) {
    const run = (this.metaLocks.get(id) || Promise.resolve()).then(fn);
    const tail = run.catch(() => {});
    this.metaLocks.set(id, tail);
    tail.then(() => { if (this.metaLocks.get(id) === tail) this.metaLocks.delete(id); });
    return run;
  }

  load() {
    const d = readSecure(KEY_FILE, null);
    if (d?.keys && typeof d.keys === 'object') this.saved = d.keys;
  }

  saveKeys() {
    if (Object.keys(this.saved).length) writeSecure(KEY_FILE, { keys: this.saved });
    else fsp.rm(KEY_FILE, { force: true }).catch(() => {});
  }

  forget(uuid) {
    this.sessions.delete(uuid);
    if (this.saved[uuid]) { delete this.saved[uuid]; this.saveKeys(); }
  }

  current() {
    const acc = this.accounts.active();
    return acc ? this.sessions.get(acc.uuid) || null : null;
  }

  unlocked() { return Boolean(this.current()); }

  can(perm) { return Boolean(this.current()?.perms?.includes(perm)); }

  quickStatus() {
    const s = this.current();
    return { unlocked: Boolean(s), perms: s?.perms || [] };
  }

  async status({ fresh = false } = {}) {
    const acc = this.accounts.active();
    const base = { configured: this.backend.configured(), server: this.backend.base() || null, nick: acc?.name || null, access: false, unlocked: false, perms: [] };
    if (!acc || !base.configured) return base;
    let me;
    try { me = await this.accounts.me({ fresh }); } catch (e) {
      const s = this.sessions.get(acc.uuid);
      return { ...base, error: e.message, access: Boolean(s), unlocked: Boolean(s), perms: s?.perms || [] };
    }
    if (!me?.admin) {
      this.forget(acc.uuid);
      return base;
    }
    let s = this.sessions.get(acc.uuid);
    if (s && fresh && Array.isArray(me.admin.perms)) {
      s.perms = me.admin.perms;
      if (me.admin.scope !== undefined) s.scope = me.admin.scope;
    }
    if (!s && this.saved[acc.uuid]) {
      try { s = await this.verify(acc, this.saved[acc.uuid]); } catch (e) {
        if (e.code === 'EBADKEY' || e.code === 'ENOACCESS') this.forget(acc.uuid);
      }
    }
    return {
      ...base, access: true, hasKey: Boolean(me.admin.hasKey), unlocked: Boolean(s), remembered: Boolean(this.saved[acc.uuid]),
      perms: s?.perms || me.admin.perms || [], scope: s?.scope ?? me.admin.scope,
    };
  }

  async verify(acc, key) {
    const r = await this.request(acc, key, '/v1/admin/ping', { timeout: 12000, retries: 0 });
    const s = { key, nick: r.nick, perms: Array.isArray(r.perms) ? r.perms : [], scope: r.scope };
    this.sessions.set(acc.uuid, s);
    this.applySyncs(r.syncs).catch((e) => this.log.warn('No se pudieron revisar las sincronizaciones:', e.message));
    return s;
  }

  async applySyncs(list) {
    const revoked = [];
    for (const s of Array.isArray(list) ? list : []) {
      if (!s?.revokedAt || !ID_RE.test(String(s.instance || ''))) continue;
      const st = await this.instances.readState(s.instance).catch(() => null);
      if (!st?.workspace?.baseVersion) continue;
      await this.dropWs(s.instance);
      revoked.push({ id: s.instance, name: st.summary?.name || s.instance, by: s.revokedBy || null });
      this.log.warn(`Sincronización revocada desde el panel: ${s.instance}${s.revokedBy ? ` (por ${s.revokedBy})` : ''}`);
    }
    if (revoked.length) this.emit('sync-revoked', revoked);
    return revoked;
  }

  async dropWs(id) {
    const st = await this.instances.readState(id);
    if (!st?.workspace) return false;
    const { workspace, ...rest } = st;
    const files = Object.fromEntries(Object.entries(rest.files || {}).filter(([, r]) => r.managedBy === 'launcher'));
    for (const [rel, b] of Object.entries(workspace.base || {})) files[rel] = { sha1: String(b.sha1).toLowerCase(), size: b.size || 0, mtime: 0, policy: b.policy || 'always', loc: 'g' };
    await this.instances.writeState(id, { ...rest, files, installedVersion: workspace.baseVersion });
    this.instances.emitChange(id);
    return true;
  }

  async unlock(key, remember) {
    const acc = this.accounts.active();
    if (!acc) throw err('Inicia sesión primero.', 'ELOCKED');
    const k = String(key || '').trim().toUpperCase();
    if (!/^VSL-[0-9A-Z]{5}(-[0-9A-Z]{5}){4}$/.test(k)) throw err('Esa no es una clave válida. Tiene la forma VSL-XXXXX-XXXXX-XXXXX-XXXXX-XXXXX.', 'EBADKEY');
    await this.verify(acc, k);
    if (remember) this.saved[acc.uuid] = k; else delete this.saved[acc.uuid];
    this.saveKeys();
    this.log.info(`Modo administrador activado (${acc.name})`);
    return this.status();
  }

  async lock() {
    const acc = this.accounts.active();
    if (acc) this.forget(acc.uuid);
    return { unlocked: false };
  }

  async headers(acc, key) {
    const token = await this.accounts.session(acc);
    if (!token) throw err('No se pudo conectar con el servidor de Viciont Studios.', 'ENOBACKEND');
    return { Authorization: `Bearer ${token}`, 'X-Admin-Key': key };
  }

  async request(acc, key, pathname, opts = {}) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await this.backend.call(pathname, { ...opts, headers: { ...(opts.headers || {}), ...(await this.headers(acc, key)) } });
      } catch (e) {
        if (e.status === 401 && e.code === 'unauthorized' && attempt === 0) { this.accounts.invalidateSession(acc); continue; }
        if (e.status === 401 && e.code === 'bad_key') throw err('La clave de administrador no es correcta.', 'EBADKEY');
        if (e.status === 403 && (e.code === 'not_admin' || e.code === 'wrong_account')) throw err(e.message, 'ENOACCESS');
        if (e.status === 429) throw err(e.message, 'ETOOMANY');
        throw e;
      }
    }
  }

  async call(pathname, opts = {}) {
    const acc = this.accounts.active();
    const s = acc && this.sessions.get(acc.uuid);
    if (!s) throw err('Activa el modo administrador para continuar.', 'ELOCKED');
    try {
      return await this.request(acc, s.key, pathname, opts);
    } catch (e) {
      if (e.code === 'EBADKEY' || e.code === 'ENOACCESS') {
        this.forget(acc.uuid);
        this.emit('locked');
      }
      throw e;
    }
  }

  async serverVersion({ fresh = false } = {}) {
    if (!fresh && this.apiVer && Date.now() - this.apiOk < 10 * 60 * 1000) return this.apiVer;
    const h = await this.backend.call('/v1/health', { timeout: 10000, retries: 1 });
    this.apiVer = Number(h?.version) || 0;
    this.apiOk = Date.now();
    return this.apiVer;
  }

  async ensureServer() {
    if (!((await this.serverVersion()) >= MIN_API)) {
      throw err('El servidor de Viciont Studios necesita actualizarse para esta versión del launcher: pega el código nuevo del servidor en Cloudflare y pulsa Deploy.', 'EOLDSERVER');
    }
  }

  async mustEdit(id) {
    if (!ID_RE.test(String(id || ''))) throw err('Identificador no válido', 'EBADID');
    let inst = this.pub.get(id);
    if (inst === undefined) inst = (await this.fetchPublished(id).catch(() => null))?.instance || null;
    if (inst?.version ? !this.can('edit') : !this.can('create')) throw err(inst?.version ? NO_EDIT : NO_CREATE, 'ENOPERM');
  }

  async accessMay() {
    if ((await this.serverVersion().catch(() => this.apiVer || 0)) < PLAYERS_API) {
      const e = this.can('edit');
      return { view: true, add: e, remove: e };
    }
    const add = this.can('access_add');
    const remove = this.can('access_remove');
    return { view: add || remove || this.can('access_view'), add, remove };
  }

  async mustAccess(id, patch) {
    if (!ID_RE.test(String(id || ''))) throw err('Identificador no válido', 'EBADID');
    const { d, inst } = await this.metaDraft(id);
    if (!inst?.version) {
      if (!this.can('create')) throw err(NO_CREATE, 'ENOPERM');
      return;
    }
    const may = await this.accessMay();
    if (!may.view) throw err(NO_VIEW, 'ENOPERM');
    for (const k of ACCESS_KEYS) {
      if (!Array.isArray(patch?.[k])) continue;
      const old = new Set((d.meta[k] || []).map((x) => accessKey(k, x)));
      const next = new Set(patch[k].map((x) => accessKey(k, x)));
      const [addPerm, removePerm] = ACCESS_RULES[k];
      if (!may[addPerm] && [...next].some((x) => !old.has(x))) throw err(addPerm === 'add' ? NO_ADD : NO_REMOVE, 'ENOPERM');
      if (!may[removePerm] && [...old].some((x) => !next.has(x))) throw err(removePerm === 'add' ? NO_ADD : NO_REMOVE, 'ENOPERM');
    }
  }

  grant(p) {
    if (typeof p !== 'string' || !path.isAbsolute(p)) return;
    this.grants.set(path.resolve(p).toLowerCase(), Date.now());
    if (this.grants.size > 5000) this.grants.delete(this.grants.keys().next().value);
  }

  granted(p) {
    if (typeof p !== 'string' || !path.isAbsolute(p)) return false;
    const t = this.grants.get(path.resolve(p).toLowerCase());
    return Boolean(t && Date.now() - t < 30 * 60 * 1000);
  }

  dirs() {
    const d = this.getDirs().admin;
    return { root: d, drafts: path.join(d, 'drafts'), media: path.join(d, 'media'), imports: path.join(d, 'imports') };
  }

  draftFile(id) {
    if (!ID_RE.test(id)) throw err('Identificador no válido: usa minúsculas, números y guiones (2-48 caracteres).', 'EBADID');
    return path.join(this.dirs().drafts, `${id}.json`);
  }

  async readDraft(id) { return readJson(this.draftFile(id)); }

  async writeDraft(d) {
    const out = { id: d.id, meta: d.meta, media: d.media || { icon: null, background: null }, updatedAt: Date.now() };
    if (Array.isArray(d.files)) out.files = d.files;
    await writeJsonAtomic(this.draftFile(d.id), out);
  }

  async fetchPublished(id) {
    const r = await this.call(`/v1/admin/instances/${id}`, { ok: [404] });
    const inst = r?.instance?.version ? r.instance : null;
    this.pub.set(id, inst);
    this.pubSyncs.set(id, r?.sync || null);
    if (inst && Array.isArray(r.manifest?.files)) this.manifests.set(id, { version: inst.version, files: r.manifest.files });
    else this.manifests.delete(id);
    return inst ? r : null;
  }

  async metaDraft(id) {
    const local = await this.readDraft(id);
    let inst = this.pub.get(id);
    if (inst === undefined) inst = (await this.fetchPublished(id).catch(() => null))?.instance || null;
    if (local) {
      const d = { id, meta: cleanMeta(local.meta, id), media: local.media || { icon: null, background: null } };
      if (Array.isArray(local.files)) d.files = local.files;
      return { d, inst };
    }
    if (!inst) throw err('No se encontró la instancia. Vuelve a abrirla.', 'ENODRAFT');
    return { d: { id, meta: cleanMeta(inst, id), media: mediaFrom(inst) }, inst };
  }

  metaDirty(d, inst) {
    if (!inst?.version) return true;
    if (JSON.stringify(cleanMeta(d.meta, d.id)) !== JSON.stringify(cleanMeta(inst, d.id))) return true;
    const pub = mediaFrom(inst);
    return MEDIA_KINDS.some((k) => d.media?.[k]?.local || (d.media?.[k]?.key || null) !== (pub[k]?.key || null));
  }

  metaChanges(d, inst) {
    if (!inst?.version) return [];
    const a = cleanMeta(inst, d.id);
    const b = cleanMeta(d.meta, d.id);
    const LABEL = {
      name: 'Nombre', summary: 'Resumen', description: 'Descripción', mc: 'Versión de Minecraft', loader: 'Cargador',
      visibility: 'Visibilidad', listed: 'Privada visible', allow: 'Nicks con permiso', memory: 'RAM recomendada', server: 'Servidor', tags: 'Etiquetas',
      order: 'Orden en la lista', accent: 'Color', changelog: 'Novedades', showFolder: 'Botón «Carpeta»', protect: 'Carpetas ocultas',
      discord: 'Acceso con Discord', deny: 'Nicks retirados', serverPacks: 'Packs del servidor',
    };
    const short = (v) => { const s = String(v ?? '').replace(/\s+/g, ' ').trim(); return s.length > 160 ? `${s.slice(0, 160)}…` : (s || '—'); };
    const fmt = (k, v) => {
      if (k === 'loader') return v.type === 'vanilla' ? 'Vanilla' : `${LOADERS[v.type]?.name || v.type} ${v.version}`;
      if (k === 'visibility') return v === 'private' ? 'Privada' : 'Pública';
      if (k === 'allow') return `${v.length} nick(s)`;
      if (k === 'memory') return v.recommended ? `${v.recommended} MB` : 'sin recomendar';
      if (k === 'tags') return v.join(', ') || '—';
      if (k === 'showFolder' || k === 'listed') return v ? 'Sí' : 'No';
      if (k === 'protect') return v.length ? v.join(', ') : 'ninguna';
      if (k === 'discord') return v.length ? `${v.length} canal(es)` : 'desactivado';
      if (k === 'deny') return `${v.length} nick(s)`;
      if (k === 'serverPacks') return v.length ? v.map((p) => p.split('/').pop()).join(', ') : 'ninguno';
      return short(v);
    };
    const out = [];
    for (const k of Object.keys(LABEL)) {
      if (JSON.stringify(a[k]) === JSON.stringify(b[k])) continue;
      const c = { key: k, label: LABEL[k], from: fmt(k, a[k]), to: fmt(k, b[k]) };
      if (k === 'allow' || k === 'deny') {
        const A = new Set(a[k]);
        const B = new Set(b[k]);
        c.added = b[k].filter((n) => !A.has(n)).slice(0, 50);
        c.removed = a[k].filter((n) => !B.has(n)).slice(0, 50);
      }
      out.push(c);
    }
    const pub = mediaFrom(inst);
    for (const k of MEDIA_KINDS) {
      const m = d.media?.[k];
      if (m?.local || (m?.key || null) !== (pub[k]?.key || null)) out.push({ key: k, label: MEDIA_LABELS[k], from: pub[k] ? 'el publicado' : 'sin imagen', to: m ? 'uno nuevo' : 'sin imagen' });
    }
    return out;
  }

  async persistMeta(d, inst) {
    if (Array.isArray(d.files) || this.metaDirty(d, inst)) await this.writeDraft(d);
    else await fsp.rm(this.draftFile(d.id), { force: true });
  }

  async view(id, d, inst, { legacy = false, ws = true } = {}) {
    return {
      id,
      meta: d.meta,
      media: d.media || { icon: null, background: null },
      baseVersion: inst?.version || 0,
      published: Boolean(inst?.version),
      dirtyMeta: this.metaDirty(d, inst),
      metaChanges: this.metaChanges(d, inst),
      apiVersion: await this.serverVersion().catch(() => this.apiVer || 0),
      accessHidden: Boolean(inst?.accessHidden),
      serverPackInfo: rpsOf(inst)[0] || null,
      serverPacksInfo: rpsOf(inst),
      plugin: Boolean(inst?.plugin),
      legacy: legacy || Array.isArray(d.files),
      ...(ws ? { workspace: await (ws === true ? this.wsStatus(id) : ws).catch((e) => ({ synced: false, error: e.message })) } : {}),
    };
  }

  async list() {
    const out = { published: [], drafts: [] };
    try {
      const r = await this.call('/v1/admin/instances');
      out.published = r.instances || [];
      for (const p of out.published) this.pub.set(p.id, p.version ? p : null);
      await this.applySyncs(r.syncs).catch(() => []);
    } catch (e) {
      out.error = e.message;
    }
    const drafts = new Map();
    try {
      for (const f of await fsp.readdir(this.dirs().drafts)) {
        if (!f.endsWith('.json')) continue;
        const d = await readJson(path.join(this.dirs().drafts, f));
        if (d?.id && ID_RE.test(d.id)) drafts.set(d.id, d);
      }
    } catch {}
    const pubIds = new Set(out.published.map((p) => p.id));
    await pool(out.published, 4, async (p) => {
      const d = drafts.get(p.id);
      const ws = await this.quickWs(p.id);
      const dirtyMeta = d ? Array.isArray(d.files) || this.metaDirty({ id: p.id, meta: d.meta, media: d.media }, p) : false;
      p.local = { synced: ws.synced, changes: ws.changes, behind: ws.synced && p.version > ws.baseVersion, dirtyMeta };
    });
    const fresh = [...drafts].filter(([id]) => !pubIds.has(id));
    const local = new Map();
    await pool(fresh, 4, async ([id]) => { local.set(id, await this.quickWs(id)); });
    for (const [id, d] of fresh) {
      const ws = local.get(id);
      out.drafts.push({ id, name: d.meta?.name, updatedAt: d.updatedAt, isNew: true, local: { synced: ws.synced, changes: ws.changes } });
    }
    return out;
  }

  async create({ id, name, mc, loader }) {
    await this.status({ fresh: true }).catch(() => null);
    if (!this.can('create')) throw err(NO_CREATE, 'ENOPERM');
    const clean = String(id || '').trim().toLowerCase();
    if (!ID_RE.test(clean)) throw err('Identificador no válido: usa minúsculas, números y guiones (2-48 caracteres).', 'EBADID');
    if (await exists(this.draftFile(clean))) throw err('Ya tienes una instancia nueva con ese identificador.', 'EEXISTS');
    if (await exists(this.instances.stateFile(clean))) throw err('Ya hay una instancia con ese identificador en este PC.', 'EEXISTS');
    try {
      const r = await this.call(`/v1/admin/instances/${clean}`, { ok: [404] });
      if (r?.instance) throw err('Ya existe una instancia publicada con ese identificador.', 'EEXISTS');
    } catch (e) {
      if (e.code === 'EEXISTS') throw e;
    }
    const d = { id: clean, meta: cleanMeta({ name, mc, loader, visibility: 'private' }, clean), media: { icon: null, background: null } };
    this.pub.set(clean, null);
    await this.writeDraft(d);
    await this.initEmptyWs(clean, d.meta);
    return this.view(clean, d, null);
  }

  async open(id) {
    if (!ID_RE.test(id)) throw err('Identificador no válido', 'EBADID');
    const local = await this.readDraft(id);
    const status = () => this.wsStatus(id).catch((e) => ({ synced: false, error: e.message }));
    let wsP = (await this.instances.readState(id))?.workspace ? status() : null;
    let pub = null;
    try { pub = await this.fetchPublished(id); } catch (e) { if (!local) throw e; }
    wsP ??= status();
    const inst = pub?.instance || null;
    if (!local && !inst) throw err('No se encontró la instancia.', 'ENOTFOUND');
    const d = local
      ? { id, meta: cleanMeta(local.meta, id), media: local.media || { icon: null, background: null }, ...(Array.isArray(local.files) ? { files: local.files } : {}) }
      : { id, meta: cleanMeta(inst, id), media: mediaFrom(inst) };
    if (Array.isArray(d.files) && (!d.files.length || (inst && sameFiles(d.files, pub.manifest?.files || [])))) {
      delete d.files;
      await this.persistMeta(d, inst);
    }
    if (pub?.sync?.revokedAt) {
      await wsP;
      await this.applySyncs([pub.sync]).catch(() => []);
      wsP = status();
    }
    const v = await this.view(id, d, inst, { ws: wsP.then((w) => this.withRemote(id, w)) });
    const publishedFiles = v.workspace?.synced || v.workspace?.remote ? null : (pub?.manifest?.files || []).map((f) => ({
      path: f.path, size: f.size || 0, policy: f.policy || 'always', source: f.source === 'modrinth' ? 'modrinth' : 'local',
      title: f.title || null, icon: f.icon || null, versionName: f.versionName || null,
    }));
    return { ...v, sync: pub?.sync || null, publishedFiles };
  }

  async discard(id) {
    return this.withMeta(id, async () => {
      await fsp.rm(this.draftFile(id), { force: true });
      await rmrf(path.join(this.dirs().imports, id));
      return true;
    });
  }

  async saveMeta(id, patch) {
    return this.withMeta(id, async () => {
      const { d, inst } = await this.metaDraft(id);
      d.meta = cleanMeta({ ...d.meta, ...patch }, id);
      await this.persistMeta(d, inst);
      if (patch.mc || patch.loader) {
        const st = await this.instances.readState(id);
        if (st?.workspace) await this.instances.writeState(id, { ...st, mc: d.meta.mc, loader: d.meta.loader });
      }
      return this.view(id, d, inst, { ws: false });
    });
  }

  async saveAccess(id, patch) {
    return this.withMeta(id, async () => {
      const { d, inst } = await this.metaDraft(id);
      const access = {};
      for (const k of ACCESS_KEYS) if (Array.isArray(patch?.[k])) access[k] = patch[k];
      d.meta = cleanMeta({ ...d.meta, ...access }, id);
      let pub = inst;
      let error = null;
      const live = Boolean(inst?.version) && (await this.serverVersion().catch(() => this.apiVer || 0)) >= ACCESS_API;
      if (live) {
        try {
          const r = await this.call(`/v1/admin/instances/${id}/access`, { method: 'PUT', json: { allow: d.meta.allow, deny: d.meta.deny, discord: d.meta.discord }, timeout: 20000 });
          if (r?.instance?.version) { pub = r.instance; this.pub.set(id, pub); }
        } catch (e) {
          if (['ELOCKED', 'EBADKEY', 'ENOACCESS'].includes(e.code) || e.status === 403 || e.status === 404) throw e;
          error = e.message;
        }
      }
      await this.persistMeta(d, pub);
      return { ...(await this.view(id, d, pub, { ws: false })), access: { live, saved: live && !error, error } };
    });
  }

  async forgetNick(id, nick) {
    const name = String(nick || '').trim();
    if (!/^[A-Za-z0-9_]{3,16}$/.test(name)) throw err('Nick no válido');
    if ((await this.serverVersion().catch(() => this.apiVer || 0)) < PLAYERS_API) throw err('Para eliminar jugadores hay que actualizar el servidor de Viciont Studios (versión 13 o más nueva): pega el código nuevo en Cloudflare y pulsa Deploy.', 'EOLDSERVER');
    if (!(await this.accessMay()).remove) throw err(NO_REMOVE, 'ENOPERM');
    return this.withMeta(id, async () => {
      const r = await this.call(`/v1/admin/instances/${id}/access/forget`, { method: 'POST', json: { nick: name }, timeout: 20000 });
      if (r?.instance?.version) this.pub.set(id, r.instance);
      const { d, inst } = await this.metaDraft(id);
      const lower = name.toLowerCase();
      d.meta = cleanMeta({ ...d.meta, allow: d.meta.allow.filter((x) => x.toLowerCase() !== lower), deny: (d.meta.deny || []).filter((x) => x.toLowerCase() !== lower) }, id);
      await this.persistMeta(d, inst);
      return { ...(await this.view(id, d, inst, { ws: false })), messages: Number(r?.messages) || 0 };
    });
  }

  async setMedia(id, kind, { bytes, type }) {
    if (!MEDIA_KINDS.includes(kind)) throw err('Tipo de imagen no válido');
    const ext = MEDIA_EXT[type];
    if (!ext) throw err('Formato no admitido. Usa PNG, JPG, WEBP, GIF, MP4 o WEBM.');
    if (kind !== 'background' && /^video/.test(type)) throw err(`El ${kind === 'icon' ? 'icono' : 'banner'} debe ser una imagen o un GIF.`);
    const buf = Buffer.from(bytes);
    const max = /^video/.test(type) ? 80 : ext === 'gif' ? (kind === 'background' ? 50 : 15) : 8;
    if (buf.length > max * 1024 * 1024) throw err(`El archivo es demasiado grande (máximo ${max} MB).`);
    const name = `${crypto.createHash('sha256').update(buf).digest('hex')}.${ext}`;
    const file = path.join(this.dirs().media, name);
    await ensureDir(this.dirs().media);
    if (!(await exists(file))) await fsp.writeFile(file, buf);
    return this.withMeta(id, async () => {
      const { d, inst } = await this.metaDraft(id);
      d.media = d.media || {};
      d.media[kind] = { name, type, size: buf.length, local: true };
      await this.persistMeta(d, inst);
      return this.view(id, d, inst, { ws: false });
    });
  }

  async clearMedia(id, kind) {
    if (!MEDIA_KINDS.includes(kind)) throw err('Tipo de imagen no válido');
    return this.withMeta(id, async () => {
      const { d, inst } = await this.metaDraft(id);
      d.media = d.media || {};
      d.media[kind] = null;
      await this.persistMeta(d, inst);
      return this.view(id, d, inst, { ws: false });
    });
  }

  async mustWs(id) {
    const st = await this.instances.readState(id);
    if (!st?.workspace) throw err('Primero sincroniza esta instancia con tu PC.', 'ENOSYNC');
    return { st, dir: this.instances.gameDir(id) };
  }

  async ctx(id) {
    const st = await this.instances.readState(id);
    if (st?.workspace) {
      const ws = st.workspace;
      return { remote: false, st, ws, dir: this.instances.gameDir(id), scan: () => this.scanWs(id, st), save: () => this.saveWs(id, ws) };
    }
    const ws = await this.remoteWs(id);
    return { remote: true, st, ws, dir: this.remoteDir(id), scan: async () => this.scanRemote(id, ws), save: () => this.saveRemote(id, ws) };
  }

  async editCtx(id) {
    const c = await this.ctx(id);
    const why = c.remote ? await this.remoteLock(id) : '';
    if (why) throw err(why, 'ENOPERM');
    return c;
  }

  remoteDir(id) {
    if (!ID_RE.test(id)) throw err('Identificador no válido', 'EBADID');
    return path.join(this.dirs().root, 'remote', id);
  }

  remoteFile(id, sha1) { return path.join(this.remoteDir(id), 'files', sha1); }

  async readRemote(id) {
    const r = await readJson(path.join(this.remoteDir(id), 'draft.json'));
    return r && typeof r === 'object' ? r : null;
  }

  async dropRemoteDraft(id) { await rmrf(this.remoteDir(id)).catch(() => {}); }

  async remoteLock(id) {
    const sync = this.pubSyncs.get(id);
    if (sync?.revokedAt) return `${sync.revokedBy || 'Viciont Studios'} revocó desde el panel tu sincronización de esta instancia: ya no puedes cambiar sus archivos.`;
    if ((await this.serverVersion().catch(() => this.apiVer || 0)) < SYNC_API) return '';
    const creator = String(this.pub.get(id)?.createdBy || '').toLowerCase() === String(this.current()?.nick || '').toLowerCase();
    return sync || creator || this.can('sync') ? '' : NO_SYNC;
  }

  async remoteWs(id) {
    let m = this.manifests.get(id);
    if (!m || (this.pub.get(id)?.version || 0) > m.version) {
      await this.fetchPublished(id);
      m = this.manifests.get(id);
    }
    if (!m) throw err('Primero sincroniza esta instancia con tu PC.', 'ENOSYNC');
    const base = Object.fromEntries(m.files.map((f) => [f.path, { ...f }]));
    const saved = await this.readRemote(id);
    const ws = {
      remote: true, baseVersion: m.version, base, include: [], hash: {}, localKeys: {}, mergePick: {},
      policies: keyMap(saved?.policies), known: keyMap(saved?.known), files: keyMap(saved?.files), removed: Array.isArray(saved?.removed) ? saved.removed : [], off: keyMap(saved?.off),
      seen: keyMap(saved?.seen), conflicts: Array.isArray(saved?.conflicts) ? saved.conflicts : [],
    };
    if (saved && saved.baseVersion !== m.version) {
      const clash = new Set(ws.conflicts);
      for (const [rel, sha] of Object.entries(ws.seen)) {
        if ((base[rel]?.sha1 || null) !== sha && (ws.files[rel] ? ws.files[rel].sha1 !== base[rel]?.sha1 : ws.removed.includes(rel) && base[rel])) clash.add(rel);
        ws.seen[rel] = base[rel]?.sha1 || null;
      }
      ws.conflicts = [...clash];
      await this.saveRemote(id, ws);
    }
    return ws;
  }

  async saveRemote(id, ws) {
    for (const [rel, f] of Object.entries(ws.files)) if (ws.base[rel]?.sha1 === f.sha1) delete ws.files[rel];
    for (const [rel, p] of Object.entries(ws.policies)) if (p === (ws.base[rel]?.policy || defaultPolicy(rel)) || !(ws.base[rel] || ws.files[rel])) delete ws.policies[rel];
    ws.removed = ws.removed.filter((rel) => ws.base[rel] && !ws.files[rel]);
    for (const rel of Object.keys(ws.known)) if (!ws.files[rel] && !ws.off[rel]) delete ws.known[rel];
    for (const rel of Object.keys(ws.seen)) if (!ws.files[rel] && !ws.removed.includes(rel)) delete ws.seen[rel];
    for (const rel of [...Object.keys(ws.files), ...ws.removed]) if (!(rel in ws.seen)) ws.seen[rel] = ws.base[rel]?.sha1 || null;
    ws.conflicts = ws.conflicts.filter((rel) => rel in ws.seen);
    if (!Object.keys(ws.files).length && !ws.removed.length && !Object.keys(ws.policies).length && !Object.keys(ws.off).length) { await this.dropRemoteDraft(id); return; }
    const { baseVersion, policies, known, files, removed, seen, conflicts, off } = ws;
    await writeJsonAtomic(path.join(this.remoteDir(id), 'draft.json'), { baseVersion, policies, known, files, removed, seen, conflicts, off, updatedAt: Date.now() });
    const used = new Set([...Object.values(files), ...Object.values(off)].map((f) => f.sha1));
    for (const n of await fsp.readdir(path.join(this.remoteDir(id), 'files')).catch(() => [])) if (!used.has(n)) await fsp.rm(this.remoteFile(id, n), { force: true }).catch(() => {});
  }

  scanRemote(id, ws) {
    const files = new Map();
    const gone = new Set(ws.removed);
    const put = (rel, f, local) => files.set(rel, { path: rel, sha1: f.sha1, size: f.size || 0, abs: local ? this.remoteFile(id, f.sha1) : null });
    for (const [rel, b] of Object.entries(ws.base)) {
      if (isCslPath(rel) || (gone.has(rel) && !ws.files[rel])) continue;
      const f = ws.files[rel];
      put(rel, f || b, Boolean(f?.local));
    }
    for (const [rel, f] of Object.entries(ws.files)) if (!files.has(rel)) put(rel, f, Boolean(f.local));
    ws.hash = Object.fromEntries([...files].map(([rel, f]) => [rel, { sha1: f.sha1, size: f.size }]));
    const off = new Map(Object.entries(ws.off).map(([rel, f]) => [rel, { path: rel, file: rel + OFF_EXT, sha1: f.sha1, size: f.size || 0 }]));
    return { files, off, candidates: [] };
  }

  remoteName(ws, rel) {
    if (ws.base[rel] || ws.files[rel]) return rel;
    const lower = rel.toLowerCase();
    return [...Object.keys(ws.files), ...Object.keys(ws.base)].find((p) => p.toLowerCase() === lower) || rel;
  }

  remotePut(ws, rel, f) {
    ws.removed = ws.removed.filter((p) => p !== rel);
    ws.files[rel] = f;
  }

  remoteDrop(ws, rel) {
    delete ws.files[rel];
    if (ws.base[rel] && !ws.removed.includes(rel)) ws.removed.push(rel);
  }

  async addRemote(id, c, paths, base) {
    const { ws } = c;
    const list = [];
    for (const p of paths) {
      const s = await statOrNull(p);
      const rel = normalizeRel(`${base ? `${base}/` : ''}${path.basename(p)}`);
      if (!s || !rel) continue;
      if (s.isDirectory()) for (const sub of await listFiles(p)) list.push([`${rel}/${sub}`, path.join(p, ...sub.split('/'))]);
      else list.push([rel, p]);
    }
    const ok = list.map(([rel, abs]) => [normalizeRel(rel), abs])
      .filter(([rel]) => rel && !IGNORE_FILE_RE.test(rel) && !isCslPath(rel) && !SKIP_TOP.has(topOf(rel).toLowerCase()))
      .map(([rel, abs]) => [this.remoteName(ws, rel), abs]);
    const merged = ok.find(([rel]) => ws.base[rel] && effPolicy(ws, rel) === 'merge');
    if (merged) throw err(`«${merged[0]}» se fusiona ajuste por ajuste: para cambiarlo, sincroniza la instancia con tu PC.`, 'EMERGE');
    if (!ok.length) return 0;
    await ensureDir(path.join(this.remoteDir(id), 'files'));
    await pool(ok, 6, async ([rel, abs]) => {
      const sha1 = await hashFile(abs);
      const dest = this.remoteFile(id, sha1);
      if (!(await exists(dest))) await fsp.copyFile(abs, dest);
      const f = { sha1, size: (await fsp.stat(dest)).size, local: true };
      if (OFF_RE.test(rel)) { ws.off[onName(rel)] = f; return; }
      this.remotePut(ws, rel, f);
      delete ws.known[rel];
    });
    return ok.length;
  }

  async applyRemote(id, r) {
    const { st, dir } = await this.mustWs(id);
    const ws = st.workspace;
    for (const rel of r.removed || []) if (normalizeRel(rel)) await this.trash(dir, rel);
    const items = [];
    for (const [rel, f] of Object.entries(keyMap(r.files))) {
      if (!normalizeRel(rel)) continue;
      const dest = safeJoin(dir, rel);
      const k = r.known?.[rel];
      if (f.local) {
        await ensureDir(path.dirname(dest));
        await fsp.copyFile(this.remoteFile(id, f.sha1), dest);
      } else if (k?.url) items.push({ url: k.url, dest, sha1: f.sha1, size: f.size, label: path.basename(rel), force: true });
      if (k) ws.known[rel] = k;
      this.includeTop(ws, topOf(rel));
    }
    for (const [rel, f] of Object.entries(keyMap(r.off))) {
      if (!MOD_RE.test(normalizeRel(rel) || '')) continue;
      const dest = safeJoin(dir, rel) + OFF_EXT;
      const k = r.known?.[rel];
      if (f.local) {
        await ensureDir(path.dirname(dest));
        await fsp.copyFile(this.remoteFile(id, f.sha1), dest);
      } else if (k?.url) items.push({ url: k.url, dest, sha1: f.sha1, size: f.size, label: path.basename(rel), force: true });
      if (k && !ws.known[rel]) ws.known[rel] = k;
    }
    if (items.length) await downloadAll(items, { concurrency: 4 });
    for (const [rel, p] of Object.entries(keyMap(r.policies))) if (p !== inheritedPolicy(ws, rel)) ws.policies[rel] = p;
    await this.saveWs(id, ws);
    await this.dropRemoteDraft(id);
  }

  async saveWs(id, ws, patch = {}) {
    const cur = (await this.instances.readState(id)) || {};
    await this.instances.writeState(id, { ...cur, ...patch, workspace: ws });
  }

  includeTop(ws, name) {
    const lower = String(name).toLowerCase();
    if (!name || SKIP_TOP.has(lower)) return;
    if (!ws.include.some((x) => x.toLowerCase() === lower)) ws.include.push(name);
  }

  async baseText(id, rel) {
    return fsp.readFile(this.instances.baseCopy(id, rel), 'utf8').catch(() => null);
  }

  async scanWs(id, st) {
    const ws = st.workspace;
    const dir = this.instances.gameDir(id);
    const include = new Set((ws.include || []).map((x) => x.toLowerCase()));
    const owned = new Set(Object.entries(st.files || {}).filter(([, r]) => r.managedBy === 'launcher').map(([p]) => p.toLowerCase()));
    const files = new Map();
    const candidates = [];
    const rels = [];
    let entries = [];
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch {}
    const walks = [];
    for (const e of entries) {
      const lower = e.name.toLowerCase();
      if (SKIP_TOP.has(lower) || /\.(log|tmp)$/i.test(lower)) continue;
      if (!include.has(lower)) { candidates.push({ name: e.name, dir: e.isDirectory() }); continue; }
      if (e.isDirectory()) {
        walks.push(listFiles(path.join(dir, e.name), { skip: (r) => /(^|\/)\.git$/i.test(r) }).then((list) => { for (const rel of list) rels.push(`${e.name}/${rel}`); }));
      } else if (e.isFile()) rels.push(e.name);
    }
    await Promise.all(walks);
    rels.sort();
    const hash = ws.hash || {};
    const found = new Array(rels.length);
    const todo = [];
    await pool(rels, 32, async (rel, i) => {
      if (IGNORE_FILE_RE.test(rel) || owned.has(rel.toLowerCase()) || isCslPath(rel) || !normalizeRel(rel)) return;
      const abs = path.join(dir, ...rel.split('/'));
      const s = await statOrNull(abs);
      if (!s) return;
      const c = hash[rel];
      if (c && c.size === s.size && Math.abs(c.mtime - s.mtimeMs) < 2) found[i] = { path: rel, sha1: c.sha1, size: s.size, mtime: s.mtimeMs, abs };
      else todo.push({ i, rel, abs, s });
    });
    await pool(todo, 8, async ({ i, rel, abs, s }) => {
      const sha1 = await hashFile(abs).catch(() => null);
      if (sha1) found[i] = { path: rel, sha1, size: s.size, mtime: s.mtimeMs, abs };
    });
    const next = {};
    const off = new Map();
    for (const f of found) {
      if (!f) continue;
      next[f.path] = { size: f.size, mtime: f.mtime, sha1: f.sha1 };
      if (OFF_RE.test(f.path)) {
        off.set(onName(f.path), { path: onName(f.path), file: f.path, sha1: f.sha1, size: f.size });
        continue;
      }
      files.set(f.path, { path: f.path, sha1: f.sha1, size: f.size, abs: f.abs });
    }
    ws.hash = next;
    return { files, off, candidates };
  }

  async diffWs(id, ws, scan) {
    const base = ws.base || {};
    const added = new Set();
    const modified = new Set();
    const merge = {};
    const mergeKept = {};
    for (const [rel, f] of scan.files) {
      const b = base[rel];
      if (!b) { added.add(rel); continue; }
      const pol = effPolicy(ws, rel);
      if (b.sha1 === f.sha1) {
        if (pol === 'merge') storeMerge(ws, rel, {}, {});
        if ((b.policy || 'always') !== pol) modified.add(rel);
        continue;
      }
      if (pol === 'merge' && !ws.remote) {
        const baseText = await this.baseText(id, rel);
        if (baseText != null) {
          const s = sortMerge(ws, rel, kv.changedKeys(baseText, await fsp.readFile(f.abs, 'utf8').catch(() => '')));
          storeMerge(ws, rel, s.kept, s.picked);
          if (s.pending.length) merge[rel] = s.pending;
          if (s.hidden.length) mergeKept[rel] = s.hidden;
          if (s.pending.length || (b.policy || 'always') !== pol) modified.add(rel);
          continue;
        }
      }
      modified.add(rel);
    }
    for (const rel of new Set([...Object.keys(keyMap(ws.localKeys)), ...Object.keys(keyMap(ws.mergePick))])) {
      if (!scan.files.has(rel)) storeMerge(ws, rel, {}, {});
    }
    const removed = Object.keys(base).filter((rel) => !scan.files.has(rel) && !isCslPath(rel));
    return { added, modified, removed, merge, mergeKept };
  }

  async quickWs(id) {
    try {
      const st = await this.instances.readState(id);
      if (!st?.workspace) {
        const r = await this.readRemote(id);
        return { synced: false, changes: r ? new Set([...Object.keys(keyMap(r.files)), ...(r.removed || []), ...Object.keys(keyMap(r.policies))]).size : 0 };
      }
      const before = JSON.stringify(st.workspace);
      const scan = await this.scanWs(id, st);
      const diff = await this.diffWs(id, st.workspace, scan);
      if (JSON.stringify(st.workspace) !== before) await this.saveWs(id, st.workspace);
      return { synced: true, baseVersion: st.workspace.baseVersion || 0, changes: diff.added.size + diff.modified.size + diff.removed.length };
    } catch {
      return { synced: false, changes: 0 };
    }
  }

  async candidateSizes(id, dir, included) {
    this.candCache ||= new Map();
    let entries = [];
    try { entries = await fsp.readdir(dir, { withFileTypes: true }); } catch {}
    const now = Date.now();
    const out = new Map();
    await Promise.all(entries.map(async (e) => {
      const lower = e.name.toLowerCase();
      if (SKIP_TOP.has(lower) || /\.(log|tmp)$/i.test(lower) || included.has(lower)) return;
      const key = `${id}/${e.name}`;
      const hit = this.candCache.get(key);
      if (hit && now - hit.at < CAND_TTL) { out.set(e.name, hit); return; }
      const p = path.join(dir, e.name);
      let size = 0;
      let count = 1;
      if (e.isDirectory()) {
        const list = await listFiles(p);
        count = list.length;
        await pool(list.slice(0, 3000), 32, async (f) => { size += (await statOrNull(path.join(p, ...f.split('/'))))?.size || 0; });
      } else size = (await statOrNull(p))?.size || 0;
      const v = { at: now, size, count };
      this.candCache.set(key, v);
      out.set(e.name, v);
    }));
    return out;
  }

  async wsStatus(id) {
    const st = await this.instances.readState(id);
    const off = { synced: false, installed: Boolean(st?.installedVersion), installedVersion: st?.installedVersion || 0 };
    if (!st?.workspace && (!this.pub.get(id)?.version || Array.isArray((await this.readDraft(id))?.files))) return off;
    const c = await this.ctx(id);
    const { ws, dir, remote } = c;
    const before = JSON.stringify(ws);
    const included = new Set((ws.include || []).map((x) => x.toLowerCase()));
    const [scan, sizes] = await Promise.all([c.scan(), remote ? new Map() : this.candidateSizes(id, dir, included)]);
    const diff = await this.diffWs(id, ws, scan);
    if (!remote && JSON.stringify(ws) !== before) await this.saveWs(id, ws);
    const infoOf = (rel, sha1) => {
      const b = ws.base?.[rel];
      const k = ws.known?.[rel];
      return (b && b.sha1 === sha1 && b) || (k && k.sha1 === sha1 && k) || null;
    };
    const gone = new Map();
    for (const rel of diff.removed) if (ws.base[rel]?.project) gone.set(ws.base[rel].project, rel);
    const replaced = new Map();
    const files = [...scan.files.values()].map((f) => {
      const m = infoOf(f.path, f.sha1);
      const b = ws.base?.[f.path];
      const state = diff.added.has(f.path) ? 'added' : diff.modified.has(f.path) ? 'modified' : 'same';
      const prev = state === 'added' && m?.project ? gone.get(m.project) : null;
      if (prev) replaced.set(prev, { path: f.path, versionName: m.versionName || null });
      return {
        path: f.path, size: f.size,
        state,
        policy: effPolicy(ws, f.path),
        source: m?.url ? 'modrinth' : 'local',
        project: m?.project || null, title: m?.title || null, icon: m?.icon || null, versionName: m?.versionName || null,
        ...(prev ? { replaces: { path: prev, versionName: ws.base[prev].versionName || null } } : {}),
        ...(state === 'modified' && b ? {
          oldSize: b.size || 0, oldPolicy: b.policy || 'always', policyOnly: b.sha1 === f.sha1,
          oldTitle: b.title || null, oldVersionName: b.versionName || null,
        } : {}),
      };
    });
    const removed = diff.removed.map((rel) => ({
      path: rel, size: ws.base[rel].size || 0, title: ws.base[rel].title || null, icon: ws.base[rel].icon || null,
      ...(replaced.has(rel) ? { replacedBy: replaced.get(rel) } : {}),
      ...(scan.off.has(rel) ? { disabled: true } : {}),
    }));
    const disabled = [...scan.off.values()].map((f) => {
      const m = infoOf(f.path, f.sha1);
      return {
        path: f.path, file: f.file, size: f.size, state: 'off', published: Boolean(ws.base?.[f.path]),
        source: m?.url ? 'modrinth' : 'local',
        title: m?.title || null, icon: m?.icon || null, versionName: m?.versionName || null,
      };
    });
    const candidates = [];
    for (const c of scan.candidates) {
      const s = sizes.get(c.name) || { size: 0, count: c.dir ? 0 : 1 };
      if (c.dir && !s.count) continue;
      candidates.push({ ...c, size: s.size, count: s.count });
    }
    return this.withRemote(id, {
      ...(remote ? { ...off, remote: true, locked: await this.remoteLock(id), conflicts: ws.conflicts } : { synced: true, dir }),
      baseVersion: ws.baseVersion || 0,
      files,
      removed,
      disabled,
      changes: { added: diff.added.size, modified: diff.modified.size, removed: diff.removed.length, total: diff.added.size + diff.modified.size + diff.removed.length },
      merge: diff.merge,
      mergeKept: diff.mergeKept,
      include: ws.include,
      candidates,
    });
  }

  withRemote(id, w) {
    if (!w?.synced) return w;
    const remote = this.pub.get(id) || this.instances.remote.get(id) || null;
    return { ...w, remoteVersion: remote?.version || 0, behind: Boolean(remote?.version && remote.version > (w.baseVersion || 0)) };
  }

  async initEmptyWs(id, meta) {
    const dir = this.instances.gameDir(id);
    await ensureDir(path.join(dir, '.vsl'));
    const prev = (await this.instances.readState(id)) || {};
    await this.instances.writeState(id, {
      ...prev,
      mc: meta.mc,
      loader: meta.loader,
      summary: { ...meta, id, version: 0 },
      installedVersion: 0,
      workspace: newWs(this.accounts.active()?.uuid, 0, {}),
    });
    this.instances.emitChange(id);
  }

  async sync(id) {
    const cur = await this.instances.readState(id);
    if (cur?.workspace) return this.wsStatus(id);
    await this.ensureServer();
    const { d, inst } = await this.metaDraft(id);
    let base = {};
    let version = 0;
    if (inst?.version) {
      const pub = await this.fetchPublished(id);
      const register = (await this.serverVersion()) >= SYNC_API;
      if (register) await this.call(`/v1/admin/instances/${id}/sync`, { method: 'POST', json: {} });
      try {
        await this.instances.install(id, { reset: true });
      } catch (e) {
        if (register) await this.call(`/v1/admin/instances/${id}/sync`, { method: 'DELETE' }).catch(() => {});
        throw e;
      }
      version = pub.manifest?.version || inst.version;
      base = Object.fromEntries((pub.manifest?.files || []).map((f) => [f.path, { ...f }]));
    } else {
      await ensureDir(path.join(this.instances.gameDir(id), '.vsl'));
    }
    const st = (await this.instances.readState(id)) || {};
    await this.instances.writeState(id, {
      ...st,
      mc: inst?.mc || d.meta.mc,
      loader: inst?.loader || d.meta.loader,
      summary: st.summary || { ...d.meta, id, version },
      installedVersion: version || st.installedVersion || 0,
      protected: false,
      workspace: newWs(this.accounts.active()?.uuid, version, base),
    });
    await this.fetchBaseCopies(id);
    if (Array.isArray(d.files)) await this.applyLegacy(id, d, inst);
    const pending = await this.readRemote(id);
    if (pending) await this.applyRemote(id, pending);
    this.log.info(`Instancia sincronizada con la carpeta local: ${id} (versión ${version})`);
    this.instances.emitChange(id);
    return this.wsStatus(id);
  }

  async fetchBaseCopies(id) {
    const st = await this.instances.readState(id);
    const ws = st?.workspace;
    if (!ws) return;
    let token;
    for (const [rel, b] of Object.entries(ws.base || {})) {
      if (effPolicy(ws, rel) !== 'merge') continue;
      const file = this.instances.baseCopy(id, rel);
      if (await exists(file)) continue;
      try {
        if (token === undefined) token = (await this.instances.fetchManifest(id)).downloadToken || '';
        const url = b.source === 'upload' || !b.url ? this.instances.blobUrl(id, b.sha1, token) : b.url;
        const text = await getText(url, { timeout: 20000, retries: 1 });
        await ensureDir(path.dirname(file));
        await fsp.writeFile(file, text);
      } catch (e) {
        this.log.warn(`No se pudo guardar la copia publicada de ${rel}:`, e.message);
      }
    }
  }

  async applyLegacy(id, d, inst) {
    const { st, dir } = await this.mustWs(id);
    const ws = st.workspace;
    const want = new Map(d.files.map((f) => [f.path, f]));
    for (const rel of Object.keys(ws.base)) {
      if (!want.has(rel)) await fsp.rm(safeJoin(dir, rel), { force: true }).catch(() => {});
    }
    const items = [];
    for (const f of d.files) {
      const rel = normalizeRel(f.path);
      if (!rel) continue;
      const dest = safeJoin(dir, rel);
      const s = await statOrNull(dest);
      if (!(s && s.size === f.size && (await hashFile(dest).catch(() => '')) === String(f.sha1).toLowerCase())) {
        if (f.local && (await exists(f.local))) {
          await ensureDir(path.dirname(dest));
          await fsp.copyFile(f.local, dest);
        } else if (f.url) {
          items.push({ url: f.url, dest, sha1: f.sha1, size: f.size, label: path.basename(rel), force: true });
        }
      }
      if (f.url) ws.known[rel] = { sha1: f.sha1, size: f.size, source: f.source === 'url' ? 'url' : 'modrinth', url: f.url, project: f.project, versionId: f.versionId, title: f.title, icon: f.icon, versionName: f.versionName };
      if (f.policy && f.policy !== inheritedPolicy(ws, rel) && !(f.policy === 'once' && MERGE_FILES.has(rel.toLowerCase()))) ws.policies[rel] = f.policy;
      this.includeTop(ws, topOf(rel));
    }
    if (items.length) await downloadAll(items, { concurrency: 4 });
    await this.saveWs(id, ws);
    delete d.files;
    await this.persistMeta(d, inst);
  }

  async trash(dir, rel) {
    const abs = safeJoin(dir, String(rel).replace(/\/+$/, ''));
    if (!(await exists(abs))) return;
    await shell.trashItem(abs).catch(() => rmrf(abs));
  }

  async addLocal(id, paths, targetDir = '') {
    const c = await this.editCtx(id);
    const { ws, dir } = c;
    const base = normalizeRel(targetDir) || '';
    if (c.remote) {
      const n = await this.addRemote(id, c, paths, base);
      await c.save();
      return { added: n, workspace: await this.wsStatus(id) };
    }
    let added = 0;
    for (const p of paths) {
      const s = await statOrNull(p);
      if (!s) continue;
      const rel = normalizeRel(`${base ? `${base}/` : ''}${path.basename(p)}`);
      if (!rel) continue;
      const dest = safeJoin(dir, rel);
      if (path.resolve(p).toLowerCase() !== dest.toLowerCase()) {
        if (s.isDirectory()) {
          await fsp.cp(p, dest, { recursive: true, force: true, filter: (src) => !/(^|[\\/])(\.git|desktop\.ini|thumbs\.db)$/i.test(src) });
        } else {
          await ensureDir(path.dirname(dest));
          await fsp.copyFile(p, dest);
        }
      }
      added += s.isDirectory() ? (await listFiles(dest)).length : 1;
      this.includeTop(ws, topOf(rel));
    }
    await this.saveWs(id, ws);
    return { added, workspace: await this.wsStatus(id) };
  }

  async addModrinth(id, { projectId, versionId, replace = null }) {
    const c = await this.editCtx(id);
    const { ws, dir } = c;
    const { d } = await this.metaDraft(id);
    const scan = await c.scan();
    const present = new Map();
    const unknown = [];
    for (const [rel, f] of scan.files) {
      const m = [ws.known?.[rel], ws.base?.[rel]].find((x) => x?.project && x.sha1 === f.sha1);
      if (m) present.set(m.project, rel);
      else if (UPDATE_DIRS[topOf(rel).toLowerCase()] && /\.(jar|zip)$/i.test(rel)) unknown.push([rel, f.sha1]);
    }
    if (unknown.length) {
      const found = await this.identify(unknown.map(([, h]) => h)).catch(() => new Map());
      for (const [rel, h] of unknown) if (found.get(h) && !present.has(found.get(h).projectId)) present.set(found.get(h).projectId, rel);
    }
    const target = replace ? normalizeRel(replace) : null;
    if (replace && !scan.files.has(target)) throw err('Ese archivo ya no está en tu carpeta. Pulsa «Comprobar».', 'ENOENT');
    if (target) present.set(projectId, target);
    const added = [];
    const items = [];
    const drop = [];
    const add = async (pid, vid, depth) => {
      const proj = await modrinth.project(pid);
      const type = proj.project_type;
      if (!TYPE_DIRS[type]) throw err(`No se pueden añadir proyectos de tipo "${type}".`);
      let v;
      if (vid) v = await modrinth.version(vid);
      else {
        const list = await modrinth.versions(proj.id, { mc: d.meta.mc, loader: d.meta.loader.type, type });
        v = list.find((x) => x.file && x.type === 'release') || list.find((x) => x.file);
      }
      if (v && v.projectId !== proj.id) throw err('Esa versión es de otro proyecto de Modrinth.', 'EBADVERSION');
      if (!v?.file) {
        const what = type === 'mod' ? `Minecraft ${d.meta.mc} con ${LOADERS[d.meta.loader.type]?.name || d.meta.loader.type}` : `Minecraft ${d.meta.mc}`;
        throw err(`"${proj.title}" no tiene una versión para ${what}.`, 'ENOVERSION');
      }
      const old = present.get(proj.id);
      const folder = old && path.posix.dirname(old) !== '.' ? path.posix.dirname(old) : TYPE_DIRS[type];
      const rel = `${folder}/${v.file.filename}`;
      if (old && old !== rel) {
        drop.push(old);
        if (ws.policies?.[old]) { ws.policies[rel] = ws.policies[old]; delete ws.policies[old]; }
      }
      present.set(proj.id, rel);
      ws.known[rel] = {
        sha1: v.file.sha1, size: v.file.size, source: 'modrinth', url: v.file.url, project: proj.id, versionId: v.id,
        title: proj.title, icon: proj.icon_url || null, versionName: v.number,
      };
      if (c.remote) this.remotePut(ws, rel, { sha1: v.file.sha1, size: v.file.size });
      else items.push({ url: v.file.url, dest: safeJoin(dir, rel), sha1: v.file.sha1, size: v.file.size, label: v.file.filename, force: old === rel });
      this.includeTop(ws, topOf(rel));
      added.push({ title: proj.title, path: rel, versionName: v.number });
      if (type === 'mod' && depth < 3) {
        for (const dep of v.dependencies) {
          if (dep.type !== 'required' || !dep.projectId || present.has(dep.projectId)) continue;
          try { await add(dep.projectId, dep.versionId, depth + 1); } catch (e) { this.log.warn('Dependencia no añadida:', e.message); }
        }
      }
    };
    await add(projectId, versionId, 0);
    if (c.remote) {
      for (const rel of drop) this.remoteDrop(ws, rel);
      await c.save();
      return { added, workspace: await this.wsStatus(id) };
    }
    const key = `ws:${id}`;
    const progress = this.startProgress(key, 'Descargando de Modrinth…');
    try { await downloadAll(items, { concurrency: 4, progress }); } finally { this.stopProgress(key); }
    for (const rel of drop) await this.trash(dir, rel);
    await this.saveWs(id, ws);
    return { added, workspace: await this.wsStatus(id) };
  }

  async identify(sha1s, fresh = false) {
    this.mrHashes ||= new Map();
    const now = Date.now();
    const need = [...new Set(sha1s)].filter((h) => { const c = this.mrHashes.get(h); return fresh || !c || now - c.at > UPDATE_TTL; });
    if (need.length) {
      const found = await modrinth.versionsByHashes(need);
      for (const h of need) this.mrHashes.set(h, { at: now, v: found[h] || null });
    }
    return new Map(sha1s.map((h) => [h, this.mrHashes.get(h)?.v || null]));
  }

  async projectInfo(ids) {
    this.mrProjects ||= new Map();
    const need = ids.filter((p) => !this.mrProjects.has(p));
    for (let i = 0; i < need.length; i += 100) {
      for (const p of await modrinth.projects(need.slice(i, i + 100))) this.mrProjects.set(p.id, { title: p.title, icon: p.icon_url || null });
    }
    return this.mrProjects;
  }

  async modUpdates(id, { fresh = false } = {}) {
    const c = await this.ctx(id).catch(() => null);
    if (!c) return { files: {}, at: Date.now() };
    const { ws } = c;
    if (c.remote) await c.scan();
    const { d } = await this.metaDraft(id);
    const mc = d.meta.mc;
    const list = [];
    for (const [rel, h] of Object.entries(ws.hash || {})) {
      const type = UPDATE_DIRS[topOf(rel).toLowerCase()];
      if (!type || !h?.sha1 || !/\.(jar|zip)$/i.test(rel)) continue;
      const loaders = type === 'mod' ? modrinth.LOADER_TAGS[d.meta.loader?.type] : TYPE_LOADERS[type];
      if (loaders) list.push({ rel, sha1: h.sha1, loaders });
    }
    const cur = await this.identify(list.map((x) => x.sha1), fresh);
    this.mrLatest ||= new Map();
    const now = Date.now();
    const keyOf = (loaders, tier, sha1) => `${mc}|${loaders.join(',')}|${tier}|${sha1}`;
    const groups = new Map();
    for (const x of list) {
      x.current = cur.get(x.sha1);
      if (!x.current) continue;
      x.tier = x.current.type === 'alpha' || x.current.type === 'beta' ? x.current.type : 'release';
      x.key = keyOf(x.loaders, x.tier, x.sha1);
      const c = this.mrLatest.get(x.key);
      if (!fresh && c && now - c.at < UPDATE_TTL) continue;
      const g = `${x.loaders.join(',')}|${x.tier}`;
      if (!groups.has(g)) groups.set(g, { loaders: x.loaders, tier: x.tier, hashes: new Set() });
      groups.get(g).hashes.add(x.sha1);
    }
    for (const g of groups.values()) {
      const r = await modrinth.latestByHashes([...g.hashes], { loaders: g.loaders, mc, types: TIERS[g.tier] });
      for (const h of g.hashes) this.mrLatest.set(keyOf(g.loaders, g.tier, h), { at: now, v: r[h] || null });
    }
    const files = {};
    const untitled = new Set();
    for (const x of list) {
      if (!x.current) continue;
      const latest = this.mrLatest.get(x.key)?.v || null;
      const newer = latest && latest.id !== x.current.id && latest.projectId === x.current.projectId && Date.parse(latest.date) > Date.parse(x.current.date);
      const k = [ws.known?.[x.rel], ws.base?.[x.rel]].find((m) => m?.sha1 === x.sha1 && m.title) || null;
      files[x.rel] = { project: x.current.projectId, title: k?.title || null, icon: k?.icon || null, current: brief(x.current), ...(newer ? { latest: brief(latest) } : {}) };
      if (!k) untitled.add(x.current.projectId);
    }
    if (untitled.size) {
      const info = await this.projectInfo([...untitled]).catch(() => new Map());
      for (const f of Object.values(files)) if (!f.title && info.has(f.project)) Object.assign(f, info.get(f.project));
    }
    return { files, at: now };
  }

  async modVersions(id, rel) {
    const c = await this.ctx(id);
    const { ws } = c;
    if (c.remote) await c.scan();
    const h = ws.hash?.[rel];
    if (!h) throw err('Ese archivo ya no está en tu carpeta. Pulsa «Comprobar».', 'ENOENT');
    const { d } = await this.metaDraft(id);
    const k = [ws.known?.[rel], ws.base?.[rel]].find((m) => m?.sha1 === h.sha1 && m.project) || null;
    const cur = (await this.identify([h.sha1])).get(h.sha1);
    const pid = cur?.projectId || k?.project;
    if (!pid) throw err('Este archivo no está en Modrinth, así que no tiene historial de versiones.', 'ENOMODRINTH');
    const proj = await modrinth.project(pid);
    const type = UPDATE_DIRS[topOf(rel).toLowerCase()] || proj.project_type;
    const list = await modrinth.versions(proj.id, { mc: d.meta.mc, loader: d.meta.loader.type, type, changelog: true });
    return {
      project: { id: proj.id, slug: proj.slug, title: proj.title, icon: proj.icon_url || null },
      current: cur ? brief(cur) : k?.versionId ? { id: k.versionId, number: k.versionName || null } : null,
      versions: list.filter((v) => v.file).slice(0, 200).map((v) => ({
        ...brief(v), name: v.name, changelog: v.changelog, size: v.file.size,
        deps: v.dependencies.filter((x) => x.type === 'required' && x.projectId).map((x) => x.projectId),
      })),
    };
  }

  async setModVersion(id, rel, versionId) {
    const v = await modrinth.version(versionId);
    return this.addModrinth(id, { projectId: v.projectId, versionId: v.id, replace: rel });
  }

  async removeFiles(id, paths) {
    const c = await this.editCtx(id);
    if (c.remote) {
      for (const p of paths) {
        const rel = normalizeRel(String(p).replace(/\/+$/, ''));
        if (OFF_RE.test(rel || '')) { delete c.ws.off[onName(rel)]; continue; }
        const all = new Set([...Object.keys(c.ws.base), ...Object.keys(c.ws.files)]);
        for (const x of all) if (rel && (x === rel || x.startsWith(`${rel}/`))) this.remoteDrop(c.ws, x);
      }
      await c.save();
    } else for (const p of paths) await this.trash(c.dir, p);
    return { workspace: await this.wsStatus(id) };
  }

  async restoreFiles(id, paths) {
    const c = await this.editCtx(id);
    const { ws, dir } = c;
    if (c.remote) {
      for (const rel of paths) {
        delete ws.files[rel];
        delete ws.policies[rel];
        if (ws.base[rel]) delete ws.off[rel];
        ws.removed = ws.removed.filter((p) => p !== rel);
      }
      await c.save();
      return { workspace: await this.wsStatus(id) };
    }
    let token;
    const items = [];
    for (const rel of paths) {
      const b = ws.base?.[rel];
      if (!b) { await this.trash(dir, rel); continue; }
      const dest = safeJoin(dir, rel);
      const offFile = dest + OFF_EXT;
      if (MOD_RE.test(rel) && !(await exists(dest)) && (await hashFile(offFile).catch(() => '')) === b.sha1) {
        await renameRetry(offFile, dest);
        continue;
      }
      if (effPolicy(ws, rel) === 'merge') {
        const text = await this.baseText(id, rel);
        if (text != null) {
          await ensureDir(path.dirname(dest));
          await fsp.writeFile(dest, text);
          storeMerge(ws, rel, {}, {});
          continue;
        }
      }
      let url = b.url;
      if (b.source === 'upload' || !url) {
        if (token === undefined) token = (await this.instances.fetchManifest(id)).downloadToken || '';
        url = this.instances.blobUrl(id, b.sha1, token);
      }
      items.push({ url, dest, sha1: b.sha1, size: b.size, label: path.basename(rel), force: true });
    }
    const key = `ws:${id}`;
    const progress = this.startProgress(key, 'Recuperando archivos…');
    try { if (items.length) await downloadAll(items, { concurrency: 4, progress }); } finally { this.stopProgress(key); }
    await this.saveWs(id, ws);
    return { workspace: await this.wsStatus(id) };
  }

  async toggleMod(id, rel, on) {
    const c = await this.editCtx(id);
    const { ws, dir } = c;
    const mod = normalizeRel(rel);
    if (!mod || !MOD_RE.test(mod) || isCslPath(mod)) throw err('Solo se pueden apagar y encender los mods.');
    const gone = () => err(c.remote ? 'Ese mod ya no está en la instancia. Pulsa «Comprobar».' : 'Ese mod ya no está en tu carpeta. Pulsa «Comprobar».', 'ENOENT');
    const twice = () => err('Ya tienes encendido otro archivo con ese mismo nombre. Quita uno de los dos.', 'EEXIST');
    const keep = (sha1) => {
      const b = ws.base?.[mod];
      if (b?.url && b.sha1 === sha1 && ws.known?.[mod]?.sha1 !== sha1) {
        ws.known[mod] = { sha1, size: b.size, source: b.source, url: b.url, project: b.project, versionId: b.versionId, title: b.title, icon: b.icon, versionName: b.versionName };
      }
    };
    if (c.remote) {
      const cur = ws.files[mod] || (ws.removed.includes(mod) ? null : ws.base[mod]) || null;
      if (on) {
        const f = ws.off[mod];
        if (!f) throw gone();
        if (cur) throw twice();
        delete ws.off[mod];
        if (ws.base[mod]?.sha1 === f.sha1) ws.removed = ws.removed.filter((p) => p !== mod);
        else this.remotePut(ws, mod, f);
      } else {
        if (!cur) throw gone();
        keep(cur.sha1);
        const f = { sha1: cur.sha1, size: cur.size || 0 };
        const local = this.remoteFile(id, cur.sha1);
        if (!ws.files[mod]?.local && ws.known[mod]?.sha1 !== cur.sha1 && !(await exists(local))) {
          await ensureDir(path.dirname(local));
          await downloadAll([{ url: await this.publishedUrl(id, cur), dest: local, sha1: cur.sha1, size: cur.size, label: path.basename(mod), force: true }], { concurrency: 1 });
        }
        if (await exists(local)) f.local = true;
        this.remoteDrop(ws, mod);
        ws.off[mod] = f;
      }
      await c.save();
      return { workspace: await this.wsStatus(id) };
    }
    if (this.instances.running?.has(id) || this.instances.waiting?.has(id)) throw err('Cierra el juego antes de apagar o encender mods.', 'ERUNNING');
    const file = safeJoin(dir, mod);
    const [from, to] = on ? [file + OFF_EXT, file] : [file, file + OFF_EXT];
    if (!(await exists(from))) throw gone();
    if (await exists(to)) {
      if (on) throw twice();
      await this.trash(dir, mod + OFF_EXT);
    }
    if (!on) keep(ws.hash?.[mod]?.sha1 || (await hashFile(file)));
    await renameRetry(from, to).catch((e) => {
      throw ['EPERM', 'EBUSY', 'EACCES'].includes(e.code) ? err('Otro programa está usando ese mod. Si tienes el juego abierto, ciérralo y vuelve a intentarlo.', 'EBUSY') : e;
    });
    await this.saveWs(id, ws);
    return { workspace: await this.wsStatus(id) };
  }

  async publishedUrl(id, b) {
    if (b.source !== 'upload' && b.url) return b.url;
    this.dlTokens ||= new Map();
    let t = this.dlTokens.get(id);
    if (!t || Date.now() - t.at > 30 * 60 * 1000) {
      t = { at: Date.now(), token: (await this.instances.fetchManifest(id)).downloadToken || '' };
      this.dlTokens.set(id, t);
    }
    return this.instances.blobUrl(id, b.sha1, t.token);
  }

  async fileDiff(id, rel) {
    const { ws, dir, remote } = await this.ctx(id);
    const clean = normalizeRel(rel);
    if (!clean) throw err('Ruta no válida');
    const b = ws.base?.[clean] || null;
    const abs = remote ? (ws.files[clean]?.local ? this.remoteFile(id, ws.files[clean].sha1) : null) : safeJoin(dir, clean);
    const s = abs ? await statOrNull(abs) : null;
    const out = { path: clean, oldSize: b ? b.size || 0 : null, newSize: s?.isFile() ? s.size : null, policy: effPolicy(ws, clean), oldPolicy: b?.policy || null };
    if (BINARY_EXT.test(clean)) return { ...out, kind: 'binary' };
    if ((b?.size || 0) > DIFF_MAX || (s?.size || 0) > DIFF_MAX) return { ...out, kind: 'large' };
    const isText = (buf) => !buf.subarray(0, 8192).includes(0);
    const cur = s?.isFile() ? await fsp.readFile(abs) : null;
    if (cur && !isText(cur)) return { ...out, kind: 'binary' };
    let old = null;
    let oldError = null;
    if (b) {
      this.oldTexts ||= new Map();
      old = this.oldTexts.get(b.sha1) || null;
      if (!old && !remote && effPolicy(ws, clean) === 'merge') {
        const t = await this.baseText(id, clean);
        if (t != null) old = Buffer.from(t, 'utf8');
      }
      if (!old) {
        try {
          old = await getBuffer(await this.publishedUrl(id, b), { timeout: 30000, retries: 1 });
        } catch (e) {
          oldError = e.message;
        }
      }
      if (old) {
        if (!isText(old)) return { ...out, kind: 'binary' };
        this.oldTexts.set(b.sha1, old);
        if (this.oldTexts.size > 40) this.oldTexts.delete(this.oldTexts.keys().next().value);
      }
    }
    return {
      ...out,
      kind: 'text',
      oldText: b ? (old ? old.toString('utf8') : null) : '',
      newText: cur ? cur.toString('utf8') : remote && b && !ws.removed.includes(clean) && old ? old.toString('utf8') : '',
      oldError,
    };
  }

  async mergePick(id, rel, keys, on) {
    const { st, dir } = await this.mustWs(id);
    const ws = st.workspace;
    const clean = normalizeRel(rel);
    if (!clean || !ws.base?.[clean] || effPolicy(ws, clean) !== 'merge') throw err('Ese archivo no fusiona ajustes.');
    const baseText = await this.baseText(id, clean);
    const localText = await fsp.readFile(safeJoin(dir, clean), 'utf8').catch(() => null);
    if (baseText == null || localText == null) throw err('No se pudo comparar ese archivo con la versión publicada. Pulsa Comprobar y vuelve a intentarlo.');
    const changed = kv.changedKeys(baseText, localText);
    const s = sortMerge(ws, clean, changed);
    const want = new Set((Array.isArray(keys) ? keys : []).map(String));
    for (const c of changed) {
      if (!want.has(c.key)) continue;
      if (on) s.picked[c.key] = c.to; else delete s.picked[c.key];
    }
    storeMerge(ws, clean, s.kept, s.picked);
    await this.saveWs(id, ws);
    const r = sortMerge(ws, clean, changed);
    return { pending: r.pending, hidden: r.hidden };
  }

  async setPolicy(id, rel, policy) {
    const c = await this.editCtx(id);
    const { ws, dir } = c;
    if (!['always', 'once', 'merge'].includes(policy)) throw err('Opción no válida');
    if (policy === 'merge') {
      const text = c.remote ? await this.remoteText(id, ws, rel) : await fsp.readFile(safeJoin(dir, rel), 'utf8').catch(() => null);
      if (text == null || Buffer.byteLength(text) > 2 * 1024 * 1024 || !kv.looksLikeKv(text)) {
        throw err('Solo se pueden fusionar archivos de texto con ajustes "clave:valor" o "clave=valor", como options.txt.');
      }
    }
    ws.policies = ws.policies || {};
    if (policy === inheritedPolicy(ws, rel)) delete ws.policies[rel]; else ws.policies[rel] = policy;
    await c.save();
    if (policy === 'merge' && !c.remote) await this.fetchBaseCopies(id);
    return { workspace: await this.wsStatus(id) };
  }

  async remoteText(id, ws, rel) {
    const f = ws.files[rel];
    if (f) return f.local ? fsp.readFile(this.remoteFile(id, f.sha1), 'utf8').catch(() => null) : null;
    const b = ws.base[rel];
    if (!b || (b.size || 0) > DIFF_MAX || BINARY_EXT.test(rel)) return null;
    return getBuffer(await this.publishedUrl(id, b), { timeout: 30000, retries: 1 }).then((x) => x.toString('utf8')).catch(() => null);
  }

  async setInclude(id, name, on) {
    const { st } = await this.mustWs(id);
    const ws = st.workspace;
    const lower = String(name || '').toLowerCase();
    if (!name || /[\\/]/.test(name) || SKIP_TOP.has(lower)) throw err('Esa carpeta no se puede publicar.');
    ws.include = ws.include.filter((x) => x.toLowerCase() !== lower);
    if (on) ws.include.push(String(name));
    await this.saveWs(id, ws);
    return { workspace: await this.wsStatus(id) };
  }

  async scanFolder(dir) {
    let root = dir;
    for (const sub of ['.minecraft', 'minecraft']) {
      if (await exists(path.join(dir, sub, 'mods')) || await exists(path.join(dir, sub, 'config'))) { root = path.join(dir, sub); break; }
    }
    const detected = await detectInstance(dir);
    const entries = [];
    for (const e of await fsp.readdir(root, { withFileTypes: true })) {
      const lower = e.name.toLowerCase();
      if (SKIP_TOP.has(lower) || lower.endsWith('.log')) continue;
      const p = path.join(root, e.name);
      let size = 0;
      let count = 1;
      if (e.isDirectory()) {
        const files = await listFiles(p);
        count = files.length;
        for (const f of files.slice(0, 5000)) size += (await statOrNull(path.join(p, ...f.split('/'))))?.size || 0;
        if (!count) continue;
      } else size = (await statOrNull(p))?.size || 0;
      entries.push({ name: e.name, dir: e.isDirectory(), size, count, suggested: SUGGESTED.has(lower) });
    }
    entries.sort((a, b) => Number(b.suggested) - Number(a.suggested) || a.name.localeCompare(b.name));
    return { root, detected, entries };
  }

  async importFolder(id, root, include) {
    const { st, dir } = await this.mustWs(id);
    const ws = st.workspace;
    if (path.resolve(root).toLowerCase() === path.resolve(dir).toLowerCase()) throw err('Esa ya es la carpeta de la instancia.');
    const key = `import:${id}`;
    const progress = this.startProgress(key, 'Copiando archivos…');
    try {
      const list = [];
      for (const name of include) {
        const p = path.join(root, name);
        const s = await statOrNull(p);
        if (!s) continue;
        if (s.isDirectory()) for (const rel of await listFiles(p)) list.push([`${name}/${rel}`, path.join(p, ...rel.split('/'))]);
        else list.push([name, p]);
      }
      progress.addTotal(0, list.length);
      let total = 0;
      await pool(list, 6, async ([rel, src]) => {
        const r = normalizeRel(rel);
        if (!r || IGNORE_FILE_RE.test(r) || /\.disabled$/i.test(r)) return;
        const dest = safeJoin(dir, r);
        await ensureDir(path.dirname(dest));
        await fsp.copyFile(src, dest);
        total++;
        progress.fileDone();
      });
      for (const name of include) this.includeTop(ws, name);
      await this.saveWs(id, ws);
      return { total, workspace: await this.wsStatus(id) };
    } finally {
      this.stopProgress(key);
    }
  }

  async modrinthInstances() {
    const list = await modrinthApp.listInstances(this.log);
    this.mrIcons = new Set();
    const out = [];
    for (const i of list) {
      this.grant(i.dir);
      let iconData = null;
      if (i.icon) {
        this.mrIcons.add(path.resolve(i.icon).toLowerCase());
        const ic = await modrinthApp.readIcon(i.icon).catch(() => null);
        if (ic && ic.bytes.length <= 512 * 1024) iconData = `data:${ic.type};base64,${ic.bytes.toString('base64')}`;
      }
      out.push({ name: i.name, dir: i.dir, mc: i.mc, loader: i.loader, lastPlayed: i.lastPlayed, installed: i.installed, icon: i.icon, iconData });
    }
    return out;
  }

  async modrinthIcon(file) {
    if (!this.mrIcons?.has(path.resolve(String(file || '')).toLowerCase())) throw err('Ese icono no es de una instancia de Modrinth App.');
    const ic = await modrinthApp.readIcon(file);
    if (!ic) throw err('No se pudo leer el icono.');
    return ic;
  }

  async importMrpack(id, file) {
    const { st, dir } = await this.mustWs(id);
    const ws = st.workspace;
    const { d, inst } = await this.metaDraft(id);
    const z = await openZip(file);
    const key = `import:${id}`;
    const progress = this.startProgress(key, 'Descargando el modpack…');
    try {
      const index = JSON.parse(await z.readText('modrinth.index.json') || 'null');
      if (!index?.files) throw err('El archivo no es un modpack de Modrinth válido.');
      const deps = index.dependencies || {};
      if (deps.minecraft) d.meta.mc = deps.minecraft;
      if (deps.forge) d.meta.loader = { type: 'forge', version: deps.forge };
      else if (deps.neoforge) d.meta.loader = { type: 'neoforge', version: deps.neoforge };
      else if (deps['fabric-loader']) d.meta.loader = { type: 'fabric', version: deps['fabric-loader'] };
      else if (deps['quilt-loader']) d.meta.loader = { type: 'quilt', version: deps['quilt-loader'] };
      if (index.name && (!d.meta.name || d.meta.name === d.id)) d.meta.name = String(index.name).slice(0, 60);
      const items = [];
      for (const f of index.files) {
        if (f.env?.client === 'unsupported') continue;
        const rel = normalizeRel(f.path);
        const url = (f.downloads || []).find((u) => /^https:\/\//i.test(u));
        if (!rel || !url || !f.hashes?.sha1) continue;
        const m = /^https:\/\/cdn\.modrinth\.com\/data\/([A-Za-z0-9]+)\/versions\/([A-Za-z0-9]+)\//.exec(url);
        ws.known[rel] = m
          ? { sha1: f.hashes.sha1, size: f.fileSize, source: 'modrinth', url, project: m[1], versionId: m[2] }
          : { sha1: f.hashes.sha1, size: f.fileSize, source: 'url', url };
        items.push({ url, dest: safeJoin(dir, rel), sha1: f.hashes.sha1, size: f.fileSize, label: path.basename(rel) });
        this.includeTop(ws, topOf(rel));
      }
      let count = items.length;
      for (const prefix of ['overrides/', 'client-overrides/']) {
        for (const name of z.names()) {
          if (!name.startsWith(prefix) || name.endsWith('/')) continue;
          const rel = normalizeRel(name.slice(prefix.length));
          if (!rel) continue;
          await z.extract(name, safeJoin(dir, rel));
          this.includeTop(ws, topOf(rel));
          count++;
        }
      }
      await downloadAll(items, { concurrency: 6, progress });
      d.meta = cleanMeta(d.meta, id);
      await this.persistMeta(d, inst);
      await this.saveWs(id, ws, { mc: d.meta.mc, loader: d.meta.loader });
      return { total: count, workspace: await this.wsStatus(id) };
    } finally {
      z.close();
      this.stopProgress(key);
    }
  }

  startProgress(key, label) {
    const p = new TaskProgress(key, { kind: 'admin' });
    p.setPhase('start', label);
    let last = 0;
    p.on('update', (s) => {
      if (Date.now() - last < 250) return;
      last = Date.now();
      this.emit('progress', s);
    });
    this.tasks.set(key, p);
    return p;
  }

  stopProgress(key) {
    const p = this.tasks.get(key);
    if (p) { this.emit('progress', { ...p.snapshot(), finished: true }); p.stop(); }
    this.tasks.delete(key);
  }

  async publish(id, { mergeKeys = {}, base = 0 } = {}) {
    await this.ensureServer();
    if (!(await this.instances.readState(id))?.workspace) await this.fetchPublished(id);
    const c = await this.editCtx(id);
    const { st, ws, dir, remote } = c;
    if (remote && base && base !== ws.baseVersion) throw err(`Se publicó la versión ${ws.baseVersion} mientras editabas. Tus cambios siguen aquí: revísalos y vuelve a publicar.`, 'EREBASED');
    const { d, inst } = await this.metaDraft(id);
    const meta = cleanMeta(d.meta, id);
    if (!meta.mc) throw err('Elige la versión de Minecraft.');
    if (meta.loader.type !== 'vanilla' && !meta.loader.version) throw err('Elige la versión del cargador de mods.');
    if (meta.visibility === 'private' && !meta.allow.length && !meta.discord.length && !inst?.accessHidden) throw err('Una instancia privada necesita al menos un nick con permiso o el acceso con Discord.');
    if ((inst?.version || 0) !== (ws.baseVersion || 0)) {
      throw err(`Hay una versión más nueva publicada (v${inst?.version}). Pulsa "Traer cambios" antes de publicar.`, 'EBEHIND');
    }
    const unlisted = remote && !this.pubSyncs.get(id);
    if (!remote && inst?.version && (await this.serverVersion()) >= SYNC_API) {
      const pub = await this.fetchPublished(id);
      if (pub?.sync?.revokedAt) {
        await this.applySyncs([pub.sync]);
        throw err(`${pub.sync.revokedBy || 'Viciont Studios'} revocó desde el panel tu sincronización de esta instancia: tu carpeta vuelve a ser una instancia normal y ya no puedes publicar desde ella.`, 'EREVOKED');
      }
      const creator = String(pub?.instance?.createdBy || '').toLowerCase() === String(this.current()?.nick || '').toLowerCase();
      if (!pub?.sync && !creator && !this.can('sync')) throw err('Para publicar versiones de esta instancia necesitas el permiso «Sincronizar con su carpeta». Pídeselo a quien administra el panel web.', 'ENEEDSYNC');
    }
    const key = `publish:${id}`;
    if (this.tasks.has(key)) throw err('Ya se está publicando esta instancia.');
    const progress = this.startProgress(key, 'Comprobando cambios…');
    const pubDir = remote ? path.join(dir, 'pub') : path.join(dir, '.vsl', 'pub');
    try {
      const scan = await c.scan();
      const entries = [];
      const composed = new Map();
      const localKeys = {};
      const lookup = [];
      for (const f of scan.files.values()) {
        const policy = effPolicy(ws, f.path);
        const b = ws.base?.[f.path];
        let sha1 = f.sha1;
        let size = f.size;
        let local = f.abs;
        if (remote && b && b.sha1 === f.sha1) { entries.push({ ...b, policy }); continue; }
        if (policy === 'merge' && (!remote || f.abs)) {
          const baseText = b && !remote ? await this.baseText(id, f.path) : null;
          const localText = await fsp.readFile(f.abs, 'utf8');
          let text = localText;
          if (baseText != null) {
            const changed = kv.changedKeys(baseText, localText);
            const s = sortMerge(ws, f.path, changed);
            const want = Array.isArray(mergeKeys[f.path]) ? new Set(mergeKeys[f.path].map(String)) : new Set(Object.keys(s.picked));
            const keep = {};
            for (const c of changed) if (!want.has(c.key)) keep[c.key] = c.to;
            if (Object.keys(keep).length) localKeys[f.path] = keep;
            text = kv.compose(baseText, localText, changed.filter((c) => want.has(c.key)).map((c) => c.key));
          }
          composed.set(f.path, text);
          const buf = Buffer.from(text, 'utf8');
          sha1 = hashBuffer(buf);
          size = buf.length;
          if (!(b && b.sha1 === sha1)) {
            local = path.join(pubDir, sha1);
            await ensureDir(pubDir);
            await fsp.writeFile(local, buf);
          }
        }
        if (b && b.sha1 === sha1) { entries.push({ ...b, policy }); continue; }
        const k = ws.known?.[f.path];
        if (k && k.sha1 === sha1 && k.url) {
          entries.push({ path: f.path, sha1, size, source: k.source === 'url' ? 'url' : 'modrinth', url: k.url, project: k.project, versionId: k.versionId, title: k.title, icon: k.icon, versionName: k.versionName, policy });
          continue;
        }
        const e = { path: f.path, sha1, size, source: 'upload', local, policy };
        if (/^(mods|resourcepacks|shaderpacks)\/[^/]+\.(jar|zip)$/i.test(f.path)) lookup.push(e);
        entries.push(e);
      }
      const baseCount = Object.keys(ws.base || {}).length;
      const nothing = inst?.version && !Array.isArray(d.files) && !this.metaDirty(d, inst) && entries.length === baseCount && entries.every((e) => {
        const x = ws.base?.[e.path];
        return x && String(x.sha1).toLowerCase() === String(e.sha1).toLowerCase() && (x.policy || 'always') === (e.policy || 'always');
      });
      if (nothing && remote) return { ...inst, unchanged: true };
      if (nothing) {
        const now = (await this.instances.readState(id)) || st;
        await this.instances.writeState(id, { ...now, workspace: { ...now.workspace, hash: ws.hash, localKeys, mergePick: {} } });
        this.log.info(`Nada nuevo que publicar en ${id}: los ajustes sin marcar se quedan en este PC`);
        return { ...inst, unchanged: true };
      }
      progress.setPhase('modrinth', 'Buscando mods en Modrinth…');
      if (lookup.length) {
        const found = await modrinth.versionsByHashes(lookup.map((e) => e.sha1)).catch(() => ({}));
        for (const e of lookup) {
          const v = found[e.sha1];
          if (!v?.file?.url) continue;
          Object.assign(e, { source: 'modrinth', url: v.file.url, project: v.projectId, versionId: v.id, versionName: v.number });
          delete e.local;
        }
      }
      const untitled = [...new Set(entries.filter((e) => e.project && !e.title).map((e) => e.project))];
      if (untitled.length) {
        const projs = await modrinth.projects(untitled.slice(0, 500)).catch(() => []);
        const byId = new Map((projs || []).map((p) => [p.id, p]));
        for (const e of entries) {
          const p = e.project && !e.title ? byId.get(e.project) : null;
          if (p) { e.title = p.title; e.icon = p.icon_url || null; }
        }
      }

      const api = await this.serverVersion();
      const packApi = api >= RP_API;
      if (meta.serverPacks.length > 1 && api < PACKS_API) throw err(MANY_PACKS, 'EOLDSERVER');
      const packs = [];
      if (packApi && meta.serverPacks.length) {
        progress.setPhase('pack', meta.serverPacks.length > 1 ? 'Preparando los packs del servidor…' : 'Preparando el pack del servidor…');
        const list = entries.map((e) => ({ ...e, abs: scan.files.get(e.path)?.abs || null }));
        for (const p of meta.serverPacks) packs.push(await this.buildPack(p, list, inst, pubDir, remote ? id : null));
      }
      const rps = packs.map((x) => x.rp);
      const packUploads = packs.map((x) => x.upload).filter(Boolean);
      const uploads = entries.filter((e) => e.source === 'upload');
      const sha1s = [...new Set([...uploads.map((e) => e.sha1.toLowerCase()), ...packUploads.map((u) => u.sha)])];
      const { missing = [] } = sha1s.length
        ? await this.call(`/v1/admin/instances/${id}/blobs/missing`, { method: 'POST', json: { sha1s }, timeout: 60000 })
        : {};
      const bySha = new Map();
      for (const e of uploads) if (e.local && !bySha.has(e.sha1.toLowerCase())) bySha.set(e.sha1.toLowerCase(), e);
      for (const u of packUploads) bySha.set(u.sha, { local: u.file, path: u.name, sha1: u.sha });
      if (missing.length) progress.setPhase('check', `Comprobando ${missing.length} archivo(s)…`);
      const todo = [];
      await pool(missing, 8, async (sha) => {
        const e = bySha.get(sha);
        const s = e ? await statOrNull(e.local) : null;
        if (!s) throw err(`Falta el archivo "${uploads.find((x) => x.sha1.toLowerCase() === sha)?.path || sha}" en tu carpeta.`, 'EMISSINGFILE');
        if ((await hashFile(e.local)) !== sha) throw err(`"${e.path}" cambió mientras se publicaba. Vuelve a intentarlo.`, 'ECHANGED');
        todo.push({ sha, file: e.local, size: s.size, name: e.path });
      });
      const mediaTodo = MEDIA_KINDS.map((k) => [k, d.media?.[k]]).filter(([, m]) => m?.local);
      progress.addTotal(todo.reduce((a, t) => a + t.size, 0) + mediaTodo.reduce((a, [, m]) => a + (m.size || 0), 0), todo.length);
      progress.setPhase('upload', todo.length ? `Subiendo ${todo.length} archivo(s)…` : 'Subiendo imágenes…');
      await this.uploadAll(id, todo, progress);
      await this.uploadMedia(id, d, progress);
      progress.setPhase('publish', 'Publicando…');
      const files = entries.map(({ local, ...e }) => e);
      const r = await this.call(`/v1/admin/instances/${id}/publish`, {
        method: 'POST', timeout: 60000,
        json: { baseVersion: ws.baseVersion || 0, meta, media: this.mediaNames(d), files, ...(remote ? { remote: true } : {}), ...(packApi ? { rp: rps[0] || null, rps } : {}) },
      }).catch(async (e) => {
        if (e.code === 'sync_revoked') {
          if (ws.baseVersion && !remote) await this.dropWs(id).catch(() => {});
          throw err(ws.baseVersion && !remote ? `${e.message} Tu carpeta vuelve a ser una instancia normal.` : e.message, 'EREVOKED');
        }
        if (e.code === 'need_sync') throw err(e.message, 'ENEEDSYNC');
        if (remote && e.code === 'conflict') throw err('Se publicó otra versión mientras editabas. Tus cambios siguen aquí: revísalos y vuelve a publicar.', 'EREBASED');
        throw e;
      });
      const version = r.instance?.version;
      if (remote) {
        if (unlisted && api < REMOTE_API) await this.call(`/v1/admin/instances/${id}/sync`, { method: 'DELETE' }).catch(() => {});
        this.pub.set(id, r.instance);
        this.manifests.set(id, { version, files });
        await this.discard(id);
        await this.saveRemote(id, { ...ws, baseVersion: version, base: Object.fromEntries(files.map((e) => [e.path, e])), files: {}, removed: [], policies: {}, seen: {}, conflicts: [] });
        this.log.info(`Instancia publicada sin carpeta: ${id} v${version} (${todo.length} subidos)`);
        return r.instance;
      }
      for (const [rel, text] of composed) {
        const file = this.instances.baseCopy(id, rel);
        await ensureDir(path.dirname(file));
        await fsp.writeFile(file, text);
      }
      const now = (await this.instances.readState(id)) || st;
      const nws = { ...now.workspace, hash: ws.hash, baseVersion: version, base: Object.fromEntries(files.map((e) => [e.path, e])), localKeys, mergePick: {} };
      for (const rel of Object.keys(nws.known || {})) if (!scan.files.has(rel) && !scan.off.has(rel)) delete nws.known[rel];
      await this.instances.writeState(id, { ...now, workspace: nws, installedVersion: version, summary: r.instance, mc: meta.mc, loader: meta.loader });
      this.pub.set(id, r.instance);
      await this.discard(id);
      this.log.info(`Instancia publicada: ${id} v${version} (${uploads.length} archivos propios, ${todo.length} subidos)`);
      return r.instance;
    } finally {
      await rmrf(pubDir).catch(() => {});
      this.stopProgress(key);
    }
  }

  async buildPack(packPath, list, inst, tmpDir, fetchId = null) {
    const label = packPath.split('/').pop();
    if (isZipPack(packPath)) {
      const e = list.find((f) => f.path === packPath);
      if (!e) throw err(`El pack del servidor «${label}» ya no está en tu carpeta. Elige otro en Contenido.`, 'ENOPACK');
      return { rp: { path: packPath, id: e.sha1, sha1: e.sha1, size: e.size, ...(e.source !== 'upload' && e.url ? { url: e.url } : {}) }, upload: null };
    }
    const files = packFiles(packPath, list);
    if (!files.length) throw err(`La carpeta del pack del servidor «${label}» está vacía o ya no existe. Elige otro en Contenido.`, 'ENOPACK');
    const id = packId(packPath, list);
    const had = rpsOf(inst).find((r) => r.path === packPath);
    if (had && had.id === id && had.sha1) return { rp: had, upload: null };
    if (fetchId) {
      const items = [];
      for (const f of files) {
        if (f.abs) continue;
        f.abs = path.join(tmpDir, 'pack-files', f.sha1.toLowerCase());
        if (items.some((i) => i.dest === f.abs)) continue;
        items.push({ url: await this.publishedUrl(fetchId, f), dest: f.abs, sha1: f.sha1, size: f.size, label: path.basename(f.path), force: true });
      }
      if (items.length) await downloadAll(items, { concurrency: 8 });
    }
    const missing = files.find((f) => !f.abs);
    if (missing) throw err(`Falta «${missing.path}» en tu carpeta: no se puede preparar el pack del servidor.`, 'ENOPACK');
    await ensureDir(tmpDir);
    const file = path.join(tmpDir, `pack-${id}.zip`);
    const { size } = await writeZip(files.map((f) => ({ rel: f.rel, abs: f.abs })), file);
    const sha = await hashFile(file);
    return { rp: { path: packPath, id, sha1: sha, size }, upload: { sha, file, size, name: `${packPath}.zip` } };
  }

  async metaPacks(id, meta, inst) {
    if (!meta.serverPacks.length || (await this.serverVersion()) < RP_API) return undefined;
    if (meta.serverPacks.length > 1 && (await this.serverVersion()) < PACKS_API) throw err(MANY_PACKS, 'EOLDSERVER');
    const c = await this.ctx(id).catch(() => null);
    const ws = c?.ws;
    if (!ws?.baseVersion) return undefined;
    const { dir, remote } = c;
    const list = Object.entries(ws.base || {}).map(([p, b]) => ({ ...b, path: p, abs: !remote && ws.hash?.[p]?.sha1 === b.sha1 ? path.join(dir, ...p.split('/')) : null }));
    const old = rpsOf(inst);
    const out = [];
    const todo = [];
    for (const p of meta.serverPacks) {
      const pid = packId(p, list);
      const had = old.find((r) => r.path === p);
      if (had && (!pid || had.id === pid)) out.push(had);
      else if (pid && (remote || isZipPack(p) || !packFiles(p, list).some((f) => !f.abs))) { out.push(null); todo.push(p); }
      else if (had) out.push(had);
    }
    if (!todo.length) return out.length === old.length && out.every((r, i) => r === old[i]) ? undefined : out;
    const key = `meta:${id}`;
    const tmp = remote ? path.join(dir, 'pub-pack') : path.join(dir, '.vsl', 'pub-pack');
    const progress = this.startProgress(key, todo.length > 1 ? 'Preparando los packs del servidor…' : 'Preparando el pack del servidor…');
    try {
      for (const p of todo) {
        const pack = await this.buildPack(p, list, inst, tmp, remote ? id : null);
        if (pack.upload) {
          const { missing = [] } = await this.call(`/v1/admin/instances/${id}/blobs/missing`, { method: 'POST', json: { sha1s: [pack.upload.sha] }, timeout: 60000 });
          if (missing.length) {
            progress.addTotal(pack.upload.size, 1);
            await this.uploadAll(id, [pack.upload], progress);
          }
        }
        out[out.indexOf(null)] = pack.rp;
      }
      return out;
    } finally {
      await rmrf(tmp).catch(() => {});
      this.stopProgress(key);
    }
  }

  async rpKey(id, action = 'get') {
    if ((await this.serverVersion({ fresh: true })) < RP_API) {
      throw err('Para usar el plugin ViciontRP, primero actualiza el servidor (API 15): pega el código nuevo en Cloudflare y pulsa Deploy.', 'EOLDSERVER');
    }
    const method = { create: 'POST', delete: 'DELETE' }[action] || 'GET';
    return this.call(`/v1/admin/instances/${id}/rp-key`, { method, ...(method === 'POST' ? { json: {} } : {}) });
  }

  async uploadMedia(id, d, progress) {
    for (const kind of MEDIA_KINDS) {
      const m = d.media?.[kind];
      if (!m?.local) continue;
      const file = path.join(this.dirs().media, m.name);
      await send(this.backend.url(`/v1/admin/instances/${id}/media/${m.name}`), {
        headers: { ...(await this.uploadHeaders()), 'Content-Type': m.type }, body: await fsp.readFile(file), onBytes: (n) => progress?.addDone(n),
      });
      d.media[kind] = { key: `${id}/${m.name}`, type: m.type };
      await linkOrCopy(file, path.join(this.getDirs().media, id, m.name)).catch(() => {});
    }
  }

  mediaNames(d) {
    const out = {};
    for (const kind of MEDIA_KINDS) {
      const m = d.media?.[kind];
      out[kind] = m?.key ? m.key.split('/')[1] : null;
    }
    return out;
  }

  async uploadHeaders() {
    const acc = this.accounts.active();
    const s = acc && this.sessions.get(acc.uuid);
    if (!s) throw err('Activa el modo administrador para continuar.', 'ELOCKED');
    return this.headers(acc, s.key);
  }

  async uploadAll(id, todo, progress) {
    const batchable = (await this.serverVersion().catch(() => 0)) >= BATCH_API;
    const small = batchable ? todo.filter((t) => t.size <= BATCH_FILE_MAX) : [];
    const large = batchable ? todo.filter((t) => t.size > BATCH_FILE_MAX) : todo;
    const batches = [];
    let cur = null;
    for (const t of small) {
      if (!cur || cur.bytes + t.size > BATCH_BYTES || cur.items.length >= BATCH_COUNT) { cur = { items: [], bytes: 0 }; batches.push(cur); }
      cur.items.push(t);
      cur.bytes += t.size;
    }
    const results = await Promise.allSettled([
      pool(batches, 3, async (b) => { await this.uploadBatch(id, b.items, progress); progress.fileDone(b.items.length); }),
      pool(large, batchable ? 3 : 6, async (t) => { await this.uploadBlob(id, t, progress); progress.fileDone(); }),
    ]);
    const failed = results.find((r) => r.status === 'rejected');
    if (failed) throw failed.reason;
  }

  async uploadBatch(id, items, progress) {
    const head = Buffer.from(JSON.stringify({ files: items.map((t) => ({ sha1: t.sha, size: t.size })) }), 'utf8');
    const len = Buffer.alloc(4);
    len.writeUInt32BE(head.length);
    const parts = [len, head];
    for (const t of items) {
      const b = await fsp.readFile(t.file);
      if (b.length !== t.size) throw err(`"${t.name}" cambió mientras se publicaba. Vuelve a intentarlo.`, 'ECHANGED');
      parts.push(b);
    }
    const body = Buffer.concat(parts);
    const data = body.length - 4 - head.length;
    const url = this.backend.url(`/v1/admin/instances/${id}/blobs/batch`);
    for (let attempt = 0; ; attempt++) {
      let counted = 0;
      const onBytes = (n) => { const add = Math.min(n, data - counted); if (add > 0) { counted += add; progress.addDone(add); } };
      try {
        const headers = { ...(await this.uploadHeaders()), 'Content-Type': 'application/octet-stream' };
        await send(url, { method: 'POST', headers, body, onBytes, timeout: 300000 });
        return;
      } catch (e) {
        progress.addDone(-counted);
        if (attempt >= 2 || (e.status && e.status < 500 && e.status !== 429)) {
          const what = items.length > 1 ? `${items.length} archivos (${items[0].name}, …)` : `"${items[0].name}"`;
          throw err(`No se pudieron subir ${what}: ${e.message}`);
        }
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
      }
    }
  }

  async uploadBlob(id, t, progress) {
    const base = this.backend.url(`/v1/admin/instances/${id}/blobs/${t.sha}`);
    const headers = { ...(await this.uploadHeaders()), 'Content-Type': 'application/octet-stream' };
    const onBytes = (n) => progress.addDone(n);
    if (t.size <= SINGLE_MAX) {
      const body = await fsp.readFile(t.file);
      for (let attempt = 0; ; attempt++) {
        try {
          await send(base, { headers, body, onBytes });
          return;
        } catch (e) {
          progress.addDone(-body.length);
          if (attempt >= 2 || (e.status && e.status < 500)) throw err(`No se pudo subir "${t.name}": ${e.message}`);
        }
      }
    }
    const { uploadId } = await send(`${base}/mpu`, { method: 'POST', headers, body: Buffer.alloc(0) });
    const parts = [];
    for (let i = 0, n = 1; i < t.size; i += PART, n++) {
      const chunk = await readSlice(t.file, i, Math.min(PART, t.size - i));
      for (let attempt = 0; ; attempt++) {
        try {
          const r = await send(`${base}/mpu/${encodeURIComponent(uploadId)}/${n}`, { headers, body: chunk, onBytes, timeout: 300000 });
          parts.push({ partNumber: n, etag: r.etag });
          break;
        } catch (e) {
          progress.addDone(-chunk.length);
          if (attempt >= 2) throw err(`No se pudo subir "${t.name}": ${e.message}`);
        }
      }
    }
    await send(`${base}/mpu/${encodeURIComponent(uploadId)}/complete`, {
      method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: Buffer.from(JSON.stringify({ parts })),
    });
  }

  async pull(id) {
    await this.ensureServer();
    const { st, dir } = await this.mustWs(id);
    const ws = st.workspace;
    const { instance, manifest, downloadToken } = await this.instances.fetchManifest(id);
    if (manifest.version <= (ws.baseVersion || 0)) return { conflicts: [], workspace: await this.wsStatus(id) };
    const scan = await this.scanWs(id, st);
    const R = new Map(manifest.files.map((f) => [f.path, f]));
    const B = ws.base || {};
    const conflicts = [];
    const items = [];
    const merges = [];
    for (const rel of new Set([...Object.keys(B), ...R.keys(), ...scan.files.keys()])) {
      if (isCslPath(rel) || !normalizeRel(rel)) continue;
      const b = B[rel]?.sha1;
      const r = R.get(rel)?.sha1;
      const l = scan.files.get(rel)?.sha1;
      if (r === b) continue;
      const dest = safeJoin(dir, rel);
      const remoteUrl = () => this.instances.fileUrl(id, R.get(rel), downloadToken);
      if (l === b) {
        if (r === undefined) await this.trash(dir, rel);
        else if (remoteUrl()) items.push({ url: remoteUrl(), dest, sha1: r, size: R.get(rel).size, label: path.basename(rel), force: true });
        continue;
      }
      if (l === r) continue;
      if (l && r && effPolicy(ws, rel) === 'merge' && remoteUrl()) { merges.push({ rel, dest, url: remoteUrl() }); continue; }
      conflicts.push(rel);
    }
    const key = `ws:${id}`;
    const progress = this.startProgress(key, `Trayendo la versión ${manifest.version}…`);
    try {
      if (items.length) await downloadAll(items, { concurrency: 6, progress });
      for (const m of merges) {
        const remoteText = await getText(m.url, { timeout: 20000, retries: 1 });
        const baseText = await this.baseText(id, m.rel);
        await fsp.writeFile(m.dest, kv.merge3(await fsp.readFile(m.dest, 'utf8'), baseText, remoteText));
      }
    } finally { this.stopProgress(key); }
    const nws = { ...ws, baseVersion: manifest.version, base: Object.fromEntries(manifest.files.map((f) => [f.path, { ...f }])) };
    for (const rel of R.keys()) this.includeTop(nws, topOf(rel));
    for (const rel of Object.keys(nws.base)) if (effPolicy(nws, rel) === 'merge') await fsp.rm(this.instances.baseCopy(id, rel), { force: true });
    await this.saveWs(id, nws, { installedVersion: manifest.version, summary: instance, mc: manifest.mc, loader: manifest.loader });
    await this.fetchBaseCopies(id);
    this.pub.set(id, instance);
    this.instances.emitChange(id);
    return { conflicts, workspace: await this.wsStatus(id) };
  }

  async testCopy(id) {
    await this.ensureServer();
    const pub = await this.fetchPublished(id);
    if (!pub) throw err('Publica la instancia antes de jugar una copia.', 'ENOTPUBLISHED');
    const tid = `${id}~test`;
    this.instances.install(tid).catch((e) => this.log.warn(`Copia de ${id}:`, e.message));
    return tid;
  }

  async unsync(id) {
    const st = await this.instances.readState(id);
    if (!st?.workspace) return true;
    if (!st.workspace.baseVersion) throw err('Esta instancia nunca se publicó: no se puede dejar de sincronizar.');
    if ((await this.serverVersion()) >= SYNC_API) await this.call(`/v1/admin/instances/${id}/sync`, { method: 'DELETE' });
    await this.dropWs(id);
    return true;
  }

  async updateMeta(id, meta) {
    return this.withMeta(id, async () => {
      const { d } = await this.metaDraft(id);
      d.meta = cleanMeta({ ...d.meta, ...meta }, id);
      await this.uploadMedia(id, d, null);
      const rps = await this.metaPacks(id, d.meta, this.pub.get(id));
      const r = await this.call(`/v1/admin/instances/${id}/meta`, { method: 'PUT', json: { meta: d.meta, media: this.mediaNames(d), ...(rps !== undefined ? { rp: rps[0] || null, rps } : {}) } });
      this.pub.set(id, r.instance);
      await this.persistMeta({ id, meta: d.meta, media: mediaFrom(r.instance) }, r.instance);
      return r.instance;
    });
  }

  async remove(id) {
    const { d } = await this.metaDraft(id).catch(() => ({ d: null }));
    await this.call(`/v1/admin/instances/${id}`, { method: 'DELETE', timeout: 60000 });
    this.pub.set(id, null);
    this.manifests.delete(id);
    await this.dropRemoteDraft(id);
    const st = await this.instances.readState(id);
    if (st?.workspace) {
      await this.instances.writeState(id, { ...st, installedVersion: 0, workspace: { ...st.workspace, baseVersion: 0, base: {} } });
      if (d) await this.writeDraft({ id, meta: d.meta, media: { icon: null, background: null } });
    } else {
      await this.discard(id);
    }
    return true;
  }

  async offlineAccounts(search = '') {
    return this.call(`/v1/admin/offline-accounts?search=${encodeURIComponent(search)}`);
  }

  async releaseNick(name) {
    return this.call(`/v1/admin/offline-accounts/${encodeURIComponent(name)}`, { method: 'DELETE' });
  }

  async storage({ fresh = false } = {}) {
    if ((await this.serverVersion().catch(() => 0)) >= STORAGE_API && !this.can('storage')) return null;
    const r = await this.call(`/v1/admin/storage${fresh ? '?fresh=1' : ''}`, { timeout: 90000, ok: [404] });
    return r?.ok ? r : null;
  }

  async discordInfo() {
    if ((await this.serverVersion().catch(() => 0)) < DISCORD_API) return { supported: false, enabled: false, channels: [] };
    const r = await this.call('/v1/admin/discord', { timeout: 15000 });
    return { supported: true, enabled: Boolean(r.enabled), channels: Array.isArray(r.channels) ? r.channels : [], error: r.error || null };
  }

  async discordNicks(channels) {
    const ids = (Array.isArray(channels) ? channels : []).map(String).filter((x) => /^\d{17,20}$/.test(x)).slice(0, 5);
    if (!ids.length || (await this.serverVersion().catch(() => 0)) < DISCORD_API) return [];
    const r = await this.call(`/v1/admin/discord/nicks?channels=${ids.join(',')}`, { timeout: 20000 });
    return Array.isArray(r.nicks) ? r.nicks : [];
  }

  async saveChangelog({ tag, body, base }) {
    if ((await this.serverVersion({ fresh: true })) < CHANGELOG_API) throw err('Para guardar el changelog, primero actualiza el servidor (API 19): pega el código nuevo en Cloudflare y pulsa Deploy.', 'EOLDSERVER');
    if (!this.can('changelog')) throw err('No tienes el permiso «Editar el changelog». Pídeselo a quien administra el panel web de Viciont Studios.', 'ENOPERM');
    await this.call('/v1/admin/changelog', { method: 'PUT', json: { tag, body, base } });
    return true;
  }

  async cleanStorage() {
    return this.call('/v1/admin/storage/clean', { method: 'POST', json: {}, timeout: 120000 });
  }

  async cleanLogs(days) {
    return this.call('/v1/admin/storage/logs', { method: 'POST', json: { olderThanDays: Math.max(0, Math.round(Number(days) || 0)) }, timeout: 60000 });
  }
}

async function detectInstance(dir) {
  const cf = await readJson(path.join(dir, 'minecraftinstance.json'));
  if (cf?.gameVersion) {
    const name = cf.baseModLoader?.name || '';
    const m = /^(forge|neoforge|fabric|quilt)-(.+)$/.exec(name);
    let version = m?.[2] || '';
    if (m && version.startsWith(`${cf.gameVersion}-`)) version = version.slice(cf.gameVersion.length + 1);
    if (m?.[1] === 'fabric' || m?.[1] === 'quilt') version = version.replace(new RegExp(`-${cf.gameVersion}$`), '');
    return { source: 'CurseForge', name: cf.name, mc: cf.gameVersion, loader: m ? { type: m[1], version } : { type: 'vanilla', version: '' } };
  }
  const mmc = await readJson(path.join(dir, 'mmc-pack.json'));
  if (mmc?.components) {
    const c = (uid) => mmc.components.find((x) => x.uid === uid)?.version;
    const mc = c('net.minecraft');
    const map = [['net.minecraftforge', 'forge'], ['net.neoforged', 'neoforge'], ['net.fabricmc.fabric-loader', 'fabric'], ['org.quiltmc.quilt-loader', 'quilt']];
    const hit = map.find(([uid]) => c(uid));
    return { source: 'Prism Launcher', mc, loader: hit ? { type: hit[1], version: c(hit[0]) } : { type: 'vanilla', version: '' } };
  }
  const mr = await readJson(path.join(dir, 'profile.json'));
  if (mr?.metadata?.game_version) {
    const lt = mr.metadata.loader;
    return { source: 'Modrinth App', name: mr.metadata.name, mc: mr.metadata.game_version, loader: { type: LOADERS[lt] ? lt : 'vanilla', version: mr.metadata.loader_version?.id || '' } };
  }
  return null;
}

module.exports = { Admin, cleanMeta };
