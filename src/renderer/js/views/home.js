import { state, on, call, shownInstances } from '../api.js';
import { icon } from '../icons.js';
import { esc, instIcon, instThumb, loaderLabel } from '../util.js';
import { typeLoop, scramble, glitchImg } from '../fx.js';
import { statusChip } from './instance.js';
import { openChangelog, changelogUnseen } from '../changelog.js';

export function render(root, _route, app) {
  app.scene.clear();
  app.bg.setMode('home');
  const acc = state.accounts.active;
  root.innerHTML = `
    <section class="home">
      <div class="home__hero">
        ${glitchImg('img/emblem.webp', 'home__emblem')}
        <div class="home__brand">
          <h1 class="home__title"><span class="glitch" data-text="VICIONT">VICIONT</span> <span class="glitch glitch--grad" data-text="STUDIOS">STUDIOS</span></h1>
          <p class="home__tagline"><span id="home-typing"></span><span class="caret"></span></p>
          <p class="home__welcome">Bienvenido${acc ? `, <b id="home-name">${esc(acc.name)}</b>` : ''}. Elige una instancia de la barra lateral o de la lista.</p>
        </div>
        <button class="home__clog ${changelogUnseen() ? 'is-new' : ''}" id="home-clog" type="button" data-tip="Qué ha cambiado en las últimas versiones del launcher">${icon('history')}<span>Changelog</span><small>v${esc(state.info?.version || '')}</small></button>
      </div>
      <div class="home__section">
        <div class="section-head">
          <h2 class="title-md">Instancias <span class="hl">disponibles</span></h2>
          <button class="btn btn--sm btn--ghost" id="home-refresh" type="button">${icon('refresh')}Actualizar lista</button>
        </div>
        <div id="home-note"></div>
        <div class="grid-cards" id="home-grid"></div>
      </div>
      <footer class="home__footer">
        <span>Launcher oficial de <b>Viciont Studios</b> · Creado por <b>CrissyjuanxD</b></span>
        <div class="socials" id="home-socials"></div>
      </footer>
    </section>`;

  let stopTyping = typeLoop(root.querySelector('#home-typing'), ['instancias oficiales de Viciont Studios', 'eventos, series y hardcores', 'descargas rápidas y seguras', 'skins para todos']);
  const nameEl = root.querySelector('#home-name');
  if (nameEl) scramble(nameEl, acc.name);

  const renderList = () => {
    const grid = root.querySelector('#home-grid');
    const note = root.querySelector('#home-note');
    const list = shownInstances();
    const meta = state.instancesMeta;
    note.innerHTML = '';
    if (meta.error === 'EOFFLINE') note.innerHTML = `<div class="banner-note">${icon('alert')}<span>Sin conexión con el servidor. Se muestran las instancias que ya tienes instaladas.</span></div>`;
    if (!list.length) {
      grid.innerHTML = meta.configured === false || meta.error === 'ENOBACKEND'
        ? `<div class="empty">${icon('server')}<h3>Servidor en preparación</h3><p>Viciont Studios todavía está preparando el servidor de instancias. Vuelve a mirar pronto.</p></div>`
        : `<div class="empty">${icon('cube')}<h3>Nada por aquí todavía</h3><p>Cuando Viciont Studios publique una instancia para tu cuenta, aparecerá aquí.</p></div>`;
    } else {
      grid.innerHTML = list.map((i) => `
        <button class="icard" type="button" data-id="${esc(i.id)}" title="${esc(i.summary || i.name)}">
          <div class="icard__media">${instThumb(i)}<div class="icard__status">${statusChip(i)}</div></div>
          <div class="icard__body">
            <div class="icard__icon">${instIcon(i)}</div>
            <div class="icard__name">${esc(i.name)}</div>
            <div class="icard__meta">
              <span class="tag">${esc(i.mc || '')}</span>
              <span class="tag">${esc(loaderLabel(i.loader))}</span>
              ${i.visibility === 'private' ? `<span class="tag">${icon('lock')} privada</span>` : ''}
              ${i.test ? `<span class="tag tag--test">${icon('copy')} copia</span>` : ''}
              ${i.workspace ? `<span class="tag" data-tip="Sincronizada con tu carpeta">${icon('refresh')}</span>` : ''}
            </div>
          </div>
        </button>`).join('');
    }
  };

  root.addEventListener('click', (e) => {
    const card = e.target.closest('[data-id]');
    if (card) app.go({ name: 'instance', id: card.dataset.id });
    const s = e.target.closest('[data-social]');
    if (s) call('app:openExternal', s.dataset.social).catch(() => {});
  });
  root.querySelector('#home-clog').addEventListener('click', (e) => {
    e.currentTarget.classList.remove('is-new');
    openChangelog();
  });
  root.querySelector('#home-refresh').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    try { await app.refreshInstances(); } finally { btn.disabled = false; }
  });

  renderList();
  const off = on('instances', renderList);

  app.studio().then((st) => {
    const box = root.querySelector('#home-socials');
    if (!box || !st) return;
    const items = [['youtube', 'YouTube'], ['x', 'X'], ['discord', 'Discord']].filter(([k]) => st.socials?.[k]);
    box.innerHTML = items.map(([k, label]) => `<button class="social-btn" type="button" data-social="${esc(st.socials[k])}" data-tip="${label} de Viciont Studios">${icon(k)}</button>`).join('')
      + `<button class="social-btn" type="button" data-social="${esc(st.site)}" data-tip="Web de Viciont Studios">${icon('globe')}</button>`;
    if (st.typing?.length) {
      stopTyping();
      stopTyping = typeLoop(root.querySelector('#home-typing'), st.typing);
    }
  });

  return () => { off(); stopTyping(); };
}
