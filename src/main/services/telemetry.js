'use strict';

const os = require('node:os');
const fs = require('node:fs');
const fsp = fs.promises;
const path = require('node:path');
const crypto = require('node:crypto');
const { readJson, writeJsonAtomic } = require('../util/fsx');
const { configFile } = require('../core/paths');
const { redact } = require('../core/log');

const FILE = configFile('activity-queue.json');
const CRASH_DIR = configFile('crash-queue');
const CRASH_MAX = Math.floor(2.5 * 1024 * 1024);
const MAX_QUEUE = 300;
const FLUSH_MS = 60 * 1000;
const HEARTBEAT_MS = 15 * 60 * 1000;
const URGENT = new Set(['game.start', 'game.exit', 'game.crash', 'auth.login', 'auth.logout']);
const TYPE_RE = /^(launcher|auth|skin|cape|instance|game|admin)\.[a-z_]{2,24}$/;
const SECRET_KEY = /token|secret|password|recovery|claim|authorization|cookie|key/i;

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const HOME_RES = [...new Set([os.homedir(), os.homedir().replace(/\\/g, '/')])].filter((h) => h.length > 3).map((h) => new RegExp(escapeRe(h), 'gi'));
const USER = os.userInfo().username;

function cleanText(t, max = 800) {
  let s = String(t);
  for (const re of HOME_RES) s = s.replace(re, '~');
  if (USER && USER.length > 2) s = s.replace(new RegExp(`\\\\Users\\\\${escapeRe(USER)}`, 'gi'), '\\Users\\~');
  return redact(s).slice(0, max);
}

function clean(v, depth = 0) {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return cleanText(v);
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (typeof v === 'boolean') return v;
  if (depth > 3) return null;
  if (Array.isArray(v)) return v.slice(0, 40).map((x) => clean(x, depth + 1));
  if (typeof v === 'object') {
    const out = {};
    for (const [k, x] of Object.entries(v).slice(0, 30)) {
      if (SECRET_KEY.test(k)) continue;
      out[k] = clean(x, depth + 1);
    }
    return out;
  }
  return null;
}

class Telemetry {
  constructor({ accounts, backend, log, version }) {
    this.accounts = accounts;
    this.backend = backend;
    this.log = log;
    this.version = version;
    this.queue = [];
    this.flushing = null;
    this.saveTimer = null;
    this.soonTimer = null;
    this.playing = new Map();
  }

  async init() {
    const q = await readJson(FILE, []);
    this.queue = (Array.isArray(q) ? q : []).filter((e) => e && TYPE_RE.test(e.type || '')).slice(-MAX_QUEUE);
    this.cleanCrashes().catch(() => {});
    setInterval(() => this.flush(), FLUSH_MS).unref?.();
    setInterval(() => this.heartbeat(), HEARTBEAT_MS).unref?.();
    setTimeout(() => this.flush(), 8000).unref?.();
  }

  track(type, { level = 'info', message, instance, data, uuid } = {}) {
    if (!TYPE_RE.test(type)) return null;
    const e = {
      ts: Date.now(),
      type,
      level: ['info', 'warn', 'error'].includes(level) ? level : 'info',
      uuid: uuid || this.accounts.active()?.uuid || null,
    };
    if (message) e.message = cleanText(message, 500);
    if (instance) e.instance = String(instance).slice(0, 48);
    if (data) e.data = clean(data);
    this.queue.push(e);
    if (this.queue.length > MAX_QUEUE) this.queue.splice(0, this.queue.length - MAX_QUEUE);
    this.saveSoon();
    if (URGENT.has(type) || e.level === 'error') this.flushSoon();
    return e;
  }

  trackCrash(info, text, type = 'game.crash') {
    let name = null;
    if (text) {
      try {
        fs.mkdirSync(CRASH_DIR, { recursive: true });
        name = `${Date.now()}-${crypto.randomBytes(4).toString('hex')}.txt`;
        fs.writeFileSync(path.join(CRASH_DIR, name), cleanText(text, CRASH_MAX));
      } catch { name = null; }
    }
    const e = this.track(type, info);
    if (e && name) e.crash = name;
    else if (name) fsp.rm(path.join(CRASH_DIR, name), { force: true }).catch(() => {});
  }

