'use strict';

const { EventEmitter } = require('node:events');
const { StringDecoder } = require('node:string_decoder');

const PLAIN_RE = /^\[[^\]]*\d\d:\d\d:\d\d[^\]]*\] \[[^\]]*\/(?:TRACE|DEBUG|INFO|WARN|ERROR|FATAL)\](?: ?\[[^\]]*\])*: ?(.*)$/;
const XML_EVENT_RE = /^\s*<log4j:Event /;
const XML_MSG_RE = /^\s*<log4j:Message><!\[CDATA\[(.*)$/;
const XML_TRACE_RE = /^\s*<log4j:Throwable><!\[CDATA\[(.*)$/;
const XML_END_RE = /\]\]><\/log4j:(?:Message|Throwable)>\s*$/;
const MAX_TRACE = 60;
const MAX_ISSUES = 400;
const MAX_REPORTS = 5;

const TOTAL_RE = /removing all (?:selected|assigned) resource ?packs/i;
const RELOAD_RE = /^Reloading ResourceManager: (.*)$/;
const PACK_RULES = [
  [/^Failed to open pack (.+)$/i, 'No se pudo abrir el pack'],
  [/^(?:Failed to read pack|Couldn't load|Could not load|Unable to load) (.+?) (?:pack )?metadata/i, 'El pack.mcmeta no se puede leer'],
  [/^(?:Couldn't get pack info for|Pack missing metadata|Missing metadata in pack):? (.+?)(?:, ignoring)?$/i, 'El pack no tiene un pack.mcmeta válido'],
  [/^Removed resource pack (.+?) from options because it doesn't seem to exist/i, 'El juego no encontró el pack y lo quitó de la lista'],
  [/^Removed resource pack (.+?) from options because it is no longer compatible/i, 'El juego quitó el pack porque no es compatible con esta versión'],
];
const FILE_RULES = [
  [/^Invalid path in (?:data|resource)?\s?pack: (.+?), ignoring/i, 'Nombre de archivo no válido (espacios, mayúsculas o tildes)'],
  [/^Failed to load builder \((.+?)\), rejecting/i, 'No se pudo cargar una parte de la fuente'],
  [/^Unable to (?:load|read) font '?(.+?)'?(?: in | because|$)/i, 'No se pudo cargar la fuente'],
  [/^(?:Unable|Failed) to load model:? '?(.+?)'?(?: referenced from.*)?$/i, 'No se pudo cargar el modelo'],
  [/^Missing block model: (.+)$/i, 'Falta un modelo'],
  [/^(?:No model loaded for|Missing item model for location) (.+)$/i, 'Falta un modelo de objeto'],
  [/^Missing textures? in model (.+?):?$/i, 'Faltan texturas en un modelo'],
  [/^(?:Using missing texture, )?(?:unable to load|Failed to load texture:?|file) (.+?\.png)(?: not found)?/i, 'No se pudo cargar una textura'],
  [/^Missing (?:sprite|resource):? (.+?)(?: referenced from.*)?$/i, 'Falta un archivo'],
  [/^(?:Exception|Error) loading blockstate definition:? (.+?)(?: in resourcepack.*)?$/i, 'Blockstate con errores'],
  [/^(?:Couldn't|Unable to|Failed to) (?:parse|read|load)(?: item| block)? (?:data file|definition|model|equipment|metadata|texture metadata|sprite source|atlas|language|lang|particle)s? (?:file |list |from )?(.+?)(?: from pack.*|:.*)?$/i, 'Archivo con errores'],
  [/^Invalid (?:sounds\.json|[\w.]+) in resourcepack: '?(.+?)'?$/i, 'sounds.json con errores'],
  [/^File (.+?) does not exist, cannot add it to event/i, 'Falta un sonido'],
  [/^(?:Couldn't|Failed to) (?:compile|load|parse) (?:program|shader|post chain|post-processing)(.*)$/i, 'Shader del pack con errores'],
  [/^Multiple atlases used in model/i, 'Un modelo mezcla texturas de bloques y de objetos'],
];
const PACK_NAME_RE = /(?:pack|resourcepack)s?:? '?(file\/[^'",)\]\n]+)/i;

const short = (s, n = 160) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, n);
const packOf = (text) => {
  const m = PACK_NAME_RE.exec(text) || /\b(file\/[^'",)\]\n]+)/.exec(text);
  return m ? m[1].slice(5).trim() : null;
};
const causeLines = (trace) => trace.filter((l, i) => i === 0 || /^Caused by:/.test(l)).map((l) => l.replace(/^Caused by:\s*/, '').trim()).filter(Boolean);
const tidy = (l) => short(String(l).replace(/^(?:[\w$]+\.)+([\w$]*(?:Exception|Error)):\s*/, (a, n) => (/^(CompletionException|IllegalStateException|RuntimeException|ReloadException)$/.test(n) ? '' : `${n}: `))
  .replace(/^(?:[\w$]+\.)+[\w$]*(?:Exception|Error):\s*/, ''));

function explain(cause) {
  let m = /^FileNotFoundException: (.+)$/.exec(cause);
  if (m) return `falta ${m[1]}`;
  m = /^JsonSyntaxException: (.+)$/.exec(cause) || /^MalformedJsonException: (.+)$/.exec(cause);
  if (m) return `JSON mal escrito (${m[1]})`;
  if (/^Default font failed to load/.test(cause)) return 'la fuente principal del juego no se pudo cargar';
  return cause;
}

class PackWatch extends EventEmitter {
  constructor({ own = () => true } = {}) {
    super();
    this.own = own;
    this.decoder = new StringDecoder('utf8');
    this.rest = '';
    this.cur = null;
    this.inTrace = false;
    this.packs = [];
    this.issues = new Map();
    this.load = [];
    this.reports = 0;
    this.seen = new Set();
  }

  feed(chunk) {
    const text = this.rest + (typeof chunk === 'string' ? chunk : this.decoder.write(chunk));
    const lines = text.split(/\r?\n/);
    this.rest = lines.pop().slice(-20000);
    for (const l of lines) this.line(l);
  }

  end() {
    if (this.rest) this.line(this.rest);
    this.rest = '';
    this.close();
  }

  line(l) {
    if (XML_EVENT_RE.test(l)) { this.close(); return; }
    const x = XML_MSG_RE.exec(l);
    if (x) { this.open(x[1].replace(XML_END_RE, '')); return; }
    const t = XML_TRACE_RE.exec(l);
    if (t) { this.push(t[1].replace(XML_END_RE, '')); return; }
    const p = PLAIN_RE.exec(l);
    if (p) { this.open(p[1]); return; }
    if (/^\s*<\/log4j:/.test(l)) return;
    this.push(l.replace(XML_END_RE, ''));
  }

  open(msg) {
    this.close();
    this.cur = { msg, trace: [] };
  }

  push(l) {
    if (this.cur && l.trim() && this.cur.trace.length < MAX_TRACE) this.cur.trace.push(l);
  }

  close() {
    const e = this.cur;
    this.cur = null;
    if (!e) return;
    try { this.classify(e); } catch {}
  }

  classify(e) {
    const reload = RELOAD_RE.exec(e.msg);
    if (reload) {
      this.packs = reload[1].split(', ').map((s) => s.trim()).filter((s) => s.startsWith('file/')).map((s) => s.slice(5));
      this.load = [];
      return;
    }
    if (TOTAL_RE.test(e.msg)) { this.total(e); return; }
    for (const [re, what] of PACK_RULES) {
      const m = re.exec(e.msg);
      if (m) { this.broken(e, what, m[1]); return; }
    }
    if (!/^(?:Invalid|Failed|Unable|Couldn't|Could|Missing|No model|Using|File|Exception|Error|Multiple)/.test(e.msg) && !/Multiple atlases used in model/.test(e.trace[0] || '')) return;
    const text = /Multiple atlases used in model/.test(e.trace[0] || '') ? tidy(e.trace[0]) : e.msg;
    for (const [re, what] of FILE_RULES) {
      const m = re.exec(text);
      if (!m) continue;
      const why = causeLines(e.trace).map(tidy).filter(Boolean).map(explain).pop() || '';
      this.issue({ what, file: short(m[1] || '', 200), pack: packOf(e.msg) || packOf(e.trace.join('\n')), why, trace: e.trace });
      return;
    }
  }

  issue(i) {
    const id = `${i.what}|${i.file}|${i.why}`;
    const had = this.issues.get(id);
    if (had) had.times++;
    else if (this.issues.size < MAX_ISSUES) this.issues.set(id, { ...i, times: 1 });
    if (!this.load.some((x) => x.id === id) && this.load.length < MAX_ISSUES) this.load.push({ id, ...i });
  }

  culprits(causes) {
    const all = causes.join(' ');
    const fonts = this.load.filter((i) => /fuente/.test(i.what));
    if (/font/i.test(all) && fonts.length) return fonts;
    const named = this.load.filter((i) => i.file && all.includes(i.file.split(/[:/]/).pop()));
    if (named.length) return named;
    return this.load.filter((i) => i.why && !/Nombre de archivo/.test(i.what)).slice(0, 5);
  }

  total(e) {
    const causes = causeLines(e.trace).map(tidy).filter(Boolean);
    const root = explain(causes[causes.length - 1] || 'el juego no dijo la causa');
    const guilty = this.culprits(causes);
    const key = `total|${root}|${guilty.map((g) => g.id).join(';')}`;
    if (this.seen.has(key) || this.reports >= MAX_REPORTS) return;
    this.seen.add(key);
    this.reports++;
    const packs = [...new Set([...guilty.map((g) => g.pack).filter(Boolean), ...(packOf(e.trace.join('\n')) ? [packOf(e.trace.join('\n'))] : [])])];
    this.emit('report', { kind: 'total', cause: root, foreign: packs.length > 0 && !packs.some((p) => this.own(p)), guilty: guilty.slice(0, 8), packs, active: [...this.packs], issues: [...this.load], raw: [e.msg, ...e.trace] });
  }

  broken(e, what, name) {
    const pack = short(name, 120).replace(/^'|'$/g, '').replace(/^file\//, '').split(/[\\/]/).pop();
    const key = `pack|${what}|${pack}`;
    if (!this.own(pack) || this.seen.has(key) || this.reports >= MAX_REPORTS) return;
    this.seen.add(key);
    this.reports++;
    const why = causeLines(e.trace).map(tidy).filter(Boolean).map(explain).pop() || '';
    this.emit('report', { kind: 'pack', cause: what + (why ? ` (${why})` : ''), guilty: [], packs: [pack], active: [...this.packs], issues: [], raw: [e.msg, ...e.trace] });
  }

  list() { return [...this.issues.values()]; }
}

const issueLine = (i) => `- ${i.what}${i.file ? `: ${i.file}` : ''}${i.pack ? ` [${i.pack}]` : ''}${i.why ? ` → ${i.why}` : ''}${i.times > 1 ? ` (${i.times} veces)` : ''}`;

function packMessage(r, name) {
  if (r.kind === 'files') return `${r.issues.length} archivo(s) con problemas en los texture packs de ${name}`;
  const packs = r.packs.length ? ` «${r.packs.slice(0, 3).join('», «')}»` : '';
  if (r.kind === 'pack') return `Falló el texture pack${packs} en ${name}: ${r.cause}`;
  const g = r.guilty[0];
  const why = g ? `${g.what.toLowerCase()}${g.why ? `, ${g.why}` : g.file ? `, ${g.file}` : ''}` : r.cause;
  return `El juego quitó todos los texture packs en ${name}${packs ? ` por culpa de${packs}${r.foreign ? ' (lo añadió el jugador)' : ''}` : ''}: ${why}`;
}

function packText(r, head) {
  const out = [head, ''];
  out.push(r.kind === 'total' ? 'FALLO TOTAL: el juego no pudo cargar los texture packs y los quitó todos.' : r.kind === 'pack' ? `FALLO DE UN PACK: ${r.packs.join(', ')}` : 'PROBLEMAS EN LOS TEXTURE PACKS (el juego los cargó, pero ignoró estos archivos)');
  if (r.cause) out.push(`Causa: ${r.cause}`);
  if (r.active?.length) out.push(`Packs puestos (el último manda): ${r.active.join(', ')}`);
  if (r.guilty?.length) out.push('', 'Lo que lo provocó:', ...r.guilty.map(issueLine));
  if (r.issues?.length) out.push('', r.kind === 'files' ? 'Archivos:' : 'Otros problemas en esa misma carga:', ...r.issues.filter((i) => !r.guilty?.includes(i)).slice(0, 200).map(issueLine));
  const traces = (r.guilty || []).filter((g) => g.trace?.length);
  if (r.raw?.length) out.push('', '===== Registro del juego =====', ...r.raw);
  for (const g of traces) out.push('', `===== ${g.what}: ${g.file} =====`, ...g.trace.slice(0, 25));
  return out.join('\n');
}

module.exports = { PackWatch, packMessage, packText };
