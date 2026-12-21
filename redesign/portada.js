/* ════════════════════════════════════════════════════════════════════
   Portada del Inicio (compu y celular)
   · Día de partido: la ficha grande del partido de hoy (o en vivo).
   · El resto del tiempo: rota entre los títulos del club con sus fotos.
   · "Tus juegos": resumen del Prode, Gran DT y Figura para el usuario.
   · "Dato del día": un récord de El Nido que cambia cada día.
   Para sumar fotos: agregarlas en fotos/portada/ y a las listas de abajo.
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const TZ = 'America/Argentina/Buenos_Aires';
  const V = '3';
  const foto = n => `/fotos/portada/${n}.webp?v=${V}`;

  // ── Títulos que rotan en la portada (en este orden) ──
  const TITULOS = [
    { id: 'bicampeon26', equipo: 'a', kicker: 'Temporada 2026 · Primera A', titulo: 'Bicampeón',
      texto: 'Ganó el Clausura AIFA A con 33 puntos y la Copa Challenger ante Regatas por penales.',
      fotos: ['clausura26-1', 'challenger26-1', 'clausura26-3', 'challenger26-2', 'clausura26-5', 'challenger26-3', 'clausura26-4', 'clausura26-2'],
      botones: [{ t: 'Ver el Clausura', nav: 'torneo', sq: 'a', torneo: 'actual', main: true }, { t: 'Ver la final de la Challenger', nav: 'torneo', sq: 'a', torneo: 'challenger-2026a' }] },
  ];
  // Fotos de fondo al entrar a cada torneo ganado (Todos los torneos)
  const FONDOS = {
    actual: { soloA: true, kicker: 'Primera A · Campeón', titulo: 'Clausura AIFA A 2026', fotos: ['clausura26-1', 'clausura26-3', 'clausura26-5', 'clausura26-4', 'clausura26-2'] },
    'challenger-2026a': { kicker: 'Primera A · Campeón', titulo: 'Copa Challenger 2026', fotos: ['challenger26-1', 'challenger26-2', 'challenger26-3'] },
    'apertura-2024d-b': { kicker: 'Primera B · Campeón', titulo: 'Apertura AIFA D 2024', fotos: ['aperturaD24-1', 'aperturaD24-2'] },
    'clausura-2024c-b': { kicker: 'Primera B · Ascenso', titulo: 'Clausura AIFA C 2024', fotos: ['ascensoC24-1', 'ascensoC24-2'] },
  };
  // Fotos para los días de partido de cada plantel (rotan por fecha)
  const FOTOS_PARTIDO = {
    a: ['partidoA-01', 'clausura26-4', 'partidoA-02', 'partidoA-03', 'clausura26-3', 'partidoA-04', 'partidoA-05', 'challenger26-3',
        'partidoA-06', 'partidoA-07', 'clausura26-1', 'partidoA-08', 'partidoA-09', 'clausura26-5', 'partidoA-10', 'partidoA-11'],
    b: ['partidoB-09', 'partidoB-03', 'partidoB-08', 'partidoB-02', 'partidoB-10', 'partidoB-04', 'partidoB-07', 'partidoB-05', 'partidoB-01', 'partidoB-06'],
  };
  // Posición de cada foto (para que la cara/el grupo no quede tapado por el texto)
  const POS = { 'partidoB-01': 'center 45%', 'partidoB-05': 'center 60%', 'partidoB-06': 'center 60%', 'partidoB-07': 'center 35%', 'partidoA-05': 'center 55%', 'partidoA-02': 'center 45%', 'clausura26-2': 'center 30%', 'aperturaD24-1': 'center 68%', 'aperturaD24-2': 'center 63%', 'ascensoC24-1': 'center 75%', 'ascensoC24-2': 'center 85%' };

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safe = f => { try { return f(); } catch (e) { return undefined; } };
  const hoyAR = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
  const diaAR = d => d.toLocaleDateString('en-CA', { timeZone: TZ });
  const dataDe = k => safe(() => k === 'a' ? DATA_A : DATA_B);
  const diaDelAnio = () => { const h = hoyAR(); const d = new Date(h + 'T12:00:00Z'); return Math.floor((d - new Date(h.slice(0, 4) + '-01-01T12:00:00Z')) / 864e5); };
  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const IC = {
    note: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 9h18M8 13h2M14 13h2M8 16.5h2M14 16.5h2"/>',
    grid: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M12 3v18M3 12h18"/>',
    star: '<path d="m12 3 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.4 6.8 19.1l1-5.8-4.3-4.1 5.9-.8z"/>',
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6"/>',
    arrow: '<path d="M9 6l6 6-6 6"/>', left: '<path d="M15 6l-6 6 6 6"/>',
  };
  const svg = (k, s) => `<svg width="${s || 18}" height="${s || 18}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;

  // ── ¿Hay partido hoy? ──
  function partidoHoy() {
    const hoy = hoyAR(); const out = [];
    ['a', 'b'].forEach(k => {
      const live = safe(() => _liveMatchInfo(dataDe(k), k));
      if (live && live.isLive) { out.push(Object.assign({ k, vivo: true }, live)); return; }
      const next = k === 'a' ? safe(() => _primeraANextMatch()) : safe(() => _teamNextMatch(dataDe('b'), 'b'));
      if (next && next.dt && diaAR(next.dt) === hoy) out.push(Object.assign({ k }, next));
    });
    // En vivo primero; si no, el que empieza antes
    return out.sort((x, y) => (y.vivo ? 1 : 0) - (x.vivo ? 1 : 0) || ((x.dt ? x.dt.getTime() : 0) - (y.dt ? y.dt.getTime() : 0)));
  }
  function falta(dt) {
    const ms = dt.getTime() - Date.now(); if (ms <= 0) return 'Por empezar';
    const h = Math.floor(ms / 36e5), m = Math.floor(ms / 6e4) % 60;
    return h ? `Faltan ${h} h ${m} min` : `Faltan ${Math.max(1, m)} min`;
  }

  // ── Dibujo ──
  const st = { i: 0, fotoIdx: {}, timer: null, els: new Set() };
  function fotoDe(t) {
    const n = st.fotoIdx[t.id] != null ? st.fotoIdx[t.id] : (diaDelAnio() % t.fotos.length);
    st.fotoIdx[t.id] = n; return t.fotos[n % t.fotos.length];
  }
  function boton(b) {
    const cls = `pt-btn${b.main ? ' main' : ''}`;
    if (b.href) return `<a class="${cls}" href="${esc(b.href)}" target="_blank" rel="noopener">${esc(b.t)}</a>`;
    const attrs = b.nav ? `data-nav="${b.nav}"${b.sq ? ` data-sq-target="${b.sq}"` : ''}${b.torneo ? ` data-torneo="${esc(b.torneo)}"` : ''}` : b.act ? `data-pt-act="${b.act}"${b.v ? ` data-v="${esc(b.v)}"` : ''}` : '';
    return `<button class="${cls}" ${attrs}>${esc(b.t)}</button>`;
  }
  function slideTitulo(t) {
    const f = fotoDe(t);
    return { f, pos: POS[f] || 'center 35%', html: `<span class="pt-kick">${esc(t.kicker)}</span><h2 class="pt-title">${t.titulo}</h2><p class="pt-text">${esc(t.texto)}</p><div class="pt-btns">${t.botones.map(boton).join('')}</div>` };
  }
  function slidePartido(m, otros) {
    const fotos = FOTOS_PARTIDO[m.k] || FOTOS_PARTIDO.a;
    const f = fotos[diaDelAnio() % fotos.length];
    const vis = /visit/i.test(m.local || '');
    const crest = safe(() => _crestImgHtml(m.rival)) || `<b>${esc(String(m.rival || '?').slice(0, 1))}</b>`;
    const us = `<span class="pt-team"><span class="pt-crest"><img src="/logo-csb.webp" alt=""></span><b>Santa Bárbara</b></span>`;
    const rv = `<span class="pt-team"><span class="pt-crest">${crest}</span><b>${esc(m.rival)}</b></span>`;
    const centro = m.vivo
      ? `<span class="pt-vs live"><b>${esc(m.marcadorTxt || 'VS')}</b><small>${esc(m.final ? 'Final' : (m.clockLabel || 'En vivo'))}</small></span>`
      : `<span class="pt-vs"><b>${esc(m.hora ? String(m.hora).replace(/hs?$/i, '') : 'Hoy')}</b><small>${m.dt ? esc(falta(m.dt)) : 'Horario a confirmar'}</small></span>`;
    const maps = safe(() => _mapsUrlFor(m));
    const fechaTxt = m.etiqueta || (m.fecha ? `Fecha ${m.fecha}` : '');
    const botones = m.vivo
      ? [{ t: 'Seguir el partido en vivo', act: 'vivo', main: true }]
      : [maps ? { t: 'Cómo llegar', href: maps, main: true } : null, { t: 'Ver la previa', act: 'previa' }, { t: 'Pronosticá el partido', act: 'prode' }].filter(Boolean);
    const tambien = otros.length ? `<p class="pt-also">También hoy: ${otros.map(o => `Primera ${o.k.toUpperCase()} vs ${esc(o.rival)}${o.vivo ? ` (${esc(o.marcadorTxt || 'en vivo')})` : o.hora ? ` a las ${esc(String(o.hora).replace(/hs?$/i, ''))}` : ''}`).join(' · ')}</p>` : '';
    return { f, pos: POS[f] || 'center 40%', partido: m, html: `<span class="pt-kick live"><i></i>${m.vivo ? 'En vivo' : 'Hoy juega'} Primera ${m.k.toUpperCase()}${fechaTxt ? ' · ' + esc(fechaTxt) : ''}</span>
        <h2 class="pt-title">vs ${esc(m.rival)}</h2>
        ${m.lugar ? `<p class="pt-text">${esc(m.lugar)}${vis ? '' : /neutral/i.test(m.local || '') ? ' · cancha neutral' : ' · de local'}</p>` : ''}
        <div class="pt-match">${vis ? rv + centro + us : us + centro + rv}</div>
        ${tambien}
        <div class="pt-btns">${botones.map(boton).join('')}</div>` };
  }
  function slides() {
    const hoy = partidoHoy();
    if (hoy.length) return { dia: true, lista: [slidePartido(hoy[0], hoy.slice(1))] };
    return { dia: false, lista: TITULOS.map(slideTitulo) };
  }
  function pintar(el) {
    const s = slides(); const n = s.lista.length;
    if (st.i >= n) st.i = 0;
    const cur = s.lista[st.i];
    const key = (s.dia ? 'dia|' : 'tit|') + st.i + '|' + cur.f + '|' + cur.html;
    if (el.__key === key) return;
    // Mismo slide, otra foto: fundido suave en vez de redibujar todo
    if (el.__html === cur.html && el.__n === n && n === 1) {
      const media = el.querySelector('.pt-media');
      if (media) {
        el.__key = key;
        const img = new Image(); img.alt = ''; img.style.objectPosition = cur.pos;
        img.onload = () => { media.appendChild(img); requestAnimationFrame(() => requestAnimationFrame(() => {
          [...media.children].forEach(x => { if (x !== img) x.classList.remove('on'); }); img.classList.add('on');
          setTimeout(() => [...media.children].forEach(x => { if (x !== img) x.remove(); }), 1500); })); };
        img.src = foto(cur.f);
        return;
      }
    }
    el.__key = key; el.__html = cur.html; el.__n = n;
    el.classList.toggle('is-dia', s.dia);
    el.innerHTML = `<div class="pt-media">${s.lista.map((x, i) => `<img src="${foto(x.f)}" alt="" style="object-position:${x.pos}" class="${i === st.i ? 'on' : ''}" ${i === st.i ? '' : 'loading="lazy"'}>`).join('')}</div>
      <div class="pt-shade"></div>
      <div class="pt-body" aria-live="polite">${cur.html}</div>
      ${n > 1 ? `<div class="pt-nav"><button class="pt-arrow" data-pt-act="prev" aria-label="Anterior">${svg('left', 18)}</button>
        <div class="pt-dots" role="tablist" aria-label="Títulos">${s.lista.map((x, i) => `<button role="tab" aria-selected="${i === st.i}" aria-label="${i + 1} de ${n}" class="${i === st.i ? 'on' : ''}" data-pt-act="ir" data-v="${i}"></button>`).join('')}</div>
        <button class="pt-arrow" data-pt-act="next" aria-label="Siguiente">${svg('arrow', 18)}</button></div>` : ''}`;
    el.__partido = cur.partido || null;
  }
  function ir(i, manual) {
    const n = slides().lista.length; if (!n) return;
    const prev = st.i; st.i = (i + n) % n;
    // Al volver a un título, mostrar otra de sus fotos
    if (manual === 'rot' && (st.i !== prev || n === 1)) { const t = TITULOS[st.i]; if (t) st.fotoIdx[t.id] = ((st.fotoIdx[t.id] || 0) + 1) % t.fotos.length; }
    st.els.forEach(el => { if (el.isConnected) pintar(el); else st.els.delete(el); });
  }
  function arrancar() {
    clearInterval(st.timer);
    if (reduce()) return;
    st.timer = setInterval(() => {
      if (document.hidden || [...st.els].some(el => el.matches(':hover') || el.contains(document.activeElement))) return;
      if (slides().dia) return;
      ir(st.i + 1, 'rot');
    }, 7000);
  }
  function onClick(e) {
    const b = e.target.closest('[data-pt-act]'); if (!b) return;
    const a = b.dataset.ptAct; const el = e.currentTarget;
    if (a === 'next') { ir(st.i + 1); arrancar(); }
    else if (a === 'prev') { ir(st.i - 1); arrancar(); }
    else if (a === 'ir') { ir(Number(b.dataset.v)); arrancar(); }
    else if (a === 'challenger') { if (typeof window.openChallenger === 'function') window.openChallenger(); }
    else if (a === 'vivo') { if (window.csbVivo) window.csbVivo.open(); }
    else if (a === 'prode') { location.hash = 'juegos/prode'; }
    else if (a === 'previa') { const m = el.__partido; if (m && typeof window.goToMatchFecha === 'function') window.goToMatchFecha(m.navKey || m.k, m.locator != null ? m.locator : m.fecha); }
    else return;
    e.stopPropagation();
  }
  function swipe(el) {
    let x0 = null, y0 = null;
    el.addEventListener('touchstart', e => { const t = e.touches[0]; x0 = t.clientX; y0 = t.clientY; }, { passive: true });
    el.addEventListener('touchend', e => {
      if (x0 == null) return; const t = e.changedTouches[0]; const dx = t.clientX - x0, dy = t.clientY - y0; x0 = null;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.4 && !slides().dia) { ir(st.i + (dx < 0 ? 1 : -1)); arrancar(); }
    }, { passive: true });
  }
  function mount(el) {
    if (!el) return;
    if (!el.__pt) { el.__pt = true; el.classList.add('pt'); el.addEventListener('click', onClick); swipe(el); }
    st.els.add(el); pintar(el); arrancar();
  }

  // ── Tus juegos ──
  const JUEGOS = [
    { k: 'prode', t: 'Prode', ic: 'note', c: 'gold', mod: () => window.csbProde },
    { k: 'gdt', t: 'Gran DT', ic: 'grid', c: 'green', mod: () => window.csbGdt },
    { k: 'figura', t: 'Figura del partido', ic: 'star', c: 'blue', mod: () => window.csbFigura },
  ];
  let precargado = false;
  function precargar() {
    // Con sesión iniciada, carga los juegos en segundo plano para mostrar tu estado
    const c = window.csbCuenta; if (precargado || !c || !c.estado().conectado) return;
    precargado = true;
    const box = document.createElement('div'); box.hidden = true; box.id = 'pt-juegos-bg'; document.body.appendChild(box);
    const mk = () => { const d = document.createElement('div'); box.appendChild(d); return d; };
    safe(() => window.csbProde && window.csbProde.mount(mk()));
    safe(() => window.csbGdt && window.csbGdt.mount(mk()));
    safe(() => window.csbFigura && window.csbFigura.mountJuegos(mk()));
  }
  function tusJuegosHtml() {
    const c = window.csbCuenta; const e = c ? c.estado() : {};
    const filas = JUEGOS.map(j => {
      const m = j.mod(); const r = m && m.resumen ? safe(() => m.resumen()) : null;
      return `<a class="tj-row tj-${j.c}" href="#juegos/${j.k}"><span class="tj-ic">${svg(j.ic, 20)}</span>
        <span class="tj-t"><small>${j.t}</small><b>${esc(r ? r.main : 'Cargando…')}</b>${r && r.sub ? `<em>${esc(r.sub)}</em>` : ''}</span>
        ${r && r.badge ? `<span class="tj-badge">${esc(r.badge)}</span>` : ''}<span class="tj-go">${svg('arrow', 16)}</span></a>`;
    }).join('');
    const yo = e.conectado && e.perfil ? `<span class="tj-me">${c.foto && c.foto(e.perfil) ? `<img src="${esc(c.foto(e.perfil))}" alt="">` : ''}${esc((e.perfil.nombre || '').split(' ')[0])}</span>` : '';
    const cta = !e.conectado && e.listo ? `<a class="tj-cta" href="#perfil">Entrá con tu cuenta para jugar ›</a>` : '';
    return `<div class="tj-head"><b>Tus juegos</b>${yo}</div><div class="tj-rows">${filas}</div>${cta}`;
  }
  const tjEls = new Set();
  function mountJuegos(el) { if (!el) return; tjEls.add(el); el.classList.add('tj'); el.innerHTML = tusJuegosHtml(); precargar(); }
  function refrescarJuegos() { tjEls.forEach(el => { if (el.isConnected) el.innerHTML = tusJuegosHtml(); else tjEls.delete(el); }); }
  document.addEventListener('csb-juegos', refrescarJuegos);

  // ── Dato del día ──
  function datoDelDia() {
    const l = safe(() => window._nidoGetMerged && window._nidoGetMerged()) || [];
    if (!l.length) return null;
    const lider = k => { const max = Math.max(...l.map(p => p[k] || 0)); if (!max) return null; return { max, quienes: l.filter(p => (p[k] || 0) === max) }; };
    const nombres = q => q.length === 1 ? q[0].nombre : q.slice(0, -1).map(p => p.nombre).join(', ') + ' y ' + q[q.length - 1].nombre;
    const opciones = [];
    const g = lider('goles'); if (g) opciones.push({ p: g.quienes[0], txt: g.quienes.length > 1 ? `<b>${esc(nombres(g.quienes))}</b> comparten el récord de goles del club: <em>${g.max}</em>.` : `<b>${esc(g.quienes[0].nombre)}</b> es el máximo goleador de la historia del club: <em>${g.max} goles</em> en ${g.quienes[0].pj} partidos.` });
    const a = lider('asist'); if (a) opciones.push({ p: a.quienes[0], txt: a.quienes.length > 1 ? `<b>${esc(nombres(a.quienes))}</b> comparten el récord de asistencias: <em>${a.max}</em>.` : `<b>${esc(a.quienes[0].nombre)}</b> es el que más asistencias dio en la historia del club: <em>${a.max}</em>.` });
    const pj = lider('pj'); if (pj) opciones.push({ p: pj.quienes[0], txt: pj.quienes.length > 1 ? `<b>${esc(nombres(pj.quienes))}</b> comparten el récord de partidos: <em>${pj.max}</em>.` : `<b>${esc(pj.quienes[0].nombre)}</b> es el jugador con más partidos en el club: <em>${pj.max}</em>.` });
    const ga = lider('gmas'); if (ga && ga.quienes.length === 1) { const p = ga.quienes[0]; opciones.push({ p, txt: `<b>${esc(p.nombre)}</b> tiene el récord de goles más asistencias: <em>${ga.max}</em> (${p.goles} goles y ${p.asist} asistencias).` }); }
    const t = lider('titulos'); if (t) opciones.push({ p: t.quienes[0], txt: t.quienes.length > 1 ? `<b>${esc(nombres(t.quienes.slice(0, 4)))}${t.quienes.length > 4 ? ' y otros' : ''}</b> son los que más títulos ganaron con el club: <em>${t.max}</em>.` : `<b>${esc(t.quienes[0].nombre)}</b> es el jugador con más títulos en el club: <em>${t.max}</em>.` });
    if (!opciones.length) return null;
    return opciones[diaDelAnio() % opciones.length];
  }
  function datoHtml() {
    const d = datoDelDia(); if (!d) return '';
    const f = window._playerAvatarInner && window._playerAvatarInner(d.p.nombre);
    return `<div class="dd-head">${svg('spark', 16)}<span>Dato del día</span></div>
      <button class="dd-body" data-player="${esc(d.p.nombre)}">${f ? `<span class="dd-ph">${f}</span>` : ''}<p>${d.txt}</p></button>`;
  }

  // ── Foto de fondo en los torneos ganados ──
  const fondoIdx = {};
  function quitarFondos() { document.querySelectorAll('.tf-hero').forEach(x => x.remove()); }
  function ponerFondo(key) {
    quitarFondos();
    const cfg = FONDOS[key]; if (!cfg) return;
    if (cfg.soloA && safe(() => currentData !== DATA_A)) return;
    const panel = document.querySelector('#app .panel.active'); if (!panel) return;
    fondoIdx[key] = fondoIdx[key] == null ? Math.floor(Math.random() * cfg.fotos.length) : (fondoIdx[key] + 1) % cfg.fotos.length;
    const pintarFoto = el => { const f = cfg.fotos[fondoIdx[key]]; el.querySelector('img').src = foto(f); el.querySelector('img').style.objectPosition = POS[f] || 'center 35%'; };
    const el = document.createElement('section');
    el.className = 'tf-hero'; el.dataset.key = key;
    el.innerHTML = `<img alt="" src=""><div class="tf-shade"></div><div class="tf-body"><span class="pt-kick">${esc(cfg.kicker)}</span><h2>${esc(cfg.titulo)}</h2></div>
      ${cfg.fotos.length > 1 ? `<button class="tf-next" aria-label="Ver otra foto">${svg('arrow', 18)}</button>` : ''}`;
    pintarFoto(el);
    const b = el.querySelector('.tf-next');
    if (b) b.addEventListener('click', () => { fondoIdx[key] = (fondoIdx[key] + 1) % cfg.fotos.length; pintarFoto(el); });
    panel.insertBefore(el, panel.firstChild);
  }
  function engancharTorneos(n) {
    const sh = window.showHistoricoTorneo, st2 = window.showTorneoTerminado;
    if (typeof sh !== 'function') { if ((n || 0) < 40) setTimeout(() => engancharTorneos((n || 0) + 1), 250); return; }
    if (!sh.__tf) {
      const w = function (key) { const r = sh.apply(this, arguments); safe(() => ponerFondo(key)); return r; };
      w.__tf = true; Object.keys(sh).forEach(k => { w[k] = sh[k]; }); window.showHistoricoTorneo = w;
    }
    if (typeof st2 === 'function' && !st2.__tf) {
      const w2 = function () { const r = st2.apply(this, arguments); safe(() => ponerFondo('actual')); return r; };
      w2.__tf = true; Object.keys(st2).forEach(k => { w2[k] = st2[k]; }); window.showTorneoTerminado = w2;
    }
    // Al ir a cualquier otra vista, se saca la foto
    ['showTab', 'showTorneo', 'openSection', 'goBack', 'showJugSub', 'goToPlayer'].forEach(name => {
      const f = window[name]; if (typeof f !== 'function' || f.__tfq) return;
      const w3 = function () { quitarFondos(); return f.apply(this, arguments); };
      w3.__tfq = true; Object.keys(f).forEach(k => { w3[k] = f[k]; }); window[name] = w3;
    });
  }
  setTimeout(engancharTorneos, 600);

  window.csbPortada = { mount, mountJuegos, refrescarJuegos, datoHtml, _slides: slides };
  // Re-evalúa cada minuto (para que el día del partido cambie solo y la cuenta regresiva avance)
  setInterval(() => st.els.forEach(el => { if (el.isConnected) pintar(el); }), 60000);
  window.matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change', arrancar);
  // Al entrar o salir de la cuenta, cambia "Tus juegos"
  let hook = 0;
  (function engancharCuenta() {
    const c = window.csbCuenta;
    if (c && c.onChange) { c.onChange(() => { precargar(); refrescarJuegos(); }); return; }
    if (hook++ < 40) setTimeout(engancharCuenta, 250);
  })();
})();