  async cleanCrashes() {
    const inQueue = new Set(this.queue.map((e) => e.crash).filter(Boolean));
    for (const n of await fsp.readdir(CRASH_DIR).catch(() => [])) {
      const age = Date.now() - (Number(n.split('-')[0]) || 0);
      if (!inQueue.has(n) || age > 7 * 86400000) await fsp.rm(path.join(CRASH_DIR, n), { force: true }).catch(() => {});
    }
  }

  gameStarted(id, { instance = id, data = null } = {}) {
    const uuid = this.accounts.active()?.uuid || null;
    this.playing.set(id, { uuid, instance, data });
    return uuid;
  }

  gameData(id, data) {
    const e = this.playing.get(id);
    if (e) e.data = data;
  }

  gameStopped(id) {
    const uuid = this.playing.get(id)?.uuid ?? null;
    this.playing.delete(id);
    return uuid;
  }

  heartbeat() {
    for (const { uuid, instance, data } of this.playing.values()) this.track('game.heartbeat', { instance, uuid, ...(data ? { data } : {}) });
  }

  saveSoon() {
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => writeJsonAtomic(FILE, this.queue).catch(() => {}), 1500);
  }

  flushSoon() {
    clearTimeout(this.soonTimer);
    this.soonTimer = setTimeout(() => this.flush(), 1500);
  }

  async flushNow(ms = 4000) {
    await Promise.race([this.flush(), new Promise((r) => setTimeout(r, ms))]);
  }

  flush() {
    if (!this.flushing) this.flushing = this._flush().catch((e) => this.log.debug('No se pudo enviar el registro de actividad:', e.message)).finally(() => { this.flushing = null; });
    return this.flushing;
  }

  async sendCrash(e, token, acc) {
    const file = path.join(CRASH_DIR, e.crash);
    const text = await fsp.readFile(file, 'utf8').catch(() => null);
    if (text) {
      try {
        const q = e.instance ? `?instance=${encodeURIComponent(e.instance)}` : '';
        const r = await this.backend.call(`/v1/crash${q}`, {
          method: 'POST', token, body: text, headers: { 'Content-Type': 'text/plain; charset=utf-8' }, timeout: 60000, retries: 1,
        });
        if (r?.id) e.data = { ...(e.data || {}), report: r.id };
      } catch (err) {
        if (err.status === 401) { this.accounts.invalidateSession(acc); return false; }
        if (!err.status || err.status >= 500 || err.status === 429) return false;
      }
    }
    delete e.crash;
    await fsp.rm(file, { force: true }).catch(() => {});
    return true;
  }

  async _flush() {
    if (!this.queue.length || !this.backend.configured()) return;
    const active = this.accounts.active();
    const groups = new Map();
    const drop = new Set();
    for (const e of this.queue) {
      let uuid = e.uuid;
      if (uuid && !this.accounts.find(uuid)) { drop.add(e); continue; }
      if (!uuid) uuid = active?.uuid;
      if (!uuid) continue;
      if (!groups.has(uuid)) groups.set(uuid, []);
      groups.get(uuid).push(e);
    }
    if (drop.size) this.queue = this.queue.filter((e) => !drop.has(e));
    for (const [uuid, events] of groups) {
      const acc = this.accounts.find(uuid);
      if (!acc || acc.needsLogin) continue;
      let token;
      try { token = await this.accounts.session(acc); } catch { continue; }
      if (!token) continue;
      for (let i = 0; i < events.length; i += 100) {
        const batch = events.slice(i, i + 100);
        let later = false;
        for (const e of batch) {
          if (e.crash && !(await this.sendCrash(e, token, acc))) { later = true; break; }
        }
        if (later) break;
        try {
          await this.backend.call('/v1/logs', {
            method: 'POST', token, timeout: 15000, retries: 0,
            json: { version: this.version, events: batch.map(({ uuid: _, crash: __, ...rest }) => rest) },
          });
        } catch (e) {
          if (e.status === 401) this.accounts.invalidateSession(acc);
          if (e.status === 400 || e.status === 413) { const bad = new Set(batch); this.queue = this.queue.filter((x) => !bad.has(x)); }
          break;
        }
        const sent = new Set(batch);
        this.queue = this.queue.filter((x) => !sent.has(x));
      }
    }
    this.saveSoon();
  }
}

module.exports = { Telemetry, cleanText };
