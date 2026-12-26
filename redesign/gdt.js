/* ════════════════════════════════════════════════════════════════════
   Gran DT (Etapa 5)
   window.csbGdt.mount(el) dibuja el juego en la página Juegos.
   · 11 titulares + 4 suplentes (uno por puesto: ARQ, DEF, MED y DEL), jugadores de
     Primera A y B, presupuesto de 100 M con precios por estadísticas.
   · Fecha = semana de lunes a domingo; cierra con el primer partido.
   · 3 cambios por fecha, capitán x2, el equipo se arrastra.
   Datos en Supabase (supabase/gdt.sql). Ligas compartidas con el Prode.
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const TZ = 'America/Argentina/Buenos_Aires';
  const PRESUPUESTO = 100, CAMBIOS = 3;
  const FORMACIONES = ['4-4-2', '4-3-3', '3-5-2', '3-4-3', '5-3-2', '4-5-1', '5-4-1'];
  const LINEAS = ['ARQ', 'DEF', 'MED', 'DEL'];
  const NOMBRE_LINEA = { ARQ: 'Arquero', DEF: 'Defensor', MED: 'Mediocampista', DEL: 'Delantero', ATK: 'Medio o delantero' };
  // Puntos (escala por puesto)
  const P = { titular: 2, entro: 1, gol: { ARQ: 6, DEF: 6, MED: 5, DEL: 4 }, asist: 3, valla: { ARQ: 4, DEF: 4, MED: 1, DEL: 1 }, gana: 2, empata: 1, roja: -3, figura: 3 };

  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const safe = f => { try { return f(); } catch (e) { return undefined; } };
  const cuenta = () => window.csbCuenta || null;
  const client = () => { const c = cuenta(); return c && c.client ? c.client() : null; };
  const est = () => { const c = cuenta(); return c ? c.estado() : { listo: false, conectado: false }; };
  const hoyAR = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const dUTC = iso => new Date(iso + 'T12:00:00Z');
  const sumar = (iso, n) => { const d = dUTC(iso); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const lunesDe = iso => { const d = dUTC(iso); return sumar(iso, -((d.getUTCDay() + 6) % 7)); };
  const corto = iso => { const d = dUTC(iso); return `${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`; };
  const diaHora = d => `${DIAS[new Date(d.toLocaleString('en-US', { timeZone: TZ })).getDay()]} ${d.toLocaleTimeString('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false })}`;
  const lineaDe = pos => { pos = String(pos || '').toUpperCase(); return pos === 'ARQ' ? 'ARQ' : ['LI', 'DFC', 'LD', 'DFI', 'DFD', 'DEF'].includes(pos) ? 'DEF' : ['MC', 'MD', 'MCO', 'MI', 'MED', 'VOL'].includes(pos) ? 'MED' : 'DEL'; };
  const cuentaForm = f => { const [d, m, a] = f.split('-').map(Number); return { ARQ: 1, DEF: d, MED: m, DEL: a }; };
  const lineaSup = l => l;
  const SUPS = ['ARQ', 'DEF', 'MED', 'DEL'];

  // ── Partidos (torneo y copas del año) ──
  function isoDe(dia) {
    const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(String(dia || '').trim());
    if (!m) return null;
    const hoy = hoyAR(); let y = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : Number(hoy.slice(0, 4));
    if (!m[3] && Number(m[2]) > Number(hoy.slice(5, 7)) + 1) y -= 1;
    return `${y}-${String(m[2]).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
  }
  function kickoff(fecha, hora) {
    const h = /(\d{1,2})[:.](\d{2})/.exec(String(hora || ''));
    return new Date(`${fecha}T${h ? String(Math.min(23, Number(h[1]))).padStart(2, '0') : '00'}:${h ? h[2] : '00'}:00-03:00`);
  }
  // La planilla anota el resultado local-visitante: si Santa Bárbara fue
  // visitante (o neutral), el primer número es del rival. _csbGoles lo resuelve.
  function golesCSB(m) {
    const g = safe(() => _csbGoles(m));
    if (g && g.csb != null) return { gf: Number(g.csb), gc: Number(g.riv) };
    const vis = /visit|neutral/i.test(String(m.local || ''));
    const a = m.gf != null ? Number(m.gf) : null, b = m.gc != null ? Number(m.gc) : null;
    return vis ? { gf: b, gc: a } : { gf: a, gc: b };
  }
  function armar(eq, m, torneo) {
    const fecha = m && isoDe(m.dia); if (!fecha) return null;
    const { gf, gc } = golesCSB(m);
    return { id: `${eq}-${fecha}`, equipo: eq, fecha, jornada: lunesDe(fecha), kickoff: kickoff(fecha, m.hora), rival: m.rival || '', torneo,
      jugado: m.resultado != null && m.resultado !== '' && !m.estadoVivo && gf != null && gc != null, gf, gc, jugadores: m.jugadores || [] };
  }
  let prueba = null;
  function partidos() {
    const year = hoyAR().slice(0, 4), out = [];
    ['a', 'b'].forEach(eq => { const d = safe(() => eq === 'a' ? DATA_A : DATA_B); (d && d.apertura || []).forEach(m => { const base = (d.partidos || []).find(x => String(x.fecha) === String(m.fecha)) || {}; out.push(armar(eq, Object.assign({}, m, { local: base.local || m.local }), 'Torneo')); }); });
    const cb = safe(() => COPA_BLOCKS) || {};
    Object.keys(cb).filter(k => k.includes(year)).forEach(k => (cb[k] || []).forEach(m => out.push(armar('a', m, k))));
    const ch = safe(() => _challengerMatch()); if (ch) out.push(armar('a', ch, 'Copa Challenger'));
    (window.CSB_PRODE_FUENTES || []).forEach(f => (safe(() => typeof f.partidos === 'function' ? f.partidos() : f.partidos) || []).forEach(m => out.push(armar(f.equipo || 'a', m, f.torneo || 'Copa'))));
    const vistos = new Set();
    return out.filter(p => p && p.fecha.slice(0, 4) === year && !vistos.has(p.id) && vistos.add(p.id)).sort((x, y) => x.kickoff - y.kickoff);
  }
  function jornadas() {
    const map = {};
    partidos().forEach(p => { const j = map[p.jornada] || (map[p.jornada] = { jornada: p.jornada, partidos: [], cierre: p.kickoff }); j.partidos.push(p); if (p.kickoff < j.cierre) j.cierre = p.kickoff; });
    Object.values(map).forEach(j => { const db = S.jornadasDb[j.jornada]; if (db) j.cierre = new Date(db.cierre); });
    if (prueba && !map[prueba.jornada]) map[prueba.jornada] = prueba;
    return Object.values(map).sort((a, b) => a.jornada.localeCompare(b.jornada));
  }
  function abierta() {
    if (prueba) return prueba;
    return jornadas().find(j => j.cierre.getTime() > Date.now()) || null;
  }

  // ── Jugadores y precios ──
  let poolCache = null, poolKey = '';
  // Torneo anterior (pesa 40% en los precios; el actual, 60%).
  // Al cambiar de torneo, poner acá las planillas del torneo que terminó.
  const TORNEO_ANTERIOR = () => [
    ...(safe(() => DATA_A_APERTURA2026.jugadores) || []),
    ...(safe(() => DATA_B_APERTURA2026.jugadores) || []),
  ];
  const PESO_ACTUAL = 1.2, PESO_ANTERIOR = 0.8;   // 60/40 (sumados dan 2 para no achicar los partidos)
  // Ajustes a mano sobre el precio calculado (en millones), por rendimiento
  // que los números no muestran. Se mantienen aunque los precios se recalculen.
  const AJUSTES = { 'Juan Cruz Aleixo': +1.5, 'Jaime Cafferata': -1.5 };

  function pool() {
    const A = safe(() => DATA_A.jugadores) || [], B = safe(() => DATA_B.jugadores) || [];
    const ANT = TORNEO_ANTERIOR();
    const nido = safe(() => window._nidoGetMerged && window._nidoGetMerged()) || [];
    const key = A.length + '|' + B.length + '|' + ANT.length + '|' + nido.length;
    if (poolCache && key === poolKey) return poolCache;
    const hist = {}; nido.forEach(p => { hist[p.nombre] = p; });
    // Puesto según las planillas de los partidos (para los que todavía no están en El Nido)
    const posPartidos = {};
    ['a', 'b'].forEach(eq => (safe(() => (eq === 'a' ? DATA_A : DATA_B).apertura) || []).forEach(m => (m.jugadores || []).forEach(j => {
      if (!j.nombre || !j.pos) return; const c = posPartidos[j.nombre] || (posPartidos[j.nombre] = {}); c[j.pos] = (c[j.pos] || 0) + 1;
    })));
    const posMasUsada = n => { const c = posPartidos[n]; return c ? Object.entries(c).sort((x, y) => y[1] - x[1])[0][0] : ''; };
    const por = {};
    [[A, 'a'], [B, 'b']].forEach(([l, eq]) => l.forEach(j => {
      if (!j || !j.nombre) return;
      const prev = por[j.nombre];
      if (!prev || (j.pj || 0) > (prev.s.pj || 0)) por[j.nombre] = { s: j, eq };
    }));
    // Estadísticas combinadas: torneo actual x1,2 + torneo anterior x0,8
    const comb = {};
    const sumar = (l, m) => l.forEach(j => { if (!j || !j.nombre) return; const c = comb[j.nombre] || (comb[j.nombre] = { pj: 0, titular: 0, entro: 0, goles: 0, asist: 0, rojas: 0 });
      ['pj', 'titular', 'entro', 'goles', 'asist', 'rojas'].forEach(k => { c[k] += (j[k] || 0) * m; }); });
    sumar([...A, ...B], PESO_ACTUAL); sumar(ANT, PESO_ANTERIOR);
    const lista = Object.entries(por).map(([nombre, { s, eq }]) => {
      const h = hist[nombre] || {};
      const posTxt = h.pos || posMasUsada(nombre) || s.pos || '';
      const linea = lineaDe(posTxt || 'MC');
      const pj = s.pj || 0;          // partidos del torneo actual (lo que se muestra)
      const c = comb[nombre] || {}; const n = c.pj || 0;   // partidos combinados (pesados)
      const ppgS = n ? (P.titular * c.titular + P.entro * c.entro + P.gol[linea] * c.goles + P.asist * c.asist + P.roja * c.rojas) / n + P.valla[linea] * (h.vallasProm || 0) : 0;
      const ppgH = h.pj ? (P.titular * (h.titular || 0) + P.entro * (h.suplente || 0) + P.gol[linea] * (h.goles || 0) + P.asist * (h.asist || 0) + P.valla[linea] * (h.vallas || 0) + P.roja * (h.rojas || 0)) / h.pj : 0;
      // Con pocos partidos, los números cuentan menos: se acercan a un promedio bajo (1,5 pts)
      // hasta que el jugador suma partidos. Y pesa más cuánto jugó en este torneo.
      const BASE = 1.5, nH = h.pj || 0;
      const aS = (ppgS * n + BASE * 4) / (n + 4), aH = (ppgH * nH + BASE * 10) / (nH + 10);
      const w = n / (n + 6);
      const ppg = w * aS + (1 - w) * aH;
      const valor = ppg * (0.35 + 0.65 * Math.min(1, n / 24));
      return { nombre, eq, linea, pos: posTxt, pj, ppg: Math.round(ppg * 10) / 10, valor };
    });
    // Precio por puesto: cada jugador se compara con los de su misma línea
    // (el mejor de cada puesto vale 10 M y el último 3 M).
    LINEAS.forEach(l => {
      const orden = lista.filter(p => p.linea === l).sort((x, y) => x.valor - y.valor);
      orden.forEach((p, i) => { const pct = orden.length > 1 ? i / (orden.length - 1) : 0.5; p.precio = Math.round((3 + 7 * pct) * 2) / 2; });
    });
    lista.forEach(p => { if (AJUSTES[p.nombre]) p.precio = Math.min(10, Math.max(3, p.precio + AJUSTES[p.nombre])); });
    poolCache = {}; lista.forEach(p => { poolCache[p.nombre] = p; }); poolKey = key;
    return poolCache;
  }
  const precio = n => (pool()[n] || {}).precio || 4;

  // ── Estado ──
  const S = { tab: 'equipo', jornadasDb: {}, equipos: [], perfiles: {}, ligas: [], miembros: [], figuras: {}, cargado: false, cargando: false,
    draft: null, dirty: false, picker: null, q: '', guardando: false, error: '', msg: '', rankLiga: 'todos', rankModo: 'total', verJornada: null };
  let rootEl = null;

  function vacio(form) { const c = cuentaForm(form); return { formacion: form, slots: { ARQ: Array(1).fill(null), DEF: Array(c.DEF).fill(null), MED: Array(c.MED).fill(null), DEL: Array(c.DEL).fill(null) }, sup: { ARQ: null, DEF: null, MED: null, DEL: null }, capitan: null }; }
  function desdeFila(r) {
    const d = vacio(r.formacion); const c = cuentaForm(r.formacion); let i = 0;
    LINEAS.forEach(l => { for (let k = 0; k < c[l]; k++) d.slots[l][k] = r.titulares[i++] || null; });
    const su = r.suplentes || [];
    d.sup = { ARQ: su[0] || null, DEF: su[1] || null, MED: null, DEL: null };
    if (su.length >= 4) { d.sup.MED = su[2] || null; d.sup.DEL = su[3] || null; }
    else if (su[2]) { const l = (pool()[su[2]] || {}).linea; d.sup[l === 'DEL' ? 'DEL' : 'MED'] = su[2]; }   // equipos viejos (3 suplentes)
    d.capitan = r.capitan; return d;
  }
  const titularesDe = d => LINEAS.flatMap(l => d.slots[l]);
  const suplentesDe = d => SUPS.map(l => d.sup[l] || null);
  // Borrador: lo que estás armando queda guardado en el teléfono/compu hasta
  // que lo guardás; con cuenta, "Guardar equipo" lo guarda también afuera de una fecha.
  const aFila = d => ({ formacion: d.formacion, titulares: titularesDe(d), suplentes: suplentesDe(d), capitan: d.capitan || null });
  const claveLocal = () => { const e = est(); return 'csb-gdt-draft-' + (e.conectado && e.uid ? e.uid : 'anon'); };
  function guardarLocal() { try { localStorage.setItem(claveLocal(), JSON.stringify({ eq: aFila(S.draft), ts: Date.now() })); } catch (e) {} }
  function leerLocal() {
    try {
      let x = JSON.parse(localStorage.getItem(claveLocal()) || 'null');
      // Lo que armaste antes de entrar con tu cuenta pasa a tu cuenta
      if (!x && est().conectado) { x = JSON.parse(localStorage.getItem('csb-gdt-draft-anon') || 'null'); if (x) { localStorage.removeItem('csb-gdt-draft-anon'); localStorage.setItem(claveLocal(), JSON.stringify(x)); } }
      return x && x.eq && x.eq.formacion ? x : null;
    } catch (e) { return null; }
  }
  function borrarLocal() { try { localStorage.removeItem(claveLocal()); } catch (e) {} }
  
  const todosDe = d => [...titularesDe(d), ...suplentesDe(d)].filter(Boolean);
  const costoDe = d => Math.round(todosDe(d).reduce((a, n) => a + precio(n), 0) * 10) / 10;
  function filaEquipo(uid, jornada) {   // equipo vigente para esa fecha (se arrastra)
    return S.equipos.filter(e => e.user_id === uid && e.jornada <= jornada).sort((a, b) => b.jornada.localeCompare(a.jornada))[0] || null;
  }
  function anterior(uid, jornada) { return S.equipos.filter(e => e.user_id === uid && e.jornada < jornada).sort((a, b) => b.jornada.localeCompare(a.jornada))[0] || null; }
  function cambiosDe(d, j, uid) {
    const prev = anterior(uid, j.jornada); if (!prev) return null;
    const set = new Set([...prev.titulares, ...prev.suplentes]);
    const n = todosDe(d).filter(n => !set.has(n)).length;
    return (prev.suplentes || []).length === 3 ? Math.max(n - 1, 0) : n;   // el 4° suplente nuevo no cuenta
  }

  async function cargar() {
    const c = client(); if (!c || S.cargando) return;
    S.cargando = true;
    try {
      const year = hoyAR().slice(0, 4);
      const [jr, eq] = await Promise.all([
        c.from('gdt_jornadas').select('*').gte('jornada', `${year}-01-01`),
        c.from('gdt_equipos').select('*').gte('jornada', `${year}-01-01`),
      ]);
      S.jornadasDb = {}; (jr.data || []).forEach(r => { S.jornadasDb[r.jornada] = r; });
      S.equipos = eq.data || [];
      const e = est();
      S.borrador = null;
      // Todos los equipos guardados (se ven en el ranking); el mío es el borrador
      S.borradores = {};
      const brs = await c.from('gdt_borradores').select('user_id,equipo,actualizado');
      if (!brs.error) (brs.data || []).forEach(r => { S.borradores[r.user_id] = r; });
      if (e.conectado) {
        if (S.borradores[e.uid]) S.borrador = S.borradores[e.uid];
        else { const br = await c.from('gdt_borradores').select('equipo,actualizado').eq('user_id', e.uid).maybeSingle(); if (!br.error && br.data) S.borrador = br.data; }
      }
      const uids = new Set(S.equipos.map(r => r.user_id).concat(Object.keys(S.borradores)));
      if (e.conectado) uids.add(e.uid);
      if (e.conectado) {
        const [lg, mb] = await Promise.all([c.from('prode_ligas').select('*').order('creado'), c.from('prode_miembros').select('liga_id,user_id')]);
        S.ligas = lg.data || []; S.miembros = mb.data || [];
      } else { S.ligas = []; S.miembros = []; }
      const ids = [...uids];
      for (let i = 0; i < ids.length; i += 80) {
        let r = await c.from('perfiles').select('id,nombre,foto_url,jugador,gdt_nombre').in('id', ids.slice(i, i + 80));
        if (r.error) r = await c.from('perfiles').select('id,nombre,foto_url,jugador').in('id', ids.slice(i, i + 80));
        (r.data || []).forEach(p => { S.perfiles[p.id] = p; });
      }
      // Figuras del partido (para el +3)
      const pids = partidos().filter(p => p.jugado && hoyAR() > sumar(p.fecha, 3)).map(p => p.id);
      S.figuras = {};
      if (pids.length) {
        const r = await c.from('figura_conteo').select('partido_id,jugador,votos').in('partido_id', pids);
        const por = {}; (r.data || []).forEach(x => (por[x.partido_id] = por[x.partido_id] || []).push(x));
        Object.entries(por).forEach(([id, l]) => { const max = Math.max(...l.map(x => x.votos)); S.figuras[id] = new Set(l.filter(x => x.votos === max).map(x => x.jugador)); });
      }
      if (!S.dirty) {
        const j = abierta(); const mia = e.conectado ? filaEquipo(e.uid, j ? j.jornada : '9999-12-31') : null;
        const deFecha = mia && j && mia.jornada === j.jornada;
        // El más nuevo entre el equipo de la última fecha y el borrador
        let srv = mia ? { eq: mia, ts: Date.parse(mia.actualizado) || 0 } : null;
        if (!deFecha && S.borrador && (!srv || Date.parse(S.borrador.actualizado) > srv.ts)) srv = { eq: S.borrador.equipo, ts: Date.parse(S.borrador.actualizado) || 0, borrador: true };
        const loc = leerLocal();
        if (loc && (!srv || loc.ts > srv.ts)) { S.draft = desdeFila(loc.eq); S.dirty = true; }
        else { S.draft = srv ? desdeFila(srv.eq) : (S.draft || vacio('4-4-2')); if (loc) borrarLocal(); }
        S.desdeBorrador = !!(srv && srv.borrador);
      }
      S.cargado = true; S.error = jr.error ? 'No pudimos cargar el Gran DT.' : '';
    } catch (err) { S.error = 'No pudimos cargar el Gran DT.'; }
    S.cargando = false; dibujar(); avisarHub();
  }

  // ── Puntos ──
  function puntosJugador(nombre, j) {
    let total = 0, jugo = false; const det = [];
    j.partidos.filter(p => p.jugado).forEach(p => {
      const x = p.jugadores.find(k => k.nombre === nombre); if (!x || !(x.titular || x.entro)) return;
      jugo = true;
      const l = (pool()[nombre] || {}).linea || lineaDe(x.pos);
      let pts = x.titular ? P.titular : P.entro;
      pts += (x.goles || 0) * P.gol[l] + (x.asist || 0) * P.asist + (x.rojas || 0) * P.roja;
      if (p.gc === 0) pts += P.valla[l];
      pts += p.gf > p.gc ? P.gana : p.gf === p.gc ? P.empata : 0;
      if (S.figuras[p.id] && S.figuras[p.id].has(nombre)) pts += P.figura;
      total += pts; det.push({ partido: p, pts, x });
    });
    return { total, jugo, det };
  }
  function puntosEquipo(fila, j) {
    if (!fila) return null;
    const d = desdeFila(fila);
    const usados = new Set(); const filas = [];
    let total = 0;
    const capJugo = puntosJugador(d.capitan, j).jugo;
    LINEAS.forEach(l => d.slots[l].forEach(n => {
      let pj = puntosJugador(n, j), quien = n, entro = false;
      if (!pj.jugo) {
        const s = d.sup[lineaSup(l)];
        if (s && !usados.has(s)) { const ps = puntosJugador(s, j); if (ps.jugo) { usados.add(s); pj = ps; quien = s; entro = true; } }
      }
      const cap = quien === d.capitan && capJugo;
      const pts = pj.total * (cap ? 2 : 1);
      total += pts; filas.push({ linea: l, nombre: quien, reemplaza: entro ? n : null, pts, cap, jugo: pj.jugo });
    }));
    return { total, filas, jugados: j.partidos.some(p => p.jugado) };
  }
  function ranking(modo, soloUsuarios) {
    const js = jornadas().filter(j => j.partidos.some(p => p.jugado) && j.cierre.getTime() <= Date.now());
    const ultima = js[js.length - 1];
    const uids = new Set(S.equipos.map(e => e.user_id).concat(Object.keys(S.borradores || {})));
    const l = [...uids].filter(u => !soloUsuarios || soloUsuarios.has(u)).map(u => {
      let pts = 0;
      (modo === 'ultima' ? (ultima ? [ultima] : []) : js).forEach(j => { const r = puntosEquipo(filaEquipo(u, j.jornada), j); if (r) pts += r.total; });
      return { uid: u, pts };
    });
    const nombre = u => (S.perfiles[u] && S.perfiles[u].nombre) || 'Sin nombre';
    l.sort((a, b) => b.pts - a.pts || nombre(a.uid).localeCompare(nombre(b.uid), 'es'));
    let pos = 0, prev = null; l.forEach((x, i) => { if (x.pts !== prev) pos = i + 1; prev = x.pts; x.pos = pos; });
    return { lista: l, ultima };
  }

  // ── Dibujo ──
  function foto(n) {
    const f = window._playerAvatarInner && window._playerAvatarInner(n);
    if (f) return f;
    return `<span class="gd-ini">${esc(String(n || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase())}</span>`;
  }
  // Apellido completo: la última palabra, con "de/del/la" y los apellidos dobles conocidos.
  // Si dos jugadores comparten apellido (Elhaiek, Fossa, Garcia) va la inicial del nombre.
  const DOBLES = ['fernandez king', 'garcia lanusse'];
  function soloApellido(n) {
    const w = String(n).trim().split(/\s+/); if (w.length < 2) return w[0] || '';
    const dos = w.slice(-2).join(' ');
    if (DOBLES.includes(dos.toLowerCase())) return dos;
    if (w.length > 2 && /^(de|del|la|las|los|van|von|di|da|dos)$/i.test(w[w.length - 2])) return dos;
    return w[w.length - 1];
  }
  function apellido(n) {
    const ap = soloApellido(n);
    const repetido = Object.keys(pool()).some(o => o !== n && soloApellido(o).toLowerCase() === ap.toLowerCase());
    return repetido ? `${String(n).trim()[0]}. ${ap}` : ap;
  }
  // El equipo que tiene armado cada uno ahora: el de la fecha abierta, el último que
  // guardó en una fecha o el borrador de pretemporada (el más nuevo).
  function equipoActual(uid) {
    const cands = S.equipos.filter(r => r.user_id === uid).map(r => ({ eq: r, ts: Date.parse(r.actualizado) || 0 }));
    const j = abierta(); const deFecha = j && S.equipos.find(r => r.user_id === uid && r.jornada === j.jornada);
    if (deFecha) return deFecha;
    const b = (S.borradores || {})[uid]; if (b) cands.push({ eq: b.equipo, ts: Date.parse(b.actualizado) || 0 });
    cands.sort((x, y) => y.ts - x.ts);
    return cands.length ? cands[0].eq : null;
  }
  const nombreEquipo = uid => { const p = S.perfiles[uid] || {}; return (p.gdt_nombre || '').trim() || `Equipo de ${String(p.nombre || 'alguien').split(/\s+/)[0]}`; };
  const insignia = uid => (S.perfiles[uid] || {}).jugador ? '<i class="pd-jug" title="Jugador del plantel">Jugador</i>' : '';
  function avatarU(uid) {
    const p = S.perfiles[uid] || {}; const f = cuenta() && cuenta().foto ? cuenta().foto(p) : p.foto_url;
    return f ? `<img src="${esc(f)}" alt="" loading="lazy">` : `<span>${esc(String(p.nombre || '?').split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase())}</span>`;
  }

  function dibujar() {
    if (!rootEl || !rootEl.isConnected) return;
    const e = est();
    const tabs = [['equipo', 'Mi equipo'], ['puntos', 'Puntos'], ['rank', 'Ranking'], ['precios', 'Precios']];
    let cuerpo = !S.cargado ? `<p class="pd-fine pd-pad">${S.error ? esc(S.error) : 'Cargando…'}</p>`
      : S.tab === 'equipo' ? vistaEquipo(e) : S.tab === 'puntos' ? vistaPuntos(e) : S.tab === 'precios' ? vistaPrecios() : vistaRanking(e);
    const foco = document.activeElement && document.activeElement.id && (rootEl.contains(document.activeElement) || document.activeElement.closest('#gd-sheet-root')) ? document.activeElement.id : null;
    rootEl.innerHTML = `<section class="pd gd">
        <div class="pd-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${S.tab === k}" class="${S.tab === k ? 'on' : ''}" data-gd="tab" data-v="${k}">${l}</button>`).join('')}</div>
        ${S.msg ? `<p class="pd-ok">${esc(S.msg)}</p>` : ''}${S.error && S.cargado ? `<p class="pd-err">${esc(S.error)}</p>` : ''}
        ${cuerpo}
      </section>`;
    let hoja = document.getElementById('gd-sheet-root');
    if (!hoja) { hoja = document.createElement('div'); hoja.id = 'gd-sheet-root'; document.body.appendChild(hoja); hoja.addEventListener('click', onClick); hoja.addEventListener('input', onInput); }
    hoja.innerHTML = S.picker ? vistaPicker() : S.ver ? vistaVer() : '';
    document.documentElement.classList.toggle('gd-sheet-open', !!S.picker);
    if (foco) { const el = document.getElementById(foco); if (el) { el.focus(); if (el.setSelectionRange && el.value) el.setSelectionRange(el.value.length, el.value.length); } }
  }

  function slotHtml(n, linea, idx, sup) {
    const d = S.draft; const p = n ? pool()[n] : null;
    const attrs = `data-gd="slot" data-l="${linea}" data-i="${idx}" ${sup ? 'data-sup="1"' : ''}`;
    if (!n) return `<button class="gd-slot empty" ${attrs}><span class="gd-ph">+</span><small>${sup ? (linea === 'ATK' ? 'MED/DEL' : linea) : linea}</small></button>`;
    return `<button class="gd-slot" ${attrs}>
        <span class="gd-ph">${foto(n)}${d.capitan === n ? '<i class="gd-c">C</i>' : ''}</span>
        <b>${esc(apellido(n))}</b>${p ? `<span class="gd-tags"><em class="gd-pr">${p.precio.toFixed(1)} M</em><em class="gd-ln gd-ln-${esc(p.linea)}">${esc(p.linea)} · ${p.eq.toUpperCase()}</em></span>` : '<small>No disponible</small>'}</button>`;
  }
  function vistaEquipo(e) {
    const j = abierta(); const d = S.draft;
    const costo = costoDe(d), libre = Math.round((PRESUPUESTO - costo) * 10) / 10;
    const completos = titularesDe(d).filter(Boolean).length === 11 && suplentesDe(d).filter(Boolean).length === 4;
    const cambios = e.conectado && j ? cambiosDe(d, j, e.uid) : null;
    const mia = e.conectado && j ? S.equipos.find(x => x.user_id === e.uid && x.jornada === j.jornada) : null;
    const problemas = [];
    if (!completos) problemas.push(titularesDe(d).filter(Boolean).length === 11 ? 'Completá el banco: un suplente por puesto (arquero, defensor, mediocampista y delantero).' : 'Completá los 11 titulares y los 4 suplentes.');
    if (costo > PRESUPUESTO) problemas.push(`Te pasaste ${(-libre).toFixed(1)} M del presupuesto.`);
    if (completos && !d.capitan) problemas.push('Elegí un capitán: tocá a un titular y "Hacer capitán".');
    if (cambios != null && cambios > CAMBIOS) problemas.push(`Hiciste ${cambios} cambios y el máximo es ${CAMBIOS} por fecha.`);
    if (todosDe(d).some(n => !pool()[n])) problemas.push('Hay jugadores que ya no están en el plantel: cambialos.');
    const cabecera = j
      ? `<div class="gd-head"><span><b>Fecha del ${esc(corto(j.jornada))} al ${esc(corto(sumar(j.jornada, 6)))}</b><small>${j.prueba ? 'Fecha de prueba (solo admin)' : `Cierra ${esc(diaHora(j.cierre))}, con el primer partido`}</small></span>${mia && !S.dirty ? '<em class="ok">Guardado</em>' : S.dirty ? '<em>Sin guardar</em>' : ''}</div>`
      : `<div class="pd-empty"><b>Ahora no hay una fecha abierta</b><p>El Gran DT abre cuando estén cargados los partidos del Apertura 2027. Mientras tanto podés ir armando tu equipo y guardarlo para tenerlo listo.</p>${e.conectado ? (S.dirty ? '<em class="gd-st">Sin guardar</em>' : S.borrador ? '<em class="gd-st ok">Equipo guardado</em>' : '') : ''}</div>`;
    const avisoBorrador = j && !mia && e.conectado && S.desdeBorrador && !S.dirty ? `<p class="pd-ok">Este es el equipo que dejaste guardado. Tocá "Guardar equipo" para anotarlo en esta fecha.</p>` : '';
    const forms = `<div class="gd-forms" role="group" aria-label="Formación">${FORMACIONES.map(f => `<button data-gd="form" data-v="${f}" class="${d.formacion === f ? 'on' : ''}">${f}</button>`).join('')}</div>`;
    const cancha = `<div class="gd-pitch">${['DEL', 'MED', 'DEF', 'ARQ'].map(l => `<div class="gd-line">${d.slots[l].map((n, i) => slotHtml(n, l, i)).join('')}</div>`).join('')}</div>`;
    const banco = `<div class="gd-bench"><span>Suplentes</span><div>${SUPS.map(l => slotHtml(d.sup[l], l, 0, true)).join('')}</div></div>`;
    const barra = `<div class="gd-budget"><div class="gd-bar"><span style="width:${Math.min(100, costo)}%" class="${costo > PRESUPUESTO ? 'over' : ''}"></span></div>
        <div class="gd-bud-t"><span>Gastaste <b>${costo.toFixed(1)} M</b> de ${PRESUPUESTO} M</span><span>${libre >= 0 ? `Te quedan <b>${libre.toFixed(1)} M</b>` : `<b class="red">Te pasaste ${(-libre).toFixed(1)} M</b>`}</span></div>
        ${cambios != null ? `<div class="gd-bud-t"><span>Cambios para esta fecha: <b>${cambios} de ${CAMBIOS}</b></span></div>` : ''}</div>`;
    const accion = !e.conectado
      ? `<div class="pd-cta"><p>Entrá con tu cuenta para guardar tu equipo y sumar puntos.</p><button class="pd-btn" data-gd="entrar">Entrar para jugar</button></div>`
      : j ? `<div class="gd-save">${problemas.length ? `<ul class="gd-probs">${problemas.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
          <button class="pd-btn" data-gd="guardar" ${problemas.length || S.guardando || (!S.dirty && mia) ? 'disabled' : ''}>${S.guardando ? 'Guardando…' : (S.dirty || !mia) ? 'Guardar equipo' : 'Equipo guardado'}</button>
          ${j.prueba && e.admin ? `<button class="pd-link red" data-gd="borrar-prueba">Borrar fecha de prueba</button>` : ''}</div>`
      : `<div class="gd-save">${problemas.length ? `<ul class="gd-probs">${problemas.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}<button class="pd-btn" data-gd="guardar-borrador" ${problemas.length || S.guardando || !S.dirty ? 'disabled' : ''}>${S.guardando ? 'Guardando…' : S.dirty ? 'Guardar equipo' : 'Equipo guardado'}</button>
          <p class="pd-fine">Mientras armás, lo que elegís queda en este dispositivo. Para guardarlo en tu cuenta tiene que estar completo, con el banco lleno. Cuando abra la primera fecha lo vas a tener listo para anotarlo.</p></div>`;
    const pn = (S.perfiles[e.uid] || {}).gdt_nombre || '';
    const nombreBox = !e.conectado ? '' : (S.editNombre || !pn)
      ? `<div class="gd-nombre"><label for="gd-nombre">Nombre de tu equipo</label><div><input id="gd-nombre" maxlength="30" placeholder="Ej: La Peste FC" value="${esc(pn)}" autocomplete="off"><button class="pd-btn sm" data-gd="guardar-nombre">Guardar</button></div></div>`
      : `<div class="gd-nombre show"><span><small>Tu equipo</small><b>${esc(pn)}</b></span><button class="pd-link" data-gd="editar-nombre">Cambiar nombre</button></div>`;
    return `${cabecera}${avisoBorrador}${nombreBox}${barra}${forms}${cancha}${banco}${accion}
      <details class="gd-rules"><summary>Cómo se juega</summary>
        <p>Armá 11 titulares y 4 suplentes (un arquero, un defensor, un mediocampista y un delantero) con jugadores de Primera A y B, sin pasarte de ${PRESUPUESTO} millones. Los precios salen de las estadísticas de cada jugador y se actualizan solos.</p>
        <p>Cada fecha es una semana de lunes a domingo y cierra cuando empieza el primer partido. Después del primer equipo podés hacer hasta ${CAMBIOS} cambios por fecha. Si no tocás nada, tu equipo sigue igual.</p>
        <p><b>Puntos:</b> titular 2, entró 1 · gol de arquero o defensor 6, de mediocampista 5, de delantero 4 · asistencia 3 · valla invicta: arquero y defensor 4, mediocampista y delantero 1 · ganar 2, empatar 1 · roja −3 · figura del partido +3. El capitán suma doble. Si un titular no juega, entra el suplente de su puesto.</p>
      </details>`;
  }

  function slotVer(n, linea, cap) {
    if (!n) return `<span class="gd-slot empty"><span class="gd-ph">·</span><small>${linea === 'ATK' ? 'MED/DEL' : linea}</small></span>`;
    const p = pool()[n];
    return `<span class="gd-slot"><span class="gd-ph">${foto(n)}${cap === n ? '<i class="gd-c">C</i>' : ''}</span>
        <b>${esc(apellido(n))}</b>${p ? `<span class="gd-tags"><em class="gd-pr">${p.precio.toFixed(1)} M</em><em class="gd-ln gd-ln-${esc(p.linea)}">${esc(p.linea)} · ${p.eq.toUpperCase()}</em></span>` : ''}</span>`;
  }
  function vistaVer() {
    const uid = S.ver; const fila = equipoActual(uid); const p = S.perfiles[uid] || {};
    const d = fila ? desdeFila(fila) : null;
    const cuerpo = d ? `<div class="gd-pitch gd-ro">${['DEL', 'MED', 'DEF', 'ARQ'].map(l => `<div class="gd-line">${d.slots[l].map(n => slotVer(n, l, d.capitan)).join('')}</div>`).join('')}</div>
        <div class="gd-bench"><span>Suplentes</span><div>${SUPS.map(l => slotVer(d.sup[l], l)).join('')}</div></div>
        <p class="pd-fine">${esc(d.formacion)} · ${costoDe(d).toFixed(1)} M de ${PRESUPUESTO} M</p>`
      : '<p class="pd-fine pd-pad">Todavía no armó su equipo.</p>';
    return `<div class="gd-sheet" role="dialog" aria-modal="true" aria-label="${esc(nombreEquipo(uid))}">
        <div class="gd-sheet-bg" data-gd="cerrar"></div>
        <div class="gd-sheet-in gd-ver">
          <div class="gd-sheet-h"><span class="gd-ver-h"><span class="pd-av">${avatarU(uid)}</span><span><b>${esc(nombreEquipo(uid))}</b><small>DT: ${esc(p.nombre || 'Sin nombre')} ${insignia(uid)}</small></span></span><button class="gd-x" data-gd="cerrar" aria-label="Cerrar">✕</button></div>
          ${cuerpo}
        </div></div>`;
  }
  function vistaPicker() {
    const { linea, sup, actual } = S.picker; const d = S.draft;
    const lineasOk = linea === 'ATK' ? ['MED', 'DEL'] : [linea];
    const usados = new Set(todosDe(d));
    const q = S.q.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const lista = Object.values(pool()).filter(p => lineasOk.includes(p.linea) && (!usados.has(p.nombre) || p.nombre === actual))
      .filter(p => !q || p.nombre.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').includes(q))
      .sort((a, b) => b.precio - a.precio || a.nombre.localeCompare(b.nombre, 'es'));
    const libre = PRESUPUESTO - costoDe(d) + (actual ? precio(actual) : 0);
    const titulo = sup ? `Suplente · ${NOMBRE_LINEA[linea]}` : NOMBRE_LINEA[linea];
    const accionesActual = actual ? `<div class="gd-cur"><span class="gd-ph">${foto(actual)}</span><b>${esc(actual)}</b>
        ${!sup ? `<button class="pd-btn sm${d.capitan === actual ? ' ghost' : ''}" data-gd="capitan" ${d.capitan === actual ? 'disabled' : ''}>${d.capitan === actual ? 'Es el capitán' : 'Hacer capitán'}</button>` : ''}
        <button class="pd-btn sm ghost" data-gd="sacar">Sacar</button></div>` : '';
    return `<div class="gd-sheet" role="dialog" aria-modal="true" aria-label="${esc(titulo)}">
        <div class="gd-sheet-bg" data-gd="cerrar"></div>
        <div class="gd-sheet-in">
          <div class="gd-sheet-h"><b>${esc(titulo)}</b><button class="gd-x" data-gd="cerrar" aria-label="Cerrar">✕</button></div>
          ${accionesActual}
          <label class="cu-sr" for="gd-q">Buscar jugador</label>
          <input id="gd-q" class="gd-q" data-gd-in="q" placeholder="Buscar jugador…" value="${esc(S.q)}" autocomplete="off">
          <p class="pd-fine">Te quedan ${libre.toFixed(1)} M para este lugar.</p>
          <div class="gd-list">${lista.map(p => `<button class="gd-opt${p.nombre === actual ? ' cur' : ''}${p.precio > libre ? ' caro' : ''}" data-gd="elegir" data-n="${esc(p.nombre)}">
              <span class="gd-ph">${foto(p.nombre)}</span>
              <span class="gd-on"><b>${esc(p.nombre)}</b><small>${esc(p.pos || p.linea)} · Primera ${p.eq.toUpperCase()} · ${p.pj} PJ · ${p.ppg.toFixed(1)} pts por partido</small></span>
              <em>${p.precio.toFixed(1)} M</em></button>`).join('') || '<p class="pd-fine pd-pad">No hay jugadores disponibles para este puesto.</p>'}</div>
        </div></div>`;
  }

  function vistaPuntos(e) {
    if (!e.conectado) return `<div class="pd-cta"><p>Entrá con tu cuenta para ver los puntos de tu equipo.</p><button class="pd-btn" data-gd="entrar">Entrar para jugar</button></div>`;
    const js = jornadas().filter(j => j.cierre.getTime() <= Date.now() && j.partidos.some(p => p.jugado)).reverse();
    const conEquipo = js.map(j => ({ j, r: puntosEquipo(filaEquipo(e.uid, j.jornada), j) })).filter(x => x.r);
    if (!conEquipo.length) return `<p class="pd-fine pd-pad">Todavía no hay fechas jugadas con tu equipo. Los puntos aparecen acá cuando se cargan los resultados.</p>`;
    const total = conEquipo.reduce((a, x) => a + x.r.total, 0);
    const ver = S.verJornada || conEquipo[0].j.jornada;
    return `<div class="pd-me"><span><b>${total}</b> pts</span><span><b>${conEquipo.length}</b> fechas</span><span><b>${Math.max(...conEquipo.map(x => x.r.total))}</b> mejor fecha</span></div>
      ${conEquipo.map(({ j, r }) => `<article class="pd-card gd-jr${ver === j.jornada ? ' open' : ''}">
          <button class="gd-jr-h" data-gd="ver" data-v="${j.jornada}"><span><b>Fecha del ${esc(corto(j.jornada))}</b><small>${j.partidos.filter(p => p.jugado).map(p => `${p.equipo.toUpperCase()} ${p.gf}-${p.gc} ${esc(p.rival)}`).join(' · ')}</small></span><em>${r.total} pts</em></button>
          ${ver === j.jornada ? `<div class="gd-det">${r.filas.map(f => `<div class="gd-dr${f.jugo ? '' : ' off'}"><span class="gd-ph sm">${foto(f.nombre)}</span><span class="gd-dn"><b>${esc(f.nombre)}${f.cap ? ' <i class="gd-c in">C</i>' : ''}</b><small>${f.reemplaza ? `Entró por ${esc(f.reemplaza)}` : f.jugo ? NOMBRE_LINEA[f.linea] : 'No jugó'}</small></span><em>${f.pts}</em></div>`).join('')}</div>` : ''}
        </article>`).join('')}`;
  }

  function vistaPrecios() {
    const f = S.precLinea || 'todos';
    const lista = Object.values(pool()).filter(p => f === 'todos' || p.linea === f)
      .sort((a, b) => b.precio - a.precio || b.ppg - a.ppg || a.nombre.localeCompare(b.nombre, 'es'));
    const chips = [['todos', 'Todos'], ['ARQ', 'Arqueros'], ['DEF', 'Defensores'], ['MED', 'Medios'], ['DEL', 'Delanteros']];
    return `<div class="gd-forms" role="group" aria-label="Puesto">${chips.map(([k, l]) => `<button data-gd="prec" data-v="${k}" class="${f === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="pd-fine">${lista.length} jugadores. El precio sale de los puntos por partido de los últimos dos torneos (el actual pesa más) y de su historia, y de cuántos partidos jugó: con pocos partidos, los números pesan menos. Cada jugador se compara con los de su puesto. Se actualiza solo con cada fecha.</p>
      <div class="pd-rows">${lista.map((p, i) => `<div class="pd-row"><span class="pd-pos">${i + 1}</span><span class="pd-av">${foto(p.nombre)}</span>
        <span class="pd-rn"><b>${esc(p.nombre)}</b><small>${esc(NOMBRE_LINEA[p.linea])} · Primera ${p.eq.toUpperCase()} · ${p.pj} PJ · ${p.ppg.toFixed(1)} pts por partido</small></span>
        <span class="pd-rp" style="color:var(--v3-gold)">${p.precio.toFixed(1)}</span></div>`).join('')}</div>`;
  }
  function vistaRanking(e) {
    const ligas = e.conectado ? S.ligas : [];
    const liga = ligas.find(l => String(l.id) === String(S.rankLiga));
    const solo = liga ? new Set(S.miembros.filter(m => m.liga_id === liga.id).map(m => m.user_id))
      : S.rankLiga === 'plantel' ? new Set(Object.values(S.perfiles).filter(p => p && p.jugador).map(p => p.id)) : null;
    const { lista, ultima } = ranking(S.rankModo, solo);
    const seg = `<div class="v3p-seg pd-seg" role="group" aria-label="Período"><button data-gd="modo" data-v="total" class="${S.rankModo === 'total' ? 'on' : ''}">Total</button><button data-gd="modo" data-v="ultima" class="${S.rankModo === 'ultima' ? 'on' : ''}">Última fecha</button></div>`;
    const plantel = S.rankLiga === 'plantel';
    const chips = `<div class="gd-forms" role="group" aria-label="Liga"><button data-gd="liga" data-v="todos" class="${!liga && !plantel ? 'on' : ''}">General</button><button data-gd="liga" data-v="plantel" class="${plantel ? 'on' : ''}">Liga del plantel</button>${ligas.map(l => `<button data-gd="liga" data-v="${l.id}" class="${liga && liga.id === l.id ? 'on' : ''}">${esc(l.nombre)}</button>`).join('')}</div>`;
    const conEquipo = lista.filter(x => equipoActual(x.uid));
    const top = conEquipo.slice(0, 50); const yo = e.conectado ? conEquipo.find(x => x.uid === e.uid) : null;
    const sinPuntos = !conEquipo.some(x => x.pts > 0);
    const fila = x => `<button class="pd-row gd-rrow${x.uid === e.uid ? ' me' : ''}" data-gd="ver" data-u="${esc(x.uid)}"><span class="pd-pos">${sinPuntos ? '·' : x.pos}</span><span class="pd-av">${avatarU(x.uid)}</span>
        <span class="pd-rn"><b>${esc(nombreEquipo(x.uid))}</b><small>DT: ${esc((S.perfiles[x.uid] || {}).nombre || 'Sin nombre')} ${insignia(x.uid)}</small></span>
        <span class="pd-rp">${sinPuntos ? '<em class="gd-ver-b">Ver</em>' : x.pts}</span></button>`;
    return `${seg}${chips}${plantel ? '<p class="pd-fine">Solo los jugadores del club que vincularon su cuenta.</p>' : ''}${S.rankModo === 'ultima' && ultima ? `<p class="pd-fine">Fecha del ${esc(corto(ultima.jornada))}</p>` : ''}
      ${top.length ? `${sinPuntos ? '<p class="pd-fine">Todavía no hay puntos: estos son los equipos armados. Tocá uno para verlo.</p>' : '<p class="pd-fine">Tocá un equipo para verlo.</p>'}<div class="pd-rows">${top.map(fila).join('')}${yo && !top.includes(yo) ? `<div class="pd-gap">···</div>${fila(yo)}` : ''}</div>` : `<p class="pd-fine pd-pad">${plantel ? 'Todavía no hay jugadores del plantel con equipo armado.' : 'Todavía no hay equipos armados.'}</p>`}
      ${ligas.length ? '' : (e.conectado ? '<p class="pd-fine">Las ligas privadas del Prode también tienen su ranking del Gran DT. Creá o sumate a una desde la pestaña Ligas del Prode.</p>' : '')}`;
  }

  // ── Acciones ──
  function setForm(f) {
    const d = S.draft; const c = cuentaForm(f);
    const n = vacio(f); n.sup = d.sup; n.capitan = d.capitan;
    LINEAS.forEach(l => { const actuales = d.slots[l].filter(Boolean); for (let i = 0; i < c[l]; i++) n.slots[l][i] = actuales[i] || null; });
    if (n.capitan && !titularesDe(n).includes(n.capitan)) n.capitan = null;
    S.draft = n; S.dirty = true;
  }
  function asignar(nombre) {
    const { linea, idx, sup } = S.picker; const d = S.draft;
    if (sup) d.sup[linea] = nombre; else d.slots[linea][idx] = nombre;
    if (!nombre && d.capitan && !titularesDe(d).includes(d.capitan)) d.capitan = null;
    if (sup && d.capitan === nombre) d.capitan = null;
    S.dirty = true; S.picker = null; S.q = '';
  }
  async function guardar() {
    const c = client(); const j = abierta(); const d = S.draft; if (!c || !j) return;
    S.guardando = true; S.error = ''; dibujar();
    const { data, error } = await c.rpc('gdt_guardar', { p_jornada: j.jornada, p_cierre: j.cierre.toISOString(), p_formacion: d.formacion,
      p_titulares: titularesDe(d), p_suplentes: suplentesDe(d), p_capitan: d.capitan, p_costo: costoDe(d) });
    S.guardando = false;
    if (error) { S.error = error.message.replace(/^.*?:\s*/, '') || 'No se pudo guardar.'; dibujar(); return; }
    S.dirty = false; borrarLocal(); S.msg = data ? `Equipo guardado (${data} ${data === 1 ? 'cambio' : 'cambios'}).` : 'Equipo guardado.';
    S.cargando = false; await cargar();
  }
  async function guardarNombre() {
    const c = client(); const e = est(); if (!c || !e.conectado) return;
    const inp = document.getElementById('gd-nombre'); const v = (inp ? inp.value : '').trim().slice(0, 30);
    S.error = ''; S.msg = '';
    const { error } = await c.from('perfiles').update({ gdt_nombre: v || null }).eq('id', e.uid);
    if (error) { S.error = 'No se pudo guardar el nombre del equipo.'; dibujar(); return; }
    S.perfiles[e.uid] = Object.assign({}, S.perfiles[e.uid] || {}, { gdt_nombre: v || null });
    S.editNombre = false; S.msg = v ? `Tu equipo se llama "${v}".` : 'Sacaste el nombre del equipo.'; dibujar();
  }
  async function guardarBorrador() {
    const c = client(); const e = est(); if (!c || !e.conectado) return;
    S.guardando = true; S.error = ''; dibujar();
    const fila = { user_id: e.uid, equipo: aFila(S.draft), actualizado: new Date().toISOString() };
    const { error } = await c.from('gdt_borradores').upsert(fila);
    S.guardando = false;
    if (error) { S.error = 'No se pudo guardar el equipo. Probá de nuevo.'; dibujar(); return; }
    S.borrador = fila; S.dirty = false; borrarLocal(); S.msg = 'Equipo guardado.'; dibujar();
  }
  function onClick(ev) {
    const b = ev.target.closest('[data-gd]'); if (!b) return;
    const a = b.dataset.gd;
    if (a !== 'slot' && a !== 'elegir') { S.msg = ''; }
    if (a === 'tab') { S.tab = b.dataset.v; S.error = ''; }
    else if (a === 'entrar') { location.hash = 'perfil'; return; }
    else if (a === 'form') setForm(b.dataset.v);
    else if (a === 'slot') { const sup = !!b.dataset.sup, l = b.dataset.l, i = Number(b.dataset.i); S.picker = { linea: l, idx: i, sup, actual: sup ? S.draft.sup[l] : S.draft.slots[l][i] }; S.q = ''; }
    else if (a === 'cerrar') { S.picker = null; S.ver = null; }
    else if (a === 'ver') { S.ver = b.dataset.u; }
    else if (a === 'guardar-nombre') { guardarNombre(); return; }
    else if (a === 'elegir') asignar(b.dataset.n);
    else if (a === 'sacar') asignar(null);
    else if (a === 'capitan') { S.draft.capitan = S.picker.actual; S.dirty = true; S.picker = null; }
    else if (a === 'guardar') { guardar(); return; }
    else if (a === 'guardar-borrador') { guardarBorrador(); return; }
    else if (a === 'editar-nombre') { S.editNombre = true; }
    else if (a === 'ver') S.verJornada = S.verJornada === b.dataset.v ? '-' : b.dataset.v;
    else if (a === 'modo') S.rankModo = b.dataset.v;
    else if (a === 'prec') S.precLinea = b.dataset.v;
    else if (a === 'liga') S.rankLiga = b.dataset.v;
    else if (a === 'borrar-prueba') { const c = client(); const j = prueba; prueba = null; if (c && j) c.rpc('gdt_borrar_jornada', { p_jornada: j.jornada }).then(() => { S.msg = 'Se borró la fecha de prueba.'; S.cargando = false; cargar(); }); }
    if (S.dirty && S.draft && ['form', 'elegir', 'sacar', 'capitan'].includes(a)) guardarLocal();
    dibujar();
    if (a === 'slot') { const q = document.getElementById('gd-q'); if (q && window.matchMedia('(min-width: 768px)').matches) q.focus(); }
  }
  function onInput(ev) { const i = ev.target.closest('[data-gd-in="q"]'); if (i) { S.q = i.value; dibujar(); } }
  function onKey(ev) { if (ev.key === 'Escape' && S.picker) { S.picker = null; dibujar(); } }

  function mount(el) {
    if (!el) return;
    if (rootEl !== el) { rootEl = el; el.addEventListener('click', onClick); el.addEventListener('input', onInput); document.addEventListener('keydown', onKey); }
    const e = est();
    if (e.admin && /[?&]gdt=prueba/.test(location.search) && !prueba) {
      const h = hoyAR(); const lun = lunesDe(h);
      prueba = { jornada: lun, partidos: [], cierre: new Date(`${sumar(lun, 6)}T23:59:00-03:00`), prueba: true };
    }
    if (!S.draft) S.draft = vacio('4-4-2');
    dibujar();
    const listo = () => Object.keys(pool()).length || (mount.intentos = (mount.intentos || 0) + 1) > 30;
    if (!listo()) { setTimeout(() => { if (rootEl && rootEl.isConnected) mount(rootEl); }, 1000); return; }
    if (window.v3 && window.v3.ensureNido) window.v3.ensureNido().then(() => { poolCache = null; dibujar(); }).catch(() => {});
    S.cargado = false; cargar();
  }

  function resumen() {
    const e = est(); const j = abierta();
    let main = j ? (j.prueba ? 'Fecha de prueba abierta' : `Fecha abierta · cierra ${diaHora(j.cierre)}`) : 'Sin fecha abierta por ahora';
    let sub = `Armá tu equipo con ${PRESUPUESTO} M`, badge = '';
    if (e.conectado && S.cargado) {
      const mia = filaEquipo(e.uid, j ? j.jornada : '9999-12-31');
      const { lista } = ranking('total'); const yo = lista.find(x => x.uid === e.uid);
      if (yo && yo.pts) sub = `${yo.pts} pts · ${yo.pos}° de ${lista.length}`;
      else if (mia) sub = `Tu equipo vale ${Number(mia.costo).toFixed(1)} M`;
      if (j && !mia) badge = 'Armá tu equipo';
    }
    return { main, sub, badge };
  }
  const avisarHub = () => document.dispatchEvent(new Event('csb-juegos'));

  window.csbGdt = { mount, resumen, _pool: pool, _puntosEquipo: puntosEquipo, _jornadas: jornadas, _ranking: ranking };
  { const el = document.getElementById('v3-gdt'); if (el) mount(el); }
  let hook = 0;
  (function engancharCuenta() {
    const c = cuenta();
    if (c && c.onChange) { let k = null; c.onChange(e => { const nk = e.conectado + '|' + e.uid + '|' + e.admin; if (nk !== k) { k = nk; S.dirty = false; S.draft = null; if (rootEl && rootEl.isConnected) mount(rootEl); } }); return; }
    if (hook++ < 40) setTimeout(engancharCuenta, 250);
  })();
})();
