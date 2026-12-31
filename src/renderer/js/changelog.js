import { call, state } from './api.js';
import { icon, hydrateIcons } from './icons.js';
import { esc, richLine } from './util.js';
import { modal, toast, toastError, confirm, busy } from './ui.js';

const SEEN = 'vsl-changelog-seen';
const MAX = 10;
const ADMIN_RE = /^administraci[oó]n\b/i;
const RELEASES = 'https://github.com/CrissyjuanxD/Viciont-Studio-Launcher/releases';

export function parseNotes(body) {
  const rows = [];
  let last = null;
  for (const line of String(body || '').replace(/\r\n?/g, '\n').split('\n')) {
    const h = /^(#{1,6})\s+(.+?)\s*#*$/.exec(line);
    if (h && /^descargar$/i.test(h[2])) break;
    if (!line.trim()) { last = null; continue; }
    if (h && h[1].length === 1 && !rows.length) continue;
    if (h) { rows.push({ t: 'h', text: h[2], mark: h[1] }); last = null; continue; }
    const li = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (li) { last = { t: 'li', text: li[1].trim() }; rows.push(last); continue; }
    if (last) { last.text += ` ${line.trim()}`; continue; }
    last = { t: 'p', text: line.trim() };
    rows.push(last);
  }
  return rows;
}

export function buildNotes(rows) {
  const out = [];
  let prev = '';
  for (const r of rows) {
    const text = r.text.replace(/\s*\n\s*/g, ' ').trim();
    if (!text) continue;
    if (prev && !(r.t === 'li' && prev === 'li')) out.push('');
    out.push(r.t === 'h' ? `${r.mark || '##'} ${text}` : r.t === 'li' ? `- ${text}` : text);
    prev = r.t;
  }
  return `${out.join('\n')}\n`;
}

export function forAudience(rows, admin) {
  let only = false;
  return rows.map((r) => {
    if (r.t === 'h') only = ADMIN_RE.test(r.text);
    return { ...r, admin: only };
  }).filter((r) => admin || !r.admin);
}

const inline = (s) => {
  const codes = [];
  const html = richLine(String(s).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0001${codes.length - 1}\u0001`; }));
  return html.replace(/\u0001(\d+)\u0001/g, (_, i) => `<code>${esc(codes[i])}</code>`);
};

export function notesHtml(rows) {
  let html = '';
  let list = false;
  for (const r of rows) {
    if (list && r.t !== 'li') { html += '</ul>'; list = false; }
    if (r.t === 'li' && !list) { html += '<ul>'; list = true; }
    html += r.t === 'h' ? `<h4${r.admin ? ' class="is-admin"' : ''}>${r.admin ? icon('lock') : ''}${inline(r.text)}${r.admin ? '<small>Solo lo ve quien tiene acceso a administración</small>' : ''}</h4>` : r.t === 'li' ? `<li>${inline(r.text)}</li>` : `<p>${inline(r.text)}</p>`;
  }
  return html + (list ? '</ul>' : '');
}

const newer = (a, b) => {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  return (x[0] - y[0] || x[1] - y[1] || x[2] - y[2]) > 0;
};
const dateOf = (at) => (at ? new Date(at).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
const tagOf = (v) => {
  const mine = state.info?.version;
  if (v === mine) return '<span class="state state--added">La que tienes</span>';
  return mine && newer(v, mine) ? '<span class="state state--update">Más nueva</span>' : '';
};

export const changelogUnseen = () => {
  try { return localStorage.getItem(SEEN) !== state.info?.version; } catch { return false; }
};

const shownTo = (releases, admin) => releases
  .map((r) => ({ ...r, rows: r.hidden ? [] : forAudience(parseNotes(r.body), admin) }))
  .filter((r) => r.rows.some((x) => x.t !== 'h'))
  .slice(0, MAX);

export function openChangelog() {
  try { localStorage.setItem(SEEN, state.info?.version || ''); } catch {}
  const m = modal({
    size: 'lg', className: 'modal--clog',
    html: `<div class="modal__body clog">
      <h2 class="modal__title">Changelog del <span class="grad-text">launcher</span></h2>
      <p class="modal__text">Lo que ha cambiado en las últimas versiones.</p>
      <div class="clog__list"><div class="vh__loading"><span class="spin"></span>Cargando…</div></div>
    </div>`,
  });
  const box = m.content.querySelector('.clog__list');
  const load = async () => {
    try {
      const r = await call('app:changelog');
      box.innerHTML = `${r.stale ? `<div class="banner-note">${icon('alert')}<span>Sin conexión con GitHub: puede faltar algo reciente.</span></div>` : ''}${shownTo(r.releases, Boolean(state.admin?.unlocked)).map((v) => `
        <section class="clog__ver"><header><h3>${esc(v.version)}</h3>${tagOf(v.version)}<time>${esc(dateOf(v.at))}</time></header><div class="rich clog__notes">${notesHtml(v.rows)}</div></section>`).join('')}
        <p class="clog__more"><a href="${RELEASES}" target="_blank" rel="noopener noreferrer">Ver el changelog completo en GitHub</a></p>`;
    } catch (e) {
      box.innerHTML = `<div class="form-error">${icon('alert')}<span>${esc(e.message)}</span></div><button class="btn btn--sm" type="button" data-retry>${icon('refresh')}Reintentar</button>`;
      box.querySelector('[data-retry]').addEventListener('click', load);
    }
    hydrateIcons(box);
  };
  load();
}

const KINDS = { h: ['Título', 'Título de apartado'], li: ['Línea', 'Una novedad del changelog'], p: ['Texto', 'Texto suelto'] };

export function changelogEditor() {
  const drafts = new Map();
  let releases = [];
  let tag = null;
  const m = modal({
    size: 'xl', className: 'modal--clog',
    html: `<div class="modal__body clog">
      <h2 class="modal__title">Editar el <span class="grad-text">changelog</span></h2>
      <p class="modal__text">Quita, cambia o añade líneas. Al guardar se ve en el launcher al momento. Las notas de GitHub no cambian.</p>
      <div class="clog__edit"><div class="vh__loading"><span class="spin"></span>Leyendo las versiones…</div></div>
    </div>`,
  });
  const box = m.content.querySelector('.clog__edit');
  const read = (t) => {
    const r = releases.find((x) => x.tag === t);
    return { hidden: Boolean(r?.hidden), rows: parseNotes(r?.body) };
  };
  const key = (d) => (d.hidden ? 'oculta' : buildNotes(d.rows));
  const dirty = (t) => drafts.has(t) && key(drafts.get(t)) !== key(read(t));
  const setReleases = (all) => {
    const last = shownTo(all, false).at(-1);
    releases = last ? all.slice(0, all.findIndex((r) => r.tag === last.tag) + 1) : all.slice(0, MAX);
  };
  const cur = () => {
    if (!drafts.has(tag)) drafts.set(tag, read(tag));
    return drafts.get(tag);
  };

  const close = m.close;
  let asking = false;
  m.close = async (r) => {
    if (asking || m.locked) return;
    if (releases.some((x) => dirty(x.tag))) {
      asking = true;
      const ok = await confirm({ title: '¿Salir sin guardar?', text: 'Hay cambios del changelog que todavía no has guardado.', ok: 'Salir sin guardar', cancel: 'Seguir editando', danger: true, safe: true });
      asking = false;
      if (!ok) return;
    }
    close(r);
  };

  const fit = (el) => { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; };
  const paintState = () => {
    box.querySelectorAll('[data-tag]').forEach((b) => b.classList.toggle('is-dirty', dirty(b.dataset.tag)));
    box.querySelector('[data-save]').disabled = !dirty(tag);
    box.querySelector('.clog__pane').classList.toggle('is-off', cur().hidden);
    const only = new Set(forAudience(cur().rows.map((r, i) => ({ ...r, i })), true).filter((r) => r.admin).map((r) => r.i));
    box.querySelectorAll('.clog__row').forEach((el) => el.classList.toggle('is-admin', only.has(Number(el.dataset.i))));
  };
  const rowHtml = (r, i) => `<div class="clog__row clog__row--${r.t}" data-i="${i}">
      <button class="clog__kind" type="button" data-kind data-tip="${KINDS[r.t][1]}" data-tip-sub="Pulsa para cambiar el tipo">${KINDS[r.t][0]}</button>
      <textarea class="input" rows="1" maxlength="2000" spellcheck="true" placeholder="${r.t === 'h' ? 'Novedades, Mejoras, Arreglos…' : 'Qué cambió'}">${esc(r.text)}</textarea>
      <button class="icon-btn is-danger" type="button" data-drop data-tip="Quitar esta línea">${icon('trash')}</button>
    </div>`;
  const paintRows = (focus = -1) => {
    const list = box.querySelector('.clog__rows');
    list.innerHTML = cur().rows.map(rowHtml).join('') || '<p class="field__hint">No queda ninguna línea. Añade al menos una.</p>';
    hydrateIcons(list);
    list.querySelectorAll('textarea').forEach(fit);
    if (focus >= 0) {
      const el = list.querySelector(`[data-i="${focus}"] textarea`);
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
    }
    paintState();
  };
  const paint = () => {
    box.innerHTML = `
      <nav class="clog__tags">${releases.map((r) => `<button type="button" class="${r.tag === tag ? 'is-active' : ''}" data-tag="${esc(r.tag)}"><b>${esc(r.version)}</b><small>${r.hidden ? 'Oculta' : esc(dateOf(r.at))}</small></button>`).join('')}</nav>
      <div class="clog__pane">
        <label class="switch"><input type="checkbox" data-show ${cur().hidden ? '' : 'checked'}><span>Mostrar la ${esc(tag.slice(1))} en el launcher</span></label>
        <div class="clog__rows"></div>
        <div class="field__row"><button class="btn btn--sm" type="button" data-add="li">${icon('plus')}Añadir línea</button><button class="btn btn--sm btn--ghost" type="button" data-add="h">${icon('plus')}Añadir título</button><button class="btn btn--sm btn--ghost" type="button" data-add="admin">${icon('lock')}Añadir apartado de administración</button></div>
        <p class="field__hint">Admite **negrita**, [rosa]texto rosa[/rosa] y enlaces. Con Enter añades otra línea debajo. Lo que va debajo del título «Administración» (en amarillo) solo lo ve quien tiene acceso a administración.</p>
        <div class="modal__actions"><button class="btn btn--primary" type="button" data-save>${icon('check')}Guardar la ${esc(tag.slice(1))}</button></div>
      </div>`;
    hydrateIcons(box);
    paintRows();
  };

  box.addEventListener('input', (e) => {
    const row = e.target.closest('[data-i]');
    if (!row || e.target.tagName !== 'TEXTAREA') return;
    cur().rows[Number(row.dataset.i)].text = e.target.value;
    fit(e.target);
    paintState();
  });
  box.addEventListener('change', (e) => {
    if (!('show' in e.target.dataset)) return;
    cur().hidden = !e.target.checked;
    paintState();
  });
  box.addEventListener('keydown', (e) => {
    const row = e.target.closest?.('[data-i]');
    if (e.key !== 'Enter' || !row || e.target.tagName !== 'TEXTAREA') return;
    e.preventDefault();
    const i = Number(row.dataset.i) + 1;
    cur().rows.splice(i, 0, { t: 'li', text: '' });
    paintRows(i);
  });
  box.addEventListener('click', async (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tag) { tag = b.dataset.tag; paint(); return; }
    const rows = tag ? cur().rows : [];
    const i = Number(b.closest('[data-i]')?.dataset.i);
    if ('drop' in b.dataset) { rows.splice(i, 1); paintRows(); return; }
    if ('kind' in b.dataset) { rows[i].t = { li: 'h', h: 'p', p: 'li' }[rows[i].t]; paintRows(i); return; }
    if (b.dataset.add === 'admin') {
      if (!rows.some((r) => r.t === 'h' && ADMIN_RE.test(r.text))) rows.push({ t: 'h', text: 'Administración' });
      rows.push({ t: 'li', text: '' });
      paintRows(rows.length - 1);
      return;
    }
    if (b.dataset.add) { rows.push({ t: b.dataset.add, text: '' }); paintRows(rows.length - 1); return; }
    if ('save' in b.dataset) {
      const { hidden } = cur();
      if (!hidden && !rows.some((r) => r.text.trim())) { toast('Deja al menos una línea, o quita la marca de mostrarla.', { kind: 'error' }); return; }
      m.setLocked(true);
      try {
        const r = await busy(b, () => call('admin:saveChangelog', tag, buildNotes(rows), hidden), 'Guardando…');
        setReleases(r.releases);
        drafts.delete(tag);
        toast(`Changelog de la ${tag.slice(1)} guardado.`, { kind: 'success' });
        paint();
      } catch (er) { toastError(er); } finally { m.setLocked(false); }
    }
  });

  call('app:changelog', { fresh: true }).then((r) => {
    if (!m.el.isConnected) return;
    setReleases(r.releases);
    tag = releases[0].tag;
    paint();
  }).catch((e) => {
    box.innerHTML = `<div class="form-error">${icon('alert')}<span>${esc(e.message)}</span></div>`;
    hydrateIcons(box);
  });
}
