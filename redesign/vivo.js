/* ═══════════════════════════════════════════════════════════════════════════
   Partido en vivo — pantalla propia (#vivo) para seguir un partido en curso
   desde el teléfono: marcador + minuto arriba (fijo) y tres pestañas cortas
   (Lo que pasó · En cancha · Datos) para no tener que bajar mucho.

   Fuente: la MISMA planilla de siempre. El partido "en vivo" es el que tiene
   Estado Vivo (col J) cargado en Fecha a Fecha — Primera A, Primera B o la
   Copa Challenger. Marcador en vivo (col I) va Local-Visitante, igual que el
   resultado final (en cancha neutral, Santa Bárbara va segundo, como en el
   resto del sitio).

   "Lo que pasó" en orden y con minuto sale del registro que arma
   push-scheduler-vivo.js (netlify/functions/vivo-eventos.js). Si todavía no
   hay registro (seguimiento recién activado), se muestra lo que dice la
   planilla agrupado: goles, cambios y rojas.
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const G = n => { try { return new Function(`return typeof ${n}!=="undefined"?${n}:null`)(); } catch (e) { return null; } };
  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const call = (fn, ...a) => { try { return typeof window[fn] === 'function' ? window[fn](...a) : (G(fn) ? G(fn)(...a) : null); } catch (e) { return null; } };
  const clean = n => String(n || '').replace(/\s*\(c\)\s*/i, ' ').replace(/\s+/g, ' ').trim();
  const last = n => clean(n).split(' ').slice(-1)[0];
  // "REGATAS" → "Regatas" (los rivales vienen en mayúsculas de la planilla)
  const nice = n => { const t = String(call('_teamShort', n) || n || ''); return t === t.toUpperCase() ? t.toLowerCase().replace(/(^|[\s.-])(\S)/g, (a, b, c) => b + c.toUpperCase()) : t; };

  const SRC = [
    { k: 'a', data: 'DATA_A', label: 'Primera A', nav: 'a' },
    { k: 'b', data: 'DATA_B', label: 'Primera B', nav: 'b' },
    { k: 'ch', data: 'DATA_A_CHALLENGER2026', label: 'Copa Challenger', nav: 'a', copa: true },
  ];

  function findLive() {
    for (const src of SRC) {
      const d = G(src.data);
      const m = d && (d.apertura || []).find(x => x && x.estadoVivo);
      if (!m) continue;
      const basic = (d.partidos || []).find(b => String(b.fecha) === String(m.fecha)) || null;
      const local = String((src.copa ? m.local : (basic && basic.local) || m.local) || '').toUpperCase().trim() || (src.copa ? 'NEUTRAL' : '');
      return { src, d, m, basic, local };
    }
    return null;
  }

  function score(L) {
    const final = L.m.resultado != null && L.m.resultado !== '';
    const txt = final ? String(L.m.resultado) : String(L.m.marcadorVivo || '');
    const x = /(\d+)\s*-\s*(\d+)/.exec(txt);
    if (!x) return { final, csb: null, riv: null };
    const n1 = +x[1], n2 = +x[2];
    const vis = L.local === 'VISITANTE' || L.local === 'NEUTRAL';
    // Penales (mismo orden Local-Visitante que el resultado): se dan vuelta
    // igual que los goles para mostrarlos CSB-Rival.
    const p = final && L.m.penales ? /(\d+)\D+(\d+)/.exec(String(L.m.penales)) : null;
    const pen = p ? { csb: vis ? +p[2] : +p[1], riv: vis ? +p[1] : +p[2] } : null;
    return { final, csb: vis ? n2 : n1, riv: vis ? n1 : n2, pen };
  }
  function clock(L, sc) {
    if (sc.final) return 'Final';
    const ev = String(L.m.estadoVivo || '').toUpperCase();
    const anchor = ev === '2T' ? call('_vivo2TAnchorTs', L.m.dia, L.m.hora) : null;
    return call('_vivoClockLabel', L.m.dia, L.m.hora, ev, anchor) || ev;
  }
  function progress(L, sc, lbl) {
    if (sc.final) return 100;
    const ev = String(L.m.estadoVivo || '').toUpperCase();
    if (ev === 'ET') return 50;
    const n = parseInt(lbl, 10);
    if (isNaN(n)) return ev === '2T' ? 55 : 5;
    return Math.max(2, Math.min(100, Math.round(n / 90 * 100)));
  }
  const estadoTxt = (L, sc) => sc.final ? 'Final' : ({ '1T': '1er tiempo', ET: 'Entretiempo', '2T': '2do tiempo' }[String(L.m.estadoVivo).toUpperCase()] || 'En juego');
  const color = sc => sc.csb == null ? '#eef6f1' : sc.csb > sc.riv ? '#8fe03a' : sc.csb < sc.riv ? '#ff5f5f'
    : sc.pen ? (sc.pen.csb > sc.pen.riv ? '#8fe03a' : '#ff5f5f') : '#ffc83d';
  const title = L => L.src.copa ? `${L.m.posCSB || 'Final'} · ${L.src.label}` : `${L.src.label} · Fecha ${L.m.fecha}`;

  function stakes(L, sc) {
    if (!L.src.copa || sc.csb == null) return '';
    const fin = String(L.m.posCSB || 'Final') === 'Final';
    if (!fin) return '';
    if (sc.final) return (sc.csb > sc.riv || (sc.csb === sc.riv && sc.pen && sc.pen.csb > sc.pen.riv)) ? '¡Campeones de la Copa Challenger!' : '';
    if (sc.csb > sc.riv) return 'Si termina así: ¡campeones de la Challenger!';
    if (sc.csb === sc.riv) return 'Si termina así, se define por penales';
    return 'Hay que dar vuelta el partido';
  }

  // ── Estado de la pantalla ────────────────────────────────────────────────
  const st = { open: false, tab: 'relato', ev: { k: null, list: [], at: 0 }, timer: null };

  function loadEventos(k) {
    if (st.ev.k === k && Date.now() - st.ev.at < 45000) return;
    st.ev.at = Date.now();
    fetch(`/.netlify/functions/vivo-eventos?t=${k}`, { cache: 'no-store' })
      .then(r => r.ok ? r.json() : { eventos: [] })
      .then(j => { st.ev = { k, list: (j && j.eventos) || [], at: Date.now() }; if (st.open) render(); })
      .catch(() => {});
  }

  const crestRiv = n => `<span class="vv-crest">${call('_crestImgHtml', n) || esc(String(n).slice(0, 3))}</span>`;
  const crestCsb = () => `<span class="vv-crest csb"><img src="/logo-csb.webp" alt="Santa Bárbara"></span>`;
  const I = {
    back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><path d="M16 6l-4-4-4 4"/><path d="M12 2v13"/></svg>',
    bell: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>',
    cup: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9H4.5a2.5 2.5 0 0 1 0-5H6"/><path d="M18 9h1.5a2.5 2.5 0 0 0 0-5H18"/><path d="M4 22h16"/><path d="M18 2H6v7a6 6 0 0 0 12 0V2Z"/></svg>',
  };

  // ── Pestaña "Lo que pasó" ────────────────────────────────────────────────
  function relatoHtml(L, sc) {
    const evs = st.ev.k === L.src.k ? st.ev.list : [];
    const riv = esc(nice(L.m.rival));
    // Marcadores viejos que quedaron mal guardados (ej. "1-2026" cuando la
    // planilla convirtió "1-1" en fecha): no se muestran.
    const okM = v => /^\d{1,2}\s*-\s*\d{1,2}$/.test(String(v || '').trim()) ? v : '';
    const row = (tag, cls, main, sub, right) => { right = okM(right); return `<div class="vv-ev"><em class="${cls}">${tag}</em><div><b>${main}</b>${sub ? `<small>${sub}</small>` : ''}</div>${right ? `<strong>${esc(right)}</strong>` : ''}</div>`; };
    const jug = (L.m.jugadores || []);
    const asist = jug.filter(j => j.asist > 0);
    if (evs.length) {
      const html = evs.slice().reverse().map(e => {
        const min = e.minuto ? `${esc(e.minuto)} · ` : '';
        if (e.t === 'gol') return row('GOL', 'g', esc(e.nombre), `${min}Gol de Santa Bárbara`, e.marcador);
        if (e.t === 'golRival') return row('GOL', 'r', `Gol de ${riv}`, min.replace(/ · $/, ''), e.marcador);
        if (e.t === 'cambio') return row('CAM', 'c', `Entró ${esc(e.nombre)}`, `${min}${e.porQuien ? `Por ${esc(e.porQuien)}` : 'Cambio'}`.replace(/ · $/, ''));
        if (e.t === 'roja') return row('ROJA', 'r', esc(e.nombre), `${min}Expulsado`.replace(/ · $/, ''));
        if (e.t === 'et') return row('ET', 'n', 'Entretiempo', okM(e.marcador) ? `${esc(e.marcador)} al descanso` : '');
        if (e.t === '2t') return row('2T', 'n', 'Arrancó el segundo tiempo', '');
        return '';
      }).join('');
      const asistTxt = asist.length ? `<div class="vv-note">Asistencias: ${asist.map(j => `${esc(clean(j.nombre))}${j.asist > 1 ? ` ×${j.asist}` : ''}`).join(', ')}</div>` : '';
      return `<div class="vv-card">${html}</div>${asistTxt}`;
    }
    // Sin registro todavía: lo que dice la planilla, agrupado
    const goles = jug.filter(j => j.goles > 0), cambios = jug.filter(j => j.entro), rojas = jug.filter(j => j.rojas > 0);
    let html = '';
    goles.forEach(j => { html += row('GOL', 'g', `${esc(clean(j.nombre))}${j.goles > 1 ? ` ×${j.goles}` : ''}`, 'Gol de Santa Bárbara', ''); });
    if (sc.riv) html += row('GOL', 'r', `${riv}`, `${sc.riv} gol${sc.riv === 1 ? '' : 'es'} del rival`, '');
    cambios.forEach(j => { html += row('CAM', 'c', `Entró ${esc(clean(j.nombre))}`, j.porQuien ? `Por ${esc(clean(j.porQuien))}` : 'Cambio', ''); });
    rojas.forEach(j => { html += row('ROJA', 'r', esc(clean(j.nombre)), 'Expulsado', ''); });
    if (!html) return `<div class="vv-empty">Todavía no pasó nada para contar.<br>Cuando haya goles o cambios, aparecen acá.</div>`;
    const asistTxt = asist.length ? `<div class="vv-note">Asistencias: ${asist.map(j => `${esc(clean(j.nombre))}${j.asist > 1 ? ` ×${j.asist}` : ''}`).join(', ')}</div>` : '';
    return `<div class="vv-card">${html}</div>${asistTxt}`;
  }

  // ── Pestaña "En cancha" ──────────────────────────────────────────────────
  const LADO = { DFI: 0, LI: 0, DFC: 1, DEF: 1, DFD: 2, LD: 2, MI: 0, EI: 0, ATI: 1, MCD: 1, MC: 2, MCO: 3, DC: 2, DEL: 2, ATD: 3, MD: 4, ED: 4 };
  function canchaHtml(L) {
    const jug = (L.m.jugadores || []).filter(j => (j.titular || j.entro) && !j.salio);
    if (!jug.length) return `<div class="vv-empty">Todavía no se cargó el equipo.</div>`;
    const P = j => String(j.pos || '').toUpperCase().trim();
    const isDef = j => /^(DF|LD|LI|DEF)/.test(P(j)), isAtk = j => /^(DC|DEL|ED|EI|ATI|ATD)$/.test(P(j)), isArq = j => P(j) === 'ARQ';
    const lr = a => a.sort((x, y) => (LADO[P(x)] ?? 2) - (LADO[P(y)] ?? 2));
    const arq = jug.filter(isArq), def = lr(jug.filter(isDef)), del = lr(jug.filter(isAtk)), med = lr(jug.filter(j => !isArq(j) && !isDef(j) && !isAtk(j)));
    const dot = j => `<span class="vv-p${j.entro ? ' in' : ''}${isArq(j) ? ' arq' : ''}"><i>${esc(P(j) || '·')}</i><b>${esc(last(j.nombre))}${j.goles ? ` <u>${'●'.repeat(Math.min(j.goles, 3))}</u>` : ''}${j.rojas ? ' <s>■</s>' : ''}</b></span>`;
    const lines = [del, med, def, arq].filter(l => l.length);
    const esquema = L.m.formacionCSB || [def.length, med.length, del.length].filter(Boolean).join('-');
    return `<div class="vv-pitch">${lines.map(l => `<div class="vv-line">${l.map(dot).join('')}</div>`).join('')}</div>
      <div class="vv-note c"><u>●</u> gol · en celeste, los que entraron${esquema ? ` · ${esc(esquema)}` : ''}</div>`;
  }

  // ── Pestaña "Datos" ──────────────────────────────────────────────────────
  function datosHtml(L) {
    const riv = esc(nice(L.m.rival));
    const parciales = L.m.parciales || (L.basic && L.basic.parciales) || '';
    const lugar = L.m.lugar || (L.basic && L.basic.estadio) || '';
    const cond = L.local === 'LOCAL' ? 'Local' : L.local === 'VISITANTE' ? 'Visitante' : L.local === 'NEUTRAL' ? 'Cancha neutral' : '';
    const hora = String(L.m.hora || '').replace(/hs$/i, ' hs');
    return `<div class="vv-grid">
      <div class="vv-box"><span>Contra ${riv}</span><div id="vv-hist" data-rival="${esc(L.m.rival)}" class="vv-hist">…</div></div>
      <div class="vv-box"><span>Arrancó</span><div>${esc(hora || '—')}</div></div>
      ${parciales ? `<div class="vv-box w"><span>Parciales</span><div>${esc(parciales)}</div></div>` : ''}
      ${lugar ? `<div class="vv-box w"><span>Cancha</span><div>${esc(lugar)}${cond ? ` · ${cond}` : ''}</div></div>` : ''}
      ${L.m.formacionRival ? `<div class="vv-box w"><span>Formación de ${riv}</span><div>${esc(L.m.formacionRival)}</div></div>` : ''}
    </div>`;
  }

  // ── Render ───────────────────────────────────────────────────────────────
  function root() {
    let el = document.getElementById('vv');
    if (!el) {
      el = document.createElement('div');
      el.id = 'vv';
      el.setAttribute('role', 'dialog');
      el.setAttribute('aria-label', 'Partido en vivo');
      document.body.appendChild(el);
      el.addEventListener('click', e => {
        const a = e.target.closest('[data-vv]');
        if (!a) return;
        const act = a.dataset.vv;
        if (act === 'close') close();
        else if (act === 'share') share();
        else if (act === 'bell') call('_togglePush');
        else if (act === 'tab') { st.tab = a.dataset.t; render(); }
      });
    }
    return el;
  }

  // Se vuelve a dibujar cada 20s (y cuando llegan eventos): sin esto el
  // relato volvía arriba de todo mientras lo estabas leyendo.
  function render() {
    const el = root();
    const b0 = el.querySelector('.vv-body');
    const y0 = b0 ? b0.scrollTop : 0;
    paint(el);
    const b1 = el.querySelector('.vv-body');
    if (b1 && y0) b1.scrollTop = y0;
  }
  function paint(el) {
    const L = findLive();
    if (!L) {
      el.innerHTML = `<div class="vv-top"><div class="vv-bar"><button class="vv-ic" data-vv="close" aria-label="Volver">${I.back}</button><div class="vv-t"><b>Partido en vivo</b></div><span class="vv-ic ghost"></span></div></div>
        <div class="vv-body"><div class="vv-empty">No hay ningún partido en juego ahora.<br>Cuando arranque uno, lo vas a poder seguir desde acá.</div></div>`;
      return;
    }
    loadEventos(L.src.k);
    const sc = score(L), lbl = clock(L, sc), pct = progress(L, sc, lbl), stk = stakes(L, sc);
    const champ = sc.final && L.src.copa && sc.csb != null && sc.csb > sc.riv;
    const tabs = [['relato', 'Lo que pasó'], ['cancha', 'En cancha'], ['datos', 'Datos']];
    const body = st.tab === 'cancha' ? canchaHtml(L) : st.tab === 'datos' ? datosHtml(L) : relatoHtml(L, sc);
    el.className = champ ? 'champ' : sc.final ? 'fin' : '';
    el.innerHTML = `
      <div class="vv-top">
        <div class="vv-bar">
          <button class="vv-ic" data-vv="close" aria-label="Volver">${I.back}</button>
          <div class="vv-t"><b>${esc(title(L))}</b>
            <small class="${sc.final ? 'f' : ''}">${sc.final ? '' : '<i class="vv-dot"></i>'}${sc.final ? 'FINAL DEL PARTIDO' : `EN VIVO · ${esc(estadoTxt(L, sc))}`}</small></div>
          <button class="vv-ic" data-vv="share" aria-label="Compartir marcador">${I.share}</button>
          ${sc.final ? '' : `<button class="vv-ic g" data-vv="bell" aria-label="Avisame los goles">${I.bell}</button>`}
        </div>
        ${champ ? `<div class="vv-champ">${I.cup}<b>¡Campeones!</b></div>` : ''}
        <div class="vv-score">
          <div class="vv-team">${crestCsb()}<span>Santa Bárbara</span></div>
          <div class="vv-mid"><strong style="color:${color(sc)}">${sc.csb == null ? 'VS' : `${sc.csb}-${sc.riv}`}</strong>${sc.final ? (sc.pen ? `<em>Penales ${sc.pen.csb}-${sc.pen.riv}</em>` : '') : `<em id="vv-clock">${esc(lbl)}</em>`}</div>
          <div class="vv-team">${crestRiv(L.m.rival)}<span>${esc(nice(L.m.rival))}</span></div>
        </div>
        <div class="vv-prog"><i style="width:${pct}%"></i></div>
        ${stk && !champ ? `<div class="vv-stake">${I.cup}<span>${esc(stk)}</span></div>` : ''}
      </div>
      <nav class="vv-tabs">${tabs.map(([k, t]) => `<button data-vv="tab" data-t="${k}" class="${st.tab === k ? 'on' : ''}">${t}</button>`).join('')}</nav>
      <div class="vv-body">${body}<div class="vv-foot">${sc.final ? 'Resultado final' : 'Se actualiza solo cada minuto'}</div></div>`;
    if (st.tab === 'datos') call('_nmbHistLineHtml', L.src.nav, L.m.rival, 'vv-hist');
  }

  function share() {
    const L = findLive(); if (!L) return;
    const sc = score(L);
    const riv = nice(L.m.rival);
    const txt = sc.csb == null ? `Santa Bárbara vs ${riv} · ${title(L)} · en vivo`
      : `${sc.final ? 'Final' : clock(L, sc)} · Santa Bárbara ${sc.csb}-${sc.riv} ${riv} (${title(L)})`;
    const url = location.origin + '/#vivo';
    if (navigator.share) navigator.share({ title: 'Santa Bárbara en vivo', text: txt, url }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(`${txt} ${url}`).then(() => toast('Copiado para compartir')).catch(() => {});
  }
  function toast(t) {
    const el = root(); let x = el.querySelector('.vv-toast');
    if (!x) { x = document.createElement('div'); x.className = 'vv-toast'; el.appendChild(x); }
    x.textContent = t; x.classList.add('on'); setTimeout(() => x.classList.remove('on'), 1800);
  }

  function open() {
    st.open = true;
    document.body.classList.add('vv-open');
    render();
    if (!st.timer) st.timer = setInterval(() => { if (st.open) render(); syncStrip(); }, 20000);
    if (location.hash !== '#vivo') { history.pushState(null, '', '#vivo'); st.pushed = true; }
  }
  function close() {
    st.open = false;
    document.body.classList.remove('vv-open');
    const el = document.getElementById('vv'); if (el) el.remove();
    if (location.hash === '#vivo') {
      if (st.pushed) history.back();
      else history.replaceState(null, '', location.pathname + location.search);
    }
    st.pushed = false;
  }

  // ── Franja "EN VIVO" en el inicio ────────────────────────────────────────
  function stripHtml(L) {
    const sc = score(L);
    const riv = nice(L.m.rival);
    const sc_ = sc.csb == null ? 'VS' : `${sc.csb}-${sc.riv}`;
    return `<span class="vv-dot"></span><span class="t">${sc.final ? 'FINAL' : 'EN VIVO'} · ${esc(title(L))}${sc.final ? '' : ` · ${esc(clock(L, sc))}`}</span><b>CSB ${esc(sc_)} ${esc(String(riv).slice(0, 12))}</b>`;
  }
  // Corre cada 1 s al entrar y después cada 20 s: solo se toca la página (y se
  // protege el scroll) si la franja tiene que aparecer o desaparecer. Antes se
  // corría la protección de scroll en cada pasada y, en el celular, peleaba
  // con el dedo: la página se trababa y saltaba arriba/abajo.
  function syncStrip() {
    const L = findLive();
    const homes = [document.querySelector('.v3-home'), document.getElementById('v3-mhome')].filter(Boolean);
    const cambia = homes.some(h => !!h.querySelector(':scope > .vv-strip') !== !!L);
    if (cambia && window._csbKeepScroll) return window._csbKeepScroll(syncStripRaw);
    return syncStripRaw();
  }
  function syncStripRaw() {
    const L = findLive();
    const homes = [document.querySelector('.v3-home'), document.getElementById('v3-mhome')].filter(Boolean);
    homes.forEach(h => {
      let s = h.querySelector(':scope > .vv-strip');
      if (!L) { if (s) s.remove(); return; }
      if (!s) {
        s = document.createElement('button');
        s.type = 'button'; s.className = 'vv-strip';
        s.addEventListener('click', open);
        h.prepend(s);
      }
      s.classList.toggle('fin', score(L).final);
      const html = stripHtml(L);
      if (s.innerHTML !== html) s.innerHTML = html;
    });
  }

  function route() {
    if (location.hash === '#vivo') { if (!st.open) open(); }
    else if (st.open) { st.open = false; document.body.classList.remove('vv-open'); const el = document.getElementById('vv'); if (el) el.remove(); }
  }
  window.addEventListener('hashchange', route);
  window.addEventListener('popstate', route);
  // Los datos llegan después del primer render (loadLiveData) — se reintenta
  // un rato y después queda el ciclo de 20s.
  let tries = 0;
  const boot = setInterval(() => { syncStrip(); if (location.hash === '#vivo' && !st.open) open(); if (++tries > 30) clearInterval(boot); }, 1000);
  setInterval(syncStrip, 20000);
  // El inicio se vuelve a dibujar cada vez que llegan datos nuevos y se lleva
  // la franja puesta — se vuelve a poner (una vez por frame, como mucho).
  let moQueued = false;
  const missingStrip = () => [document.querySelector('.v3-home'), document.getElementById('v3-mhome')]
    .some(h => h && !h.querySelector(':scope > .vv-strip'));
  const mo = new MutationObserver(() => {
    if (moQueued) return;
    moQueued = true;
    requestAnimationFrame(() => { moQueued = false; if (missingStrip() && findLive()) syncStrip(); });
  });
  mo.observe(document.body, { childList: true, subtree: true });

  window.csbVivo = { open, close, _find: findLive, _render: render };
})();
