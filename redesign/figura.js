/* ════════════════════════════════════════════════════════════════════
   Figura del partido (Etapa 3)
   · Agrega la votación a la ficha de cada partido jugado del torneo actual
     (Fecha a Fecha de Primera A y B).
   · window.csbFigura.mountJuegos(el) dibuja la sección de la página Juegos.
   · window.csbFigura.vecesFigura(nombre) → cuántas veces ganó (para fichas).
   Datos en Supabase: tabla figura_votos + vista figura_conteo
   (ver supabase/figura.sql). Usa la sesión de redesign/cuenta.js.
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const TZ = 'America/Argentina/Buenos_Aires';
  const DIAS_ABIERTA = 3;           // cierra a las 23:59 del 3er día después del partido
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cuenta = () => window.csbCuenta || null;
  const client = () => { const c = cuenta(); return c && c.client ? c.client() : null; };
  const est = () => { const c = cuenta(); return c ? c.estado() : { listo: false, conectado: false }; };
  const hoyAR = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });   // 'YYYY-MM-DD'
  const sumarDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const fechaCorta = iso => { const d = new Date(iso + 'T12:00:00Z'); return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`; };

  function datos(eq) {
    try {
      if (eq === 'a' && typeof DATA_A !== 'undefined') return DATA_A;
      if (eq === 'b' && typeof DATA_B !== 'undefined') return DATA_B;
    } catch (e) {}
    return null;
  }

  // 'dd/mm' (sin año) → 'YYYY-MM-DD'. El torneo cae dentro de un mismo año.
  function isoDe(dia) {
    const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(String(dia || '').trim());
    if (!m) return null;
    const hoy = hoyAR(); let y = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : Number(hoy.slice(0, 4));
    const mes = Number(m[2]);
    if (!m[3] && mes > Number(hoy.slice(5, 7)) + 1) y -= 1;   // p. ej. en enero mirando un partido de diciembre
    return `${y}-${String(mes).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
  }

  // Partido del torneo actual a partir del "detail" de la ficha
  function partidoDe(detail) {
    if (!detail) return null;
    let eq = null;
    ['a', 'b'].forEach(k => { const d = datos(k); if (d && (d.apertura || []).includes(detail)) eq = k; });
    if (!eq) return null;
    return armarPartido(eq, detail);
  }
  // Resultado con los goles de Santa Bárbara primero (la planilla lo guarda local-visitante)
  function resultadoCSB(eq, detail) {
    if (!detail.resultado) return null;
    try {
      const d = datos(eq); const pm = ((d && d.partidos) || []).find(x => String(x.fecha) === String(detail.fecha));
      const g = window._csbGoles ? window._csbGoles(Object.assign({}, detail, { local: detail.local || (pm && pm.local) })) : null;
      if (g && g.csb != null && g.riv != null) return g.csb + '-' + g.riv;
    } catch (e) {}
    return detail.resultado;
  }
  function armarPartido(eq, detail) {
    const fecha = isoDe(detail.dia); if (!fecha) return null;
    const jugo = (detail.jugadores || []).filter(j => j.titular || j.entro);
    return {
      id: `${eq}-${fecha}`, equipo: eq, fecha, rival: detail.rival || '', nFecha: detail.fecha,
      resultado: resultadoCSB(eq, detail), jugado: detail.resultado != null && detail.resultado !== '' && !detail.estadoVivo,
      jugadores: jugo.map(j => ({ nombre: j.nombre, pos: j.pos || '', goles: j.goles || 0, asist: j.asist || 0, titular: !!j.titular })),
    };
  }
  function partidosTorneo(eq) {
    const d = datos(eq); if (!d) return [];
    return (d.apertura || []).map(m => armarPartido(eq, m)).filter(p => p && p.jugado);
  }

  // ── Estado de cada partido ──
  const cache = {};       // id → { conteo:[{jugador,votos}], mio, reabierta, cargado, cargando }
  const ui = {};          // id → { sel, cambiando, enviando, error }
  function abierta(p) {
    const c = cache[p.id];
    if (c && c.reabierta && new Date(c.reabierta) > new Date()) return true;
    const hoy = hoyAR();
    return p.jugado && hoy >= p.fecha && hoy <= sumarDias(p.fecha, DIAS_ABIERTA);
  }
  function cierreTxt(p) {
    const c = cache[p.id];
    if (c && c.reabierta && new Date(c.reabierta) > new Date()) {
      const d = new Date(c.reabierta);
      return `Reabierta hasta el ${d.toLocaleDateString('es-AR', { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short' })} a las ${d.toLocaleTimeString('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })}`;
    }
    return `Cierra el ${fechaCorta(sumarDias(p.fecha, DIAS_ABIERTA))} a las 23:59`;
  }

  async function cargar(p, forzar) {
    const c = client(); if (!c) return;
    const s = cache[p.id] || (cache[p.id] = { conteo: [], mio: null, reabierta: null, cargado: false });
    if (s.cargando || (s.cargado && !forzar)) return;
    s.cargando = true;
    try {
      const e = est();
      const [cnt, ab, mio] = await Promise.all([
        c.from('figura_conteo').select('jugador,votos,votos_plantel').eq('partido_id', p.id).then(r => r.error ? c.from('figura_conteo').select('jugador,votos').eq('partido_id', p.id) : r),
        c.from('figura_abiertas').select('hasta').eq('partido_id', p.id).maybeSingle(),
        e.conectado ? c.from('figura_votos').select('jugador').eq('partido_id', p.id).maybeSingle() : Promise.resolve({ data: null }),
      ]);
      s.conteo = (cnt.data || []).sort((x, y) => y.votos - x.votos || x.jugador.localeCompare(y.jugador, 'es'));
      s.reabierta = ab.data ? ab.data.hasta : null;
      s.mio = mio.data ? mio.data.jugador : null;
      s.cargado = true;
      s.error = cnt.error ? 'No pudimos cargar la votación.' : '';
    } catch (err) { s.error = 'No pudimos cargar la votación.'; }
    s.cargando = false;
    repintar(p.id);
    document.dispatchEvent(new Event('csb-juegos'));
  }

  // ── Dibujo ──
  const PARTIDOS = {};    // id → partido (para los eventos)
  function foto(nombre) {
    const f = window._playerAvatarInner && window._playerAvatarInner(nombre);
    if (f) return f;
    const ini = String(nombre || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    return `<span class="fg-ini">${esc(ini)}</span>`;
  }
  const ESTRELLA = '<svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="m12 2.6 2.9 6 6.5.8-4.8 4.5 1.2 6.5L12 17.3l-5.8 3.1 1.2-6.5L2.6 9.4l6.5-.8z"/></svg>';

  function htmlBox(p, opts) {
    PARTIDOS[p.id] = p;
    const s = cache[p.id]; const u = ui[p.id] || (ui[p.id] = {});
    const e = est(); const ab = abierta(p);
    const titulo = opts && opts.conPartido
      ? `<span class="fg-match">Primera ${p.equipo.toUpperCase()} · ${isNaN(Number(p.nFecha)) ? esc(p.nFecha) : 'Fecha ' + esc(p.nFecha)} · vs ${esc(p.rival)}${p.resultado ? ` <b>${esc(p.resultado)}</b>` : ''}</span>` : '';
    const chip = ab ? `<span class="fg-chip on">Votación abierta</span>` : `<span class="fg-chip">Cerrada</span>`;
    let cuerpo = '';
    if (!s || !s.cargado) cuerpo = `<p class="fg-fine">${s && s.error ? esc(s.error) : 'Cargando…'}</p>`;
    else if (ab && (!s.mio || u.cambiando)) cuerpo = htmlVotar(p, s, u, e);
    else cuerpo = htmlResultados(p, s, ab);
    const admin = e.admin && s && s.cargado ? htmlAdmin(p, s, ab) : '';
    return `<section class="fg-box${ab ? ' is-open' : ''}" data-fg-box="${esc(p.id)}">
        <div class="fg-head"><span class="fg-ic">${ESTRELLA}</span><span class="fg-tt"><b>Figura del partido</b>${titulo}</span>${chip}</div>
        ${cuerpo}${admin}
      </section>`;
  }

  function htmlVotar(p, s, u, e) {
    const yo = e.perfil && e.perfil.jugador;
    const lista = p.jugadores.filter(j => j.nombre !== yo);
    if (!lista.length) return `<p class="fg-fine">Todavía no está cargada la formación de este partido.</p>`;
    const items = lista.map(j => {
      const extra = [j.goles ? `${j.goles} ${j.goles === 1 ? 'gol' : 'goles'}` : '', j.asist ? `${j.asist} asist.` : ''].filter(Boolean).join(' · ') || (j.titular ? j.pos : 'Entró');
      return `<button class="fg-pl${u.sel === j.nombre ? ' sel' : ''}" data-fg="elegir" data-fg-id="${esc(p.id)}" data-n="${esc(j.nombre)}" ${e.conectado ? '' : 'disabled'}>
          <span class="fg-av">${foto(j.nombre)}</span><span class="fg-pn">${esc(j.nombre)}</span><small>${esc(extra)}</small></button>`;
    }).join('');
    const pie = !e.conectado
      ? `<div class="fg-foot"><p class="fg-fine">Para votar tenés que entrar con tu cuenta.</p><button class="fg-btn" data-fg="entrar">Entrar para votar</button></div>`
      : `<div class="fg-foot">${u.error ? `<p class="fg-err">${esc(u.error)}</p>` : ''}
          <button class="fg-btn" data-fg="votar" data-fg-id="${esc(p.id)}" ${!u.sel || u.enviando ? 'disabled' : ''}>${u.enviando ? 'Votando…' : u.sel ? `Votar a ${esc(u.sel)}` : 'Elegí un jugador'}</button>
          ${u.cambiando ? `<button class="fg-link" data-fg="no-cambiar" data-fg-id="${esc(p.id)}">Cancelar</button>` : ''}
          <p class="fg-fine">${esc(cierreTxt(p))}. Podés cambiar tu voto hasta que cierre.</p></div>`;
    return `<p class="fg-q">¿Quién fue el mejor de Santa Bárbara?</p><div class="fg-grid">${items}</div>${pie}`;
  }

  function htmlResultados(p, s, ab) {
    const total = s.conteo.reduce((a, x) => a + x.votos, 0);
    if (!total) return ab ? '' : `<p class="fg-fine">Este partido no tuvo votos.</p>`;
    const max = s.conteo[0].votos;
    const ganadores = s.conteo.filter(x => x.votos === max);
    const top = ab ? s.conteo.slice(0, 6) : s.conteo.slice(0, 5);
    const ganador = !ab ? `<div class="fg-win">
        <span class="fg-win-av">${foto(ganadores[0].jugador)}</span>
        <span class="fg-win-t"><small>${ganadores.length > 1 ? 'Figuras (empate)' : 'Figura del partido'}</small><b>${ganadores.map(g => esc(g.jugador)).join(' y ')}</b><em>${Math.round(max * 100 / total)}% de ${total} ${total === 1 ? 'voto' : 'votos'}</em></span>
      </div>` : '';
    const filas = top.map(x => {
      const pct = Math.round(x.votos * 100 / total);
      return `<div class="fg-row${x.jugador === s.mio ? ' mine' : ''}"><span class="fg-av sm">${foto(x.jugador)}</span>
          <span class="fg-rn">${esc(x.jugador)}${x.jugador === s.mio ? ' <i>Tu voto</i>' : ''}</span>
          <span class="fg-bar"><span style="width:${Math.max(pct, 3)}%"></span></span><b>${pct}%</b></div>`;
    }).join('');
    const pie = ab
      ? `<div class="fg-foot"><p class="fg-fine">${total} ${total === 1 ? 'voto' : 'votos'} hasta ahora · ${esc(cierreTxt(p))}</p><button class="fg-link" data-fg="cambiar" data-fg-id="${esc(p.id)}">Cambiar mi voto</button></div>`
      : (s.mio ? `<p class="fg-fine">Votaste a ${esc(s.mio)}.</p>` : '');
    // Los votos de los jugadores del plantel también se muestran aparte
    const totPl = s.conteo.reduce((a, x) => a + (x.votos_plantel || 0), 0);
    let plantel = '';
    if (!ab && totPl) {
      const maxPl = Math.max(...s.conteo.map(x => x.votos_plantel || 0));
      const gp = s.conteo.filter(x => (x.votos_plantel || 0) === maxPl).map(x => esc(x.jugador)).join(' y ');
      plantel = `<p class="fg-pl"><i class="pd-jug">Plantel</i> Para los jugadores: <b>${gp}</b> <span>(${maxPl} de ${totPl} ${totPl === 1 ? 'voto' : 'votos'} del plantel)</span></p>`;
    }
    return `${ganador}${plantel}<div class="fg-rows">${filas}</div>${pie}`;
  }

  function htmlAdmin(p, s, ab) {
    const re = s.reabierta && new Date(s.reabierta) > new Date();
    return `<div class="fg-admin"><span>Admin</span>
        ${!ab ? `<button class="fg-link" data-fg="reabrir" data-fg-id="${esc(p.id)}">Reabrir 48 h</button>` : ''}
        ${re ? `<button class="fg-link" data-fg="cerrar" data-fg-id="${esc(p.id)}">Cerrar ya</button>` : ''}
        ${s.conteo.length ? (ui[p.id].confirmarBorrar
          ? `<button class="fg-link red" data-fg="si-borrar" data-fg-id="${esc(p.id)}">Sí, borrar todos los votos</button><button class="fg-link" data-fg="no-borrar" data-fg-id="${esc(p.id)}">No</button>`
          : `<button class="fg-link red" data-fg="borrar" data-fg-id="${esc(p.id)}">Borrar votos</button>`) : ''}
      </div>`;
  }

  function repintar(id) {
    document.querySelectorAll(`[data-fg-box="${CSS.escape(id)}"]`).forEach(box => {
      const p = PARTIDOS[id]; if (!p) return;
      const conPartido = !!box.closest('[data-fg-juegos]');
      const tmp = document.createElement('div'); tmp.innerHTML = htmlBox(p, { conPartido });
      box.replaceWith(tmp.firstElementChild);
    });
  }
  function repintarTodo(forzar) {
    Object.keys(PARTIDOS).forEach(id => { if (forzar && cache[id]) cache[id].cargado = false; if (document.querySelector(`[data-fg-box="${CSS.escape(id)}"]`)) cargar(PARTIDOS[id], forzar); repintar(id); });
    if (forzar && juegosEl && juegosEl.isConnected) mountJuegos(juegosEl);
  }

  // ── Acciones ──
  async function votar(p) {
    const c = client(); const u = ui[p.id]; if (!c || !u.sel) return;
    u.enviando = true; u.error = ''; repintar(p.id);
    const { error } = await c.from('figura_votos').upsert({ partido_id: p.id, equipo: p.equipo, fecha: p.fecha, rival: p.rival, jugador: u.sel }, { onConflict: 'partido_id,user_id' });
    u.enviando = false;
    if (error) { u.error = /cerrada/i.test(error.message) ? 'La votación ya cerró.' : /a vos mismo/i.test(error.message) ? 'No podés votarte a vos mismo.' : 'No se pudo guardar el voto. Probá de nuevo.'; repintar(p.id); return; }
    u.cambiando = false; u.sel = null;
    await cargar(p, true); refrescarJuegos();
  }
  async function rpc(nombre, args, p) {
    const c = client(); if (!c) return;
    const { error } = await c.rpc(nombre, args);
    if (error) { ui[p.id].error = error.message; }
    ui[p.id].confirmarBorrar = false;
    await cargar(p, true); refrescarJuegos();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-fg]'); if (!b) return;
    const a = b.dataset.fg; const p = PARTIDOS[b.dataset.fgId]; const u = p ? (ui[p.id] || (ui[p.id] = {})) : null;
    if (a === 'entrar') { location.hash = 'perfil'; return; }
    if (!p) return;
    if (a === 'elegir') { u.sel = b.dataset.n; u.error = ''; repintar(p.id); }
    else if (a === 'votar') votar(p);
    else if (a === 'cambiar') { u.cambiando = true; u.sel = cache[p.id] && cache[p.id].mio; repintar(p.id); }
    else if (a === 'no-cambiar') { u.cambiando = false; u.sel = null; repintar(p.id); }
    else if (a === 'reabrir') rpc('figura_reabrir', { p_partido: p.id, p_horas: 48 }, p);
    else if (a === 'cerrar') rpc('figura_cerrar', { p_partido: p.id }, p);
    else if (a === 'borrar') { u.confirmarBorrar = true; repintar(p.id); }
    else if (a === 'no-borrar') { u.confirmarBorrar = false; repintar(p.id); }
    else if (a === 'si-borrar') rpc('figura_reiniciar', { p_partido: p.id }, p);
  });

  // ── Ficha del partido: se agrega debajo del detalle ──
  function enganchar() {
    const orig = window.renderFechaDetail;
    if (typeof orig !== 'function' || orig.__fg) return !!(orig && orig.__fg);
    const w = function (basic, detail, targetId) {
      const r = orig.apply(this, arguments);
      try {
        const p = partidoDe(detail);
        const el = document.getElementById(targetId || 'ap-fecha-detail');
        if (p && p.jugado && el) {
          const box = document.createElement('div'); box.className = 'fg-slot';
          box.innerHTML = htmlBox(p);
          el.appendChild(box);
          cargar(p);
        }
      } catch (err) { console.warn('figura:', err); }
      return r;
    };
    w.__fg = true; window.renderFechaDetail = w;
    return true;
  }

  // ── Página Juegos ──
  let juegosEl = null;
  function mountJuegos(el) {
    if (!el) return; juegosEl = el;
    const ultimos = ['a', 'b'].map(eq => { const l = partidosTorneo(eq); return l[l.length - 1]; }).filter(Boolean);
    if (!ultimos.length && (mountJuegos.reintentos = (mountJuegos.reintentos || 0) + 1) < 30) {
      el.innerHTML = '<p class="fg-fine">Cargando…</p>';
      setTimeout(() => { if (el.isConnected) mountJuegos(el); }, 1000); return;
    }
    const abiertos = ultimos.filter(abierta);
    el.innerHTML = `<div data-fg-juegos>
        ${abiertos.length ? '' : `<p class="fg-fine fg-pad">La votación se abre el día de cada partido y queda abierta hasta las 23:59 del tercer día. ${ultimos.length ? 'Acá abajo están las últimas.' : ''}</p>`}
        <div class="fg-stack">${(abiertos.length ? abiertos : ultimos).map(p => htmlBox(p, { conPartido: true })).join('')}</div>
        <h3 class="v3p-h3">Figuras del torneo</h3>
        <div class="fg-rank" id="fg-rank"><p class="fg-fine fg-pad">Cargando…</p></div>
      </div>`;
    (abiertos.length ? abiertos : ultimos).forEach(p => cargar(p));
    pintarRanking();
  }
  function refrescarJuegos() { if (juegosEl && juegosEl.isConnected) pintarRanking(); }

  let rankCache = null;
  async function ganadoresTorneo() {
    const c = client(); if (!c) return null;
    const ps = [...partidosTorneo('a'), ...partidosTorneo('b')];
    if (!ps.length) return { a: [], b: [] };
    const ids = ps.map(p => p.id);
    const { data, error } = await c.from('figura_conteo').select('partido_id,equipo,jugador,votos').in('partido_id', ids);
    if (error) return null;
    const porPartido = {};
    (data || []).forEach(r => (porPartido[r.partido_id] = porPartido[r.partido_id] || []).push(r));
    const res = { a: {}, b: {} };
    ps.forEach(p => {
      if (abierta(p)) return;                         // solo partidos con la votación cerrada
      const l = porPartido[p.id]; if (!l || !l.length) return;
      const max = Math.max(...l.map(x => x.votos));
      l.filter(x => x.votos === max).forEach(x => { res[p.equipo][x.jugador] = (res[p.equipo][x.jugador] || 0) + 1; });
    });
    const orden = o => Object.entries(o).map(([jugador, veces]) => ({ jugador, veces })).sort((x, y) => y.veces - x.veces || x.jugador.localeCompare(y.jugador, 'es'));
    rankCache = { a: orden(res.a), b: orden(res.b) };
    return rankCache;
  }
  let rankEq = null;
  async function pintarRanking() {
    const box = document.getElementById('fg-rank'); if (!box) return;
    const r = await ganadoresTorneo(); if (!box.isConnected) return;
    if (!r) { box.innerHTML = '<p class="fg-fine fg-pad">No pudimos cargar el ranking.</p>'; return; }
    if (!rankEq) { try { rankEq = localStorage.getItem('v3-sq') === 'b' ? 'b' : 'a'; } catch (e) { rankEq = 'a'; } }
    const l = r[rankEq] || [];
    box.innerHTML = `<div class="v3p-seg fg-seg" role="group" aria-label="Plantel">
        <button data-fg-rank="a" class="${rankEq === 'a' ? 'on' : ''}">Primera A</button><button data-fg-rank="b" class="${rankEq === 'b' ? 'on' : ''}">Primera B</button></div>
      ${l.length ? `<div class="fg-rows">${l.slice(0, 10).map((x, i) => `<div class="fg-row"><span class="fg-pos">${i + 1}</span><span class="fg-av sm">${foto(x.jugador)}</span><span class="fg-rn">${esc(x.jugador)}</span><b>${x.veces} ${x.veces === 1 ? 'vez' : 'veces'}</b></div>`).join('')}</div>`
        : '<p class="fg-fine fg-pad">Todavía no hay figuras elegidas en este torneo. Se suman cuando cierra la votación de cada partido.</p>'}`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-fg-rank]'); if (!b) return;
    rankEq = b.dataset.fgRank; pintarRanking();
  });

  // Veces que un jugador fue figura en el torneo actual (usa lo último cargado)
  function vecesFigura(nombre) {
    if (!rankCache) return null;
    return [...rankCache.a, ...rankCache.b].filter(x => x.jugador === nombre).reduce((a, x) => a + x.veces, 0);
  }

  function resumen() {
    const ultimos = ['a', 'b'].map(eq => { const l = partidosTorneo(eq); return l[l.length - 1]; }).filter(Boolean);
    const ab = ultimos.filter(abierta);
    const e = est();
    if (ab.length) {
      const sinVoto = e.conectado ? ab.filter(p => cache[p.id] && cache[p.id].cargado && !cache[p.id].mio) : [];
      return { main: 'Votación abierta', sub: ab.map(p => `${p.equipo.toUpperCase()} vs ${p.rival}`).join(' · '), badge: sinVoto.length ? 'Te falta votar' : '' };
    }
    const ult = ultimos.map(p => ({ p, c: cache[p.id] })).filter(x => x.c && x.c.conteo && x.c.conteo.length);
    if (ult.length) return { main: `Última figura: ${ult[0].c.conteo[0].jugador}`, sub: `Primera ${ult[0].p.equipo.toUpperCase()} vs ${ult[0].p.rival}` };
    return { main: 'Votá al mejor de cada partido', sub: 'Se abre el día de cada partido' };
  }

  window.csbFigura = { mountJuegos, resumen, vecesFigura, ganadoresTorneo, _partidoDe: partidoDe };

  { const el = document.getElementById('v3-figura'); if (el) mountJuegos(el); }
  // Arranque: engancha la ficha cuando el motor ya definió renderFechaDetail
  let intentos = 0;
  (function intentar() { if (!enganchar() && intentos++ < 40) setTimeout(intentar, 250); })();
  // Al entrar o salir de la cuenta, recargar (cambia "mi voto" y si se puede votar)
  let hook = 0;
  (function engancharCuenta() {
    const c = cuenta();
    if (c && c.onChange) { let k = null; c.onChange(e => { const nk = e.conectado + '|' + e.admin + '|' + (e.perfil && e.perfil.jugador); if (nk !== k) { k = nk; repintarTodo(true); } }); return; }
    if (hook++ < 40) setTimeout(engancharCuenta, 250);
  })();
})();
