'use strict';

const CONFIG_EXT = /\.(json|json5|jsonc|toml|properties|cfg|conf|config|ini|txt|ya?ml)$/i;
const SHADER_TXT = /^shaderpacks\/[^/]+\.txt$/i;
const NOT_PLAYER = ['mods', 'resourcepacks', 'saves', 'kubejs', 'datapacks'];
const MAX_SIZE = 2 * 1024 * 1024;

const isPlain = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const has = (o, k) => Object.hasOwn(o, k);

function isPlayerConfig(rel, size = 0) {
  const p = String(rel || '');
  if (size > MAX_SIZE) return false;
  if (SHADER_TXT.test(p)) return true;
  const dirs = p.toLowerCase().split('/').slice(0, -1);
  return dirs.includes('config') && !NOT_PLAYER.includes(dirs[0]) && CONFIG_EXT.test(p);
}

function parseJson(text) {
  const src = String(text ?? '').replace(/^﻿/, '').trim();
  if (!src.startsWith('{') || /(^|[\s:,[-])\d{16,}/m.test(src)) return null;
  try {
    const v = JSON.parse(src);
    return isPlain(v) ? v : null;
  } catch {
    return null;
  }
}

function mergeJson(mine, base, next) {
  const out = {};
  const known = isPlain(base);
  const inBase = (k) => known && has(base, k);
  for (const k of Object.keys(mine)) {
    if (k === '__proto__') continue;
    if (!has(next, k)) {
      if (!inBase(k)) out[k] = mine[k];
    } else if (isPlain(mine[k]) && isPlain(next[k])) {
      out[k] = mergeJson(mine[k], !known ? null : inBase(k) && isPlain(base[k]) ? base[k] : {}, next[k]);
    } else {
      out[k] = !known || (inBase(k) && same(base[k], next[k])) ? mine[k] : next[k];
    }
  }
  for (const k of Object.keys(next)) {
    if (k === '__proto__' || has(mine, k) || (inBase(k) && same(base[k], next[k]))) continue;
    out[k] = next[k];
  }
  return out;
}

function indentOf(text) {
  const m = /^\s*\{[^\S\r\n]*\r?\n([ \t]+)/.exec(text);
  if (m) return m[1];
  return /\n/.test(text.trim()) ? 2 : 0;
}

function openDepth(value) {
  let depth = 0;
  let quote = '';
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (quote) {
      if (c === '\\' && quote === '"') i++;
      else if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '[' || c === '{') depth++;
    else if (c === ']' || c === '}') depth--;
  }
  return depth;
}

function parseLines(text, rel = '') {
  const src = String(text ?? '').replace(/^﻿/, '');
  const toml = /\.toml$/i.test(rel);
  const yaml = /\.ya?ml$/i.test(rel);
  const props = /\.properties$/i.test(rel);
  const lines = src.replace(/\r?\n$/, '').split(/\r?\n/);
  const rows = [];
  const index = new Map();
  const heads = new Set(['']);
  const stack = [];
  let section = '';
  let braces = false;
  const openSection = (name, raw) => {
    if (heads.has(name)) return false;
    section = name;
    heads.add(name);
    rows.push({ raw, section, head: true });
    return true;
  };
  for (let i = 0; src && i < lines.length; i++) {
    const raw = lines[i];
    const t = raw.trim();
    if (!t || /^(#|;|\/\/|!|~)/.test(t)) { rows.push({ raw, section }); continue; }
    const head = /^\[([^[\]]+)\]\s*(#.*)?$/.exec(t);
    if (head && !stack.length) {
      if (!openSection(head[1].trim(), raw)) return null;
      continue;
    }
    if (t.startsWith('[')) return null;
    if (!toml && !yaml && /^[^=<]+\{$/.test(t)) {
      braces = true;
      stack.push(section);
      if (!openSection(`${section}>${t.slice(0, -1).trim()}`, raw)) return null;
      continue;
    }
    if (t === '}') {
      if (!stack.length) return null;
      rows.push({ raw, section });
      section = stack.pop();
      continue;
    }
    if (yaml && /^[ \t-]/.test(raw)) return null;
    const list = /^([^=]+?)\s*<$/.exec(t);
    let key;
    let before;
    let value;
    if (list) {
      const body = [];
      while (++i < lines.length && lines[i].trim() !== '>') body.push(lines[i]);
      if (i >= lines.length) return null;
      key = list[1];
      before = raw;
      value = ['', ...body, lines[i]].join('\n');
    } else {
      const at = raw.indexOf(raw.includes('=') ? '=' : ':');
      if (at < 0) return null;
      key = raw.slice(0, at).trim();
      if (!key) return null;
      const lead = /^\s*/.exec(raw.slice(at + 1))[0];
      before = raw.slice(0, at + 1) + lead;
      value = raw.slice(at + 1 + lead.length);
      const more = () => {
        if (++i >= lines.length) return false;
        value += `\n${lines[i]}`;
        return true;
      };
      if (toml && /^("""|''')/.test(value)) {
        const q = value.slice(0, 3);
        while (value.indexOf(q, 3) < 0) if (!more()) return null;
      } else if (/^[[{]/.test(value)) {
        while (openDepth(value) > 0) if (!more()) return null;
      } else if (props) {
        while (/(^|[^\\])(\\\\)*\\$/.test(value) && more());
      }
    }
    const id = `${section}\u0000${key}`;
    if (index.has(id)) return null;
    const row = { id, section, before, value };
    index.set(id, row);
    rows.push(row);
  }
  if (stack.length) return null;
  return { rows, index, heads, braces, eol: /\r\n/.test(src) ? '\r\n' : '\n', trailing: !src || /\n$/.test(src) };
}

function writeLines(doc) {
  const out = doc.rows.filter((r) => !r.drop).map((r) => (r.id ? r.before + r.value : r.raw));
  return out.join('\n').split('\n').join(doc.eol) + (doc.trailing && out.length ? doc.eol : '');
}

function mergeLines(mineText, baseText, nextText, rel) {
  const P = parseLines(mineText, rel);
  const N = parseLines(nextText, rel);
  if (!P || !N || (!P.index.size && !N.index.size)) return null;
  const B = baseText == null ? null : parseLines(baseText, rel);
  const val = (doc, id) => doc?.index.get(id)?.value.trim();
  for (const [id, row] of B ? P.index : []) {
    const was = val(B, id);
    const now = val(N, id);
    if (now === was || now === row.value.trim()) continue;
    if (now === undefined) row.drop = true;
    else row.value = N.index.get(id).value;
  }
  const extra = new Map();
  for (const [id, row] of N.index) {
    if (P.index.has(id) || val(B, id) === row.value.trim()) continue;
    if (!P.heads.has(row.section) && (N.braces || P.braces)) return null;
    extra.set(row.section, [...(extra.get(row.section) || []), { ...row }]);
  }
  for (const [section, rows] of extra) {
    if (!P.heads.has(section)) {
      P.rows.push({ raw: '', section }, { raw: `[${section}]`, section }, ...rows);
      continue;
    }
    let at = -1;
    P.rows.forEach((r, i) => { if (r.section === section && (r.id || r.head)) at = i; });
    if (at < 0) {
      const first = P.rows.findIndex((r) => r.head);
      at = (first < 0 ? P.rows.length : first) - 1;
    }
    P.rows.splice(at + 1, 0, ...rows);
  }
  return writeLines(P);
}

function mergeConfig(rel, mineText, baseText, nextText) {
  const mine = parseJson(mineText);
  const next = parseJson(nextText);
  if (mine && next) {
    const out = JSON.stringify(mergeJson(mine, baseText === '' ? {} : parseJson(baseText), next), null, indentOf(String(mineText)));
    return /\n\s*$/.test(String(mineText)) ? `${out}\n` : out;
  }
  if (mine || next || /^\s*[[{]/.test(String(nextText)) || /\.(json|json5|jsonc)$/i.test(rel)) return null;
  return mergeLines(mineText, baseText, nextText, rel);
}

const mergeable = (rel, text) => mergeConfig(rel, text, null, text) !== null;

function shaderPacks(paths) {
  const out = new Set();
  for (const p of paths) {
    const parts = String(p).split('/');
    if (parts[0].toLowerCase() !== 'shaderpacks' || parts.length < 2) continue;
    if (parts.length > 2 || /\.zip$/i.test(parts[1])) out.add(parts[1]);
  }
  return out;
}

const shaderFamily = (name) => String(name).toLowerCase().replace(/\.zip$/, '')
  .replace(/(^|[^a-z0-9])[vr]?\d+(?:[._]\d+)*[a-z]?(?=$|[^a-z0-9])/g, '$1').replace(/[^a-z0-9]+/g, '');

function renamedShaders(before, after) {
  const old = shaderPacks(before);
  const now = shaderPacks(after);
  const gone = [...old].filter((n) => !now.has(n));
  const fresh = [...now].filter((n) => !old.has(n));
  const out = new Map();
  for (const g of gone) {
    const fam = shaderFamily(g);
    const to = fresh.filter((x) => shaderFamily(x) === fam);
    if (fam && to.length === 1 && gone.filter((x) => shaderFamily(x) === fam).length === 1) out.set(g, to[0]);
  }
  return out;
}

function packList(v) {
  try {
    const l = JSON.parse(String(v).trim());
    return Array.isArray(l) && l.every((x) => typeof x === 'string') ? l : null;
  } catch {
    return null;
  }
}

function mergePackList(mine, base, next) {
  const p = packList(mine);
  const n = packList(next);
  if (!p || !n) return next;
  const b = packList(base) || [];
  const own = p.filter((x) => !b.includes(x) && !n.includes(x));
  if (!own.length) return next;
  const first = p.findIndex((x) => n.includes(x) || b.includes(x));
  const low = own.filter((x) => first >= 0 && p.indexOf(x) < first);
  return JSON.stringify([...low, ...n, ...own.filter((x) => !low.includes(x))]);
}

module.exports = { isPlayerConfig, mergeConfig, mergeable, renamedShaders, shaderFamily, mergePackList };
