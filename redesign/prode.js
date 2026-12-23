/* ════════════════════════════════════════════════════════════════════
   Prode (Etapa 4)
   window.csbProde.mount(el) dibuja el juego dentro de la página Juegos:
   pronósticos de los próximos partidos, ranking y ligas privadas.
   Partidos: torneo de Primera A y B (DATA_A / DATA_B) y copas del año
   (COPA_BLOCKS, Challenger y window.CSB_PRODE_FUENTES para sumar otras).
   Datos en Supabase (supabase/prode.sql). Puntos: 3 exacto, 1 ganador.
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const TZ = 'America/Argentina/Buenos_Aires';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cuenta = () => window.csbCuenta || null;
  const client = () => { const c = cuenta(); return c && c.client ? c.client() : null; };
  const est = () => { const c = cuenta(); return c ? c.estado() : { listo: false, conectado: false }; };
  const hoyAR = () => new Date().toLocaleDateString('en-CA', { timeZone: TZ });
  const safe = f => { try { return f(); } catch (e) { return undefined; } };
  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const fechaCorta = iso => { const d = new Date(iso + 'T12:00:00Z'); return `${DIAS[d.getUTCDay()]} ${d.getUTCDate()} ${MESES[d.getUTCMonth()]}`; };
  const horaAR = d => d.toLocaleTimeString('es-AR', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hour12: false });
  const PUNTOS = { exacto: 3, ganador: 1 };

  // ── Partidos ──
  function isoDe(dia) {
    const m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(String(dia || '').trim());
    if (!m) return null;
    const hoy = hoyAR(); let y = m[3] ? Number(m[3].length === 2 ? '20' + m[3] : m[3]) : Number(hoy.slice(0, 4));
    const mes = Number(m[2]);
    if (!m[3] && mes > Number(hoy.slice(5, 7)) + 1) y -= 1;
    return `${y}-${String(mes).padStart(2, '0')}-${String(m[1]).padStart(2, '0')}`;
  }
  // Hora de inicio en Argentina. Sin horario en la planilla → 00:00 del día (cierra antes, nunca después).
  function kickoffDe(fecha, hora) {
    const h = /(\d{1,2})[:.](\d{2})/.exec(String(hora || ''));
    const hh = h ? String(Math.min(23, Number(h[1]))).padStart(2, '0') : '00', mm = h ? h[2] : '00';
    return { at: new Date(`${fecha}T${hh}:${mm}:00-03:00`), sinHora: !h };
  }
  function datos(eq) {
    return safe(() => eq === 'a' ? DATA_A : DATA_B) || null;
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
    if (!m) return null;
    const fecha = isoDe(m.dia); if (!fecha) return null;
    const k = kickoffDe(fecha, m.hora);
    const res = m.resultado != null && m.resultado !== '' && !m.estadoVivo;
    const { gf, gc } = golesCSB(m);
    return {
      id: `${eq}-${fecha}`, equipo: eq, fecha, kickoff: k.at, sinHora: k.sinHora,
      rival: String(m.rival || 'Rival'), torneo, nFecha: m.fecha, local: m.local || '',
      jugado: res && gf != null && gc != null && !isNaN(gf) && !isNaN(gc), gf, gc, resultado: m.resultado || null,
      enVivo: !!m.estadoVivo, penales: m.penales || null,
    };
  }
  let prueba = null;      // partido de prueba (solo admin, ?prode=prueba)

  // ── Partidos del resto de la liga (planilla de posiciones: Fixture_A / Fixture_B) ──
  const FIXTURE_GID = { a: 1218147196, b: 1265258965 };
  const fixture = { a: null, b: null, pedido: false };
  const norm = t => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/\s+/g, ' ').trim();
  const slugT = t => norm(t).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const esCSB = t => /^SANTA BARBARA\b/.test(norm(t));
  function cargarFixture() {
    if (fixture.pedido) return; fixture.pedido = true;
    const sid = safe(() => GS.POSICIONES); if (!sid || typeof window.fetchGvizByGid !== 'function' && typeof fetchGvizByGid !== 'function') return;
    const fx = typeof fetchGvizByGid === 'function' ? fetchGvizByGid : window.fetchGvizByGid;
    ['a', 'b'].forEach(eq => {
      fx(sid, FIXTURE_GID[eq], 'A1:E200').then(rows => {
        const n = v => (v === '' || v == null || isNaN(Number(v))) ? null : Number(v);
        fixture[eq] = (rows || []).filter(r => r && /^\d+$/.test(String(r[0]).trim()) && String(r[1] || '').trim() && String(r[2] || '').trim())
          .map(r => ({ fecha: String(r[0]).trim(), local: String(r[1]).trim(), visitante: String(r[2]).trim(), gl: n(r[3]), gv: n(r[4]) }));
        dibujar(); avisarHub();
      }).catch(() => { fixture[eq] = []; });
    });
  }
  // Un partido de la liga cierra con el partido de Santa Bárbara de esa fecha
  function partidosLiga(csb) {
    const out = [];
    ['a', 'b'].forEach(eq => {
      (fixture[eq] || []).forEach(f => {
        if (esCSB(f.local) || esCSB(f.visitante)) return;
        const base = csb.find(p => p.equipo === eq && p.torneo === 'Torneo' && String(p.nFecha) === f.fecha);
        if (!base) return;
        out.push({
          id: `${eq}-l-${base.fecha}-${slugT(f.local)}-${slugT(f.visitante)}`, tipo: 'liga', equipo: eq, fecha: base.fecha,
          kickoff: base.kickoff, sinHora: base.sinHora, torneo: 'Torneo', nFecha: f.fecha,
          local: f.local, visitante: f.visitante, rival: f.visitante,
          jugado: f.gl != null && f.gv != null, gf: f.gl, gc: f.gv,
        });
      });
    });
    return out;
  }
  function partidos() {
    const year = hoyAR().slice(0, 4);
    const out = [];
    ['a', 'b'].forEach(eq => {
      const d = datos(eq); if (!d) return;
      (d.apertura || []).forEach(m => {
        const base = (d.partidos || []).find(p => String(p.fecha) === String(m.fecha)) || {};
        out.push(armar(eq, Object.assign({}, m, { local: base.local || m.local }), 'Torneo'));
      });
    });
    // Copas del año
    const cb = safe(() => COPA_BLOCKS) || {};
    Object.keys(cb).filter(k => k.includes(year)).forEach(k => (cb[k] || []).forEach(m => out.push(armar('a', m, k))));
    const ch = safe(() => _challengerMatch());
    if (ch) out.push(armar('a', ch, 'Copa Challenger'));
    (window.CSB_PRODE_FUENTES || []).forEach(f => (safe(() => typeof f.partidos === 'function' ? f.partidos() : f.partidos) || []).forEach(m => out.push(armar(f.equipo || 'a', m, f.torneo || 'Copa'))));
    if (prueba) {
      out.push(prueba);
      // Dos partidos de liga de prueba, que cierran con el de prueba
      if (!S._pruebaLiga) S._pruebaLiga = [['PRUEBA LOCAL', 'PRUEBA VISITANTE'], ['OTRO LOCAL', 'OTRO VISITANTE']];
    }
    const vistos = new Set();
    const csb = out.filter(p => p && p.fecha.slice(0, 4) === year && !vistos.has(p.id) && vistos.add(p.id))
      .map(p => { p.tipo = 'csb'; const db = S.partidosDb[p.id]; if (db && db.kickoff) p.kickoff = new Date(db.kickoff), p.sinHora = false; return p; });
    const pl = prueba ? S._pruebaLiga.map(([l, v]) => ({ id: `a-l-${prueba.fecha}-${slugT(l)}-${slugT(v)}`, tipo: 'liga', equipo: 'a', fecha: prueba.fecha, kickoff: prueba.kickoff, sinHora: false, torneo: 'Prueba', nFecha: '', local: l, visitante: v, rival: v, jugado: false, gf: null, gc: null, prueba: true })) : [];
    return csb.concat(partidosLiga(csb), pl).sort((x, y) => x.kickoff - y.kickoff || (x.tipo === 'liga') - (y.tipo === 'liga'));
  }
  const empezo = p => p.prueba ? false : Date.now() >= p.kickoff.getTime();

  // ── Estado ──
  const S = {
    tab: 'pron', rank: 'csb', ver: 'csb', liga: null,
    partidosDb: {}, pron: [], perfiles: {}, ligas: [], miembros: [],
    mios: {}, borrador: {}, guardando: {}, guardado: {}, error: '', msg: '',
    cargado: false, cargando: false,
  };
  let rootEl = null;

  async function cargar() {
    const c = client(); if (!c || S.cargando) return;
    S.cargando = true;
    try {
      const year = hoyAR().slice(0, 4);
      const pp = await c.from('prode_partidos').select('*').gte('fecha', `${year}-01-01`);
      S.partidosDb = {}; (pp.data || []).forEach(r => { S.partidosDb[r.partido_id] = r; });
      const ids = Object.keys(S.partidosDb);
      let pron = [];
      for (let i = 0; i < ids.length; i += 60) {
        const r = await c.from('prode_pronosticos').select('partido_id,user_id,gf,gc').in('partido_id', ids.slice(i, i + 60));
        pron = pron.concat(r.data || []);
      }
      S.pron = pron;
      const e = est(); const uid = e.conectado && e.uid;
      S.mios = {}; pron.filter(r => r.user_id === uid).forEach(r => { S.mios[r.partido_id] = r; });
      const uids = [...new Set(pron.map(r => r.user_id))];
      if (e.conectado) {
        const [lg, mb] = await Promise.all([c.from('prode_ligas').select('*').order('creado'), c.from('prode_miembros').select('liga_id,user_id')]);
        S.ligas = lg.data || []; S.miembros = mb.data || [];
        S.miembros.forEach(m => { if (!uids.includes(m.user_id)) uids.push(m.user_id); });
        if (S.liga && !S.ligas.some(l => l.id === S.liga)) S.liga = null;
      } else { S.ligas = []; S.miembros = []; }
      for (let i = 0; i < uids.length; i += 80) {
        const r = await c.from('perfiles').select('id,nombre,foto_url,jugador').in('id', uids.slice(i, i + 80));
        (r.data || []).forEach(p => { S.perfiles[p.id] = p; });
      }
      S.cargado = true; S.error = pp.error ? 'No pudimos cargar el Prode.' : '';
    } catch (err) { S.error = 'No pudimos cargar el Prode.'; }
    S.cargando = false;
    dibujar(); avisarHub();
  }

  // ── Puntos y ranking ──
  const signo = (a, b) => Math.sign(a - b);
  function puntos(pr, p) {
    if (!p || !p.jugado) return null;
    if (pr.gf === p.gf && pr.gc === p.gc) return PUNTOS.exacto;
    return signo(pr.gf, pr.gc) === signo(p.gf, p.gc) ? PUNTOS.ganador : 0;
  }
  // Modalidades: 'csb' solo Santa Bárbara (A y B) · 'a' toda la A · 'b' toda la B · 'ab' todo
  // Primera A juega la AIFA A y Primera B la AIFA C (desde 2027)
  const LIGA = { a: 'AIFA A', b: 'AIFA C' };
  const MODOS = [['csb', 'Santa Bárbara'], ['a', LIGA.a], ['b', LIGA.b], ['ab', 'Todos los partidos']];
  function entra(p, modo) {
    if (modo === 'ab') return true;
    if (modo === 'a' || modo === 'b') return p.equipo === modo;
    return p.tipo !== 'liga';
  }
  function ranking(filtro, soloUsuarios) {
    const ps = {}; partidos().forEach(p => { ps[p.id] = p; });
    const t = {};
    S.pron.forEach(r => {
      const p = ps[r.partido_id]; if (!p || !p.jugado) return;
      if (!entra(p, filtro)) return;
      if (soloUsuarios && !soloUsuarios.has(r.user_id)) return;
      const pts = puntos(r, p);
      const x = t[r.user_id] || (t[r.user_id] = { uid: r.user_id, pts: 0, exactos: 0, ganador: 0, jugados: 0 });
      x.pts += pts; x.jugados++; if (pts === PUNTOS.exacto) x.exactos++; else if (pts === PUNTOS.ganador) x.ganador++;
    });
    if (soloUsuarios) soloUsuarios.forEach(u => { if (!t[u]) t[u] = { uid: u, pts: 0, exactos: 0, ganador: 0, jugados: 0 }; });
    const nombre = u => (S.perfiles[u] && S.perfiles[u].nombre) || 'Sin nombre';
    const l = Object.values(t).sort((x, y) => y.pts - x.pts || y.exactos - x.exactos || nombre(x.uid).localeCompare(nombre(y.uid), 'es'));
    let pos = 0, prev = null;
    l.forEach((x, i) => { const k = x.pts + '|' + x.exactos; if (k !== prev) pos = i + 1; prev = k; x.pos = pos; });
    return l;
  }

  // ── Dibujo ──
  function avatar(uid) {
    const p = S.perfiles[uid] || {};
    const f = cuenta() && cuenta().foto ? cuenta().foto(p) : p.foto_url;
    const ini = String(p.nombre || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
    return f ? `<img src="${esc(f)}" alt="" loading="lazy">` : `<span>${esc(ini)}</span>`;
  }
  function equipoHtml(nombre) {
    const ini = String(nombre).split(/\s+/).filter(Boolean).slice(0, 3).map(w => w[0]).join('').toUpperCase();
    const crest = safe(() => _crestImgHtml(nombre)) || `<span>${esc(ini)}</span>`;
    const nom = safe(() => _rcxTitle(nombre)) || nombre;
    return `<span class="pd-team"><span class="pd-crest">${crest}</span><b>${esc(nom)}</b></span>`;
  }
  function etiqueta(p) {
    const fechaTxt = p.torneo === 'Torneo' ? (/^\d+$/.test(String(p.nFecha)) ? `Fecha ${p.nFecha}` : 'Torneo') : p.torneo;
    return `Primera ${p.equipo.toUpperCase()} · ${esc(fechaTxt)}`;
  }
  function faltaTxt(p) {
    const ms = p.kickoff.getTime() - Date.now();
    if (ms <= 0) return 'Cerrado';
    const h = Math.floor(ms / 3600000), d = Math.floor(h / 24);
    if (d >= 1) return `Cierra en ${d} d ${h % 24} h`;
    if (h >= 1) return `Cierra en ${h} h ${Math.floor(ms / 60000) % 60} min`;
    return `Cierra en ${Math.max(1, Math.floor(ms / 60000))} min`;
  }

  function dibujar() {
    if (!rootEl || !rootEl.isConnected) return;
    const e = est();
    const tabs = [['pron', 'Pronósticos'], ['rank', 'Ranking'], ['ligas', 'Ligas']];
    let cuerpo = '';
    if (!S.cargado) cuerpo = `<p class="pd-fine pd-pad">${S.error ? esc(S.error) : 'Cargando…'}</p>`;
    else if (S.tab === 'pron') cuerpo = vistaPron(e);
    else if (S.tab === 'rank') cuerpo = vistaRanking(e);
    else cuerpo = vistaLigas(e);
    const activo = document.activeElement && rootEl.contains(document.activeElement) ? document.activeElement.id : null;
    rootEl.innerHTML = `<section class="pd">
        <div class="pd-tabs" role="tablist">${tabs.map(([k, l]) => `<button role="tab" aria-selected="${S.tab === k}" class="${S.tab === k ? 'on' : ''}" data-pd="tab" data-v="${k}">${l}</button>`).join('')}</div>
        ${S.msg ? `<p class="pd-ok">${esc(S.msg)}</p>` : ''}${S.error && S.cargado ? `<p class="pd-err">${esc(S.error)}</p>` : ''}
        ${cuerpo}
      </section>`;
    if (activo) { const el = document.getElementById(activo); if (el) el.focus(); }
  }

  function resumenMio(e) {
    if (!e.conectado) return '';
    const r = ranking('csb'); const yo = r.find(x => x.uid === e.uid);
    if (!yo) return '';
    return `<div class="pd-me"><span><b>${yo.pts}</b> pts</span><span><b>${yo.pos}°</b> de ${r.length}</span><span><b>${yo.exactos}</b> exactos</span></div>`;
  }

  function vistaPron(e) {
    const ps = partidos();
    const ver = S.ver;
    const proximos = ps.filter(p => entra(p, ver) && !p.jugado && !empezo(p));
    const enJuego = ps.filter(p => entra(p, ver) && !p.jugado && empezo(p) && (p.tipo !== 'liga' || S.mios[p.id]));
    const jugados = ps.filter(p => entra(p, ver) && p.jugado && (p.tipo === 'liga' ? S.mios[p.id] : (S.mios[p.id] || S.partidosDb[p.id]))).reverse().slice(0, 10);
    const cta = !e.conectado ? `<div class="pd-cta"><p>Entrá con tu cuenta para pronosticar y aparecer en el ranking.</p><button class="pd-btn" data-pd="entrar">Entrar para jugar</button></div>` : '';
    const filtro = `<div class="v3p-seg pd-seg pd-ver" role="group" aria-label="Qué partidos ver">${MODOS.map(([k, l]) => `<button data-pd="ver" data-v="${k}" class="${ver === k ? 'on' : ''}">${l}</button>`).join('')}</div>`;
    // Agrupado por fecha: el partido de Santa Bárbara y, abajo, el resto de esa fecha
    const grupos = []; const idx = {};
    proximos.forEach(p => {
      const k = p.prueba ? 'prueba' : p.torneo === 'Torneo' ? `${p.equipo}|${p.nFecha}` : p.id;
      if (!(k in idx)) { idx[k] = grupos.length; grupos.push({ eq: p.equipo, nFecha: p.torneo === 'Torneo' ? p.nFecha : null, kick: p.kickoff, csb: [], liga: [] }); }
      grupos[idx[k]][p.tipo === 'liga' ? 'liga' : 'csb'].push(p);
    });
    const prox = grupos.length
      ? grupos.slice(0, 6).map(g => {
          const head = g.liga.length ? `<div class="pd-gh"><b>${LIGA[g.eq]}${g.nFecha ? ' · Fecha ' + esc(g.nFecha) : ''}</b><span>${g.liga.length + g.csb.length} partidos · ${esc(faltaTxt(g.liga[0] || g.csb[0]))}</span></div>` : '';
          return `<div class="pd-group">${head}${g.csb.map(p => cardProximo(p, e)).join('')}${g.liga.length ? `<div class="pd-lrows">${g.liga.map(p => cardLiga(p, e)).join('')}</div>` : ''}</div>`;
        }).join('')
      : `<div class="pd-empty"><b>No hay partidos para pronosticar todavía</b><p>Cuando estén cargados los partidos del Apertura 2027 con su fecha, aparecen acá para que cargues tu resultado.</p></div>`;
    const vivo = enJuego.length ? `<h4 class="pd-h">En juego</h4>${enJuego.map(p => cardJugado(p, e)).join('')}` : '';
    const jug = jugados.length ? `<h4 class="pd-h">Últimos partidos</h4>${jugados.map(p => cardJugado(p, e)).join('')}` : '';
    return `${resumenMio(e)}${cta}${filtro}<h4 class="pd-h">Próximos partidos</h4>${prox}${vivo}${jug}
      <p class="pd-fine pd-rules">3 puntos por resultado exacto y 1 por acertar quién gana o el empate. Se cuenta el resultado de los 90 minutos (sin penales). Podés pronosticar solo los partidos de Santa Bárbara o también el resto de la fecha de la AIFA A y la AIFA C: hay un ranking para cada opción. Los partidos de Santa Bárbara se pueden cambiar hasta que empiezan; el resto de cada fecha cierra cuando empieza el partido de Santa Bárbara de esa fecha.</p>`;
  }

  function valor(p, lado) {
    const b = S.borrador[p.id]; if (b && b[lado] != null) return b[lado];
    const m = S.mios[p.id]; return m ? m[lado] : null;
  }
  function stepper(p, lado, v, dis) {
    return `<div class="pd-step">
        <button ${dis} data-pd="menos" data-id="${esc(p.id)}" data-lado="${lado}" aria-label="Restar un gol">−</button>
        <output aria-live="polite">${v == null ? '–' : v}</output>
        <button ${dis} data-pd="mas" data-id="${esc(p.id)}" data-lado="${lado}" aria-label="Sumar un gol">+</button></div>`;
  }
  function estadoTxt(p) {
    return S.guardando[p.id] ? 'Guardando…' : S.guardado[p.id] === 'ok' ? 'Guardado ✓' : S.guardado[p.id] ? S.guardado[p.id] : (S.mios[p.id] ? 'Guardado ✓' : '');
  }
  // Partido del resto de la fecha: fila compacta (gf = local, gc = visitante)
  function cardLiga(p, e) {
    const dis = e.conectado ? '' : 'disabled';
    const st = estadoTxt(p);
    return `<div class="pd-lrow${S.mios[p.id] ? ' done' : ''}">
        ${equipoHtml(p.local)}
        <div class="pd-score">${stepper(p, 'gf', valor(p, 'gf'), dis)}<i>:</i>${stepper(p, 'gc', valor(p, 'gc'), dis)}</div>
        ${equipoHtml(p.visitante)}
        ${st ? `<small class="pd-st${S.mios[p.id] || S.guardado[p.id] === 'ok' ? ' ok' : ''}">${esc(st)}</small>` : ''}
      </div>`;
  }
  function cardProximo(p, e) {
    const gf = valor(p, 'gf'), gc = valor(p, 'gc');
    const st = S.guardando[p.id] ? 'Guardando…' : S.guardado[p.id] === 'ok' ? 'Guardado ✓' : S.guardado[p.id] ? S.guardado[p.id] : (S.mios[p.id] ? 'Guardado ✓' : 'Sin pronóstico');
    const dis = e.conectado ? '' : 'disabled';
    const step = (lado, v) => `<div class="pd-step">
        <button ${dis} data-pd="menos" data-id="${esc(p.id)}" data-lado="${lado}" aria-label="Restar un gol">−</button>
        <output aria-live="polite">${v == null ? '–' : v}</output>
        <button ${dis} data-pd="mas" data-id="${esc(p.id)}" data-lado="${lado}" aria-label="Sumar un gol">+</button></div>`;
    const sb = /visit/i.test(p.local) ? false : true;
    const ini = String(p.rival).split(/\s+/).filter(Boolean).slice(0, 3).map(w => w[0]).join('').toUpperCase();
    const crest = safe(() => _crestImgHtml(p.rival)) || `<span>${esc(ini)}</span>`;
    const nosotros = `<span class="pd-team"><span class="pd-crest"><img src="/logo-csb.webp" alt=""></span><b>Santa Bárbara</b></span>`;
    const ellos = `<span class="pd-team"><span class="pd-crest">${crest}</span><b>${esc(p.rival)}</b></span>`;
    return `<article class="pd-card${S.mios[p.id] ? ' done' : ''}">
        <div class="pd-meta"><span>${etiqueta(p)}</span><span>${esc(fechaCorta(p.fecha))}${p.sinHora ? '' : ' · ' + esc(horaAR(p.kickoff))}</span></div>
        <div class="pd-match">
          ${sb ? nosotros : ellos}
          <div class="pd-score">${sb ? step('gf', gf) : step('gc', gc)}<i>–</i>${sb ? step('gc', gc) : step('gf', gf)}</div>
          ${sb ? ellos : nosotros}
        </div>
        <div class="pd-foot"><span class="pd-st${S.mios[p.id] || S.guardado[p.id] === 'ok' ? ' ok' : ''}">${esc(st)}</span><span>${esc(faltaTxt(p))}${p.sinHora ? ' (sin horario confirmado)' : ''}</span></div>
        ${p.prueba && e.admin ? `<button class="pd-link red" data-pd="borrar-prueba" data-id="${esc(p.id)}">Borrar partido de prueba</button>` : ''}
      </article>`;
  }
  function cardJugado(p, e) {
    const mio = S.mios[p.id];
    const todos = S.pron.filter(r => r.partido_id === p.id);
    const pts = mio ? puntos(mio, p) : null;
    const acertaron = p.jugado ? todos.filter(r => puntos(r, p) > 0).length : null;
    const chip = pts == null ? '' : `<span class="pd-pts p${pts}">${pts === 3 ? '+3 exacto' : pts === 1 ? '+1 ganador' : '0'}</span>`;
    return `<article class="pd-card played">
        <div class="pd-meta"><span>${etiqueta(p)}</span><span>${esc(fechaCorta(p.fecha))}</span></div>
        <div class="pd-res"><span class="pd-rv">${p.tipo === 'liga' ? `${esc(safe(() => _rcxTitle(p.local)) || p.local)} vs ${esc(safe(() => _rcxTitle(p.visitante)) || p.visitante)}` : 'vs ' + esc(p.rival)}</span>
          <span class="pd-real">${p.jugado ? `${p.gf}-${p.gc}` : 'En juego'}</span>
          <span class="pd-mio">${mio ? `Tu pronóstico: <b>${mio.gf}-${mio.gc}</b>` : (e.conectado ? 'No pronosticaste' : '')}</span>${chip}</div>
        ${todos.length ? `<p class="pd-fine">${todos.length} ${todos.length === 1 ? 'pronóstico' : 'pronósticos'}${acertaron != null ? ` · ${acertaron} ${acertaron === 1 ? 'sumó' : 'sumaron'} puntos` : ''}</p>` : ''}
      </article>`;
  }

  function filaRanking(x, uid) {
    const p = S.perfiles[x.uid] || {};
    return `<div class="pd-row${x.uid === uid ? ' me' : ''}"><span class="pd-pos">${x.pos}</span><span class="pd-av">${avatar(x.uid)}</span>
        <span class="pd-rn"><b>${esc(p.nombre || 'Sin nombre')}${p.jugador ? ' <i class="pd-jug" title="Jugador del plantel">Jugador</i>' : ''}</b><small>${x.exactos} exactos · ${x.ganador} ganador · ${x.jugados} PJ</small></span><span class="pd-rp">${x.pts}</span></div>`;
  }
  function listaRanking(l, e, vacio) {
    if (!l.length) return `<p class="pd-fine pd-pad">${vacio}</p>`;
    const top = l.slice(0, 50);
    const yo = e.conectado ? l.find(x => x.uid === e.uid) : null;
    return `<div class="pd-rows">${top.map(x => filaRanking(x, e.uid)).join('')}${yo && !top.includes(yo) ? `<div class="pd-gap">···</div>${filaRanking(yo, e.uid)}` : ''}</div>`;
  }
  function vistaRanking(e) {
    const seg = MODOS;
    return `<div class="v3p-seg pd-seg" role="group" aria-label="Ranking">${seg.map(([k, l]) => `<button data-pd="rank" data-v="${k}" class="${S.rank === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <p class="pd-fine">${S.rank === 'csb' ? 'Solo los partidos de Santa Bárbara (Primera A y Primera B).' : S.rank === 'ab' ? 'Todos los partidos de la AIFA A y la AIFA C.' : `Todos los partidos de la ${LIGA[S.rank]}, incluidos los de Santa Bárbara.`}</p>
      <div class="gd-forms pd-quien" role="group" aria-label="Quiénes"><button data-pd="quien" data-v="todos" class="${S.quien !== 'plantel' ? 'on' : ''}">Todos</button><button data-pd="quien" data-v="plantel" class="${S.quien === 'plantel' ? 'on' : ''}">Liga del plantel</button></div>
      ${S.quien === 'plantel' ? '<p class="pd-fine">Solo los jugadores del club que vincularon su cuenta.</p>' : ''}
      ${listaRanking(ranking(S.rank, S.quien === 'plantel' ? plantel() : null), e, S.quien === 'plantel' ? 'Todavía no hay jugadores del plantel con puntos.' : 'Todavía no hay puntos. El ranking arranca con los primeros partidos jugados del año.')}`;
  }
  // Liga del plantel: cuentas vinculadas a una ficha de jugador
  function plantel() { return new Set(Object.values(S.perfiles).filter(p => p && p.jugador).map(p => p.id)); }

  function vistaLigas(e) {
    if (!e.conectado) return `<div class="pd-cta"><p>Con tu cuenta podés crear una liga privada y competir con tus amigos.</p><button class="pd-btn" data-pd="entrar">Entrar para jugar</button></div>`;
    if (S.liga) {
      const l = S.ligas.find(x => x.id === S.liga);
      const miembros = new Set(S.miembros.filter(m => m.liga_id === S.liga).map(m => m.user_id));
      return `<button class="pd-link" data-pd="ligas-volver">‹ Mis ligas</button>
        <div class="pd-liga-head"><b>${esc(l.nombre)}</b><span>${miembros.size} ${miembros.size === 1 ? 'jugador' : 'jugadores'}</span></div>
        <div class="pd-code"><span>Código para sumarse</span><b>${esc(l.codigo)}</b><button class="pd-btn sm" data-pd="compartir" data-v="${esc(l.codigo)}" data-n="${esc(l.nombre)}">Compartir</button></div>
        <div class="v3p-seg pd-seg" role="group" aria-label="Ranking">${MODOS.map(([k, lb]) => `<button data-pd="rank" data-v="${k}" class="${S.rank === k ? 'on' : ''}">${lb}</button>`).join('')}</div>
        ${listaRanking(ranking(S.rank, miembros), e, 'Todavía no hay puntos.')}
        ${S.confirmarSalir === l.id
          ? `<div class="pd-confirm"><span>¿Salir de ${esc(l.nombre)}?</span><button class="pd-btn sm ghost" data-pd="no-salir">No</button><button class="pd-btn sm red" data-pd="si-salir" data-v="${l.id}">Sí, salir</button></div>`
          : `<button class="pd-link red" data-pd="salir" data-v="${l.id}">Salir de la liga</button>`}`;
    }
    const general = ranking('csb');
    const mias = S.ligas.map(l => {
      const set = new Set(S.miembros.filter(m => m.liga_id === l.id).map(m => m.user_id));
      const r = ranking('csb', set); const yo = r.find(x => x.uid === e.uid);
      return `<button class="pd-liga" data-pd="abrir-liga" data-v="${l.id}"><span><b>${esc(l.nombre)}</b><small>${set.size} ${set.size === 1 ? 'jugador' : 'jugadores'} · código ${esc(l.codigo)}</small></span><em>${yo ? yo.pos + '°' : '–'}</em><i>›</i></button>`;
    }).join('');
    void general;
    return `${mias ? `<div class="pd-ligas">${mias}</div>` : '<p class="pd-fine pd-pad">Todavía no estás en ninguna liga. Creá una y pasale el código a tus amigos, o sumate a una con el código que te pasaron.</p>'}
      <form class="pd-form" data-pd-form="crear"><label for="pd-nueva">Crear una liga</label><div><input id="pd-nueva" maxlength="40" placeholder="Nombre de la liga" required><button class="pd-btn sm" type="submit">Crear</button></div></form>
      <form class="pd-form" data-pd-form="unirse"><label for="pd-cod">Sumarme con un código</label><div><input id="pd-cod" maxlength="6" placeholder="ABC123" autocapitalize="characters" autocomplete="off" required><button class="pd-btn sm" type="submit">Sumarme</button></div></form>`;
  }

  // ── Acciones ──
  const timers = {};
  function cambiar(id, lado, delta) {
    const b = S.borrador[id] || (S.borrador[id] = {});
    const otro = lado === 'gf' ? 'gc' : 'gf';
    const actual = valor({ id }, lado);
    b[lado] = Math.max(0, Math.min(20, (actual == null ? 0 : actual) + delta));
    if (valor({ id }, otro) == null) b[otro] = 0;
    S.guardado[id] = ''; dibujar();
    clearTimeout(timers[id]); timers[id] = setTimeout(() => guardar(id), 900);
  }
  async function guardar(id) {
    const p = partidos().find(x => x.id === id); const c = client(); if (!p || !c) return;
    const gf = valor(p, 'gf'), gc = valor(p, 'gc'); if (gf == null || gc == null) return;
    if (empezo(p)) { S.guardado[id] = 'El partido ya empezó'; dibujar(); return; }
    S.guardando[id] = true; dibujar();
    const kick = p.prueba ? new Date(`${p.fecha}T23:59:00-03:00`) : p.kickoff;
    const { error } = p.tipo === 'liga'
      ? await c.rpc('prode_pronosticar_liga', { p_partido: p.id, p_equipo: p.equipo, p_fecha: p.fecha, p_kickoff: kick.toISOString(), p_local: p.local, p_visitante: p.visitante, p_torneo: 'Fecha ' + p.nFecha, p_gl: gf, p_gv: gc })
      : await c.rpc('prode_pronosticar', { p_partido: p.id, p_equipo: p.equipo, p_fecha: p.fecha, p_kickoff: kick.toISOString(), p_rival: p.rival, p_torneo: p.torneo, p_gf: gf, p_gc: gc });
    S.guardando[id] = false;
    if (error) { S.guardado[id] = /empez/i.test(error.message) ? 'El partido ya empezó' : 'No se guardó, probá de nuevo'; dibujar(); return; }
    const e = est();
    S.mios[id] = { partido_id: id, user_id: e.uid, gf, gc };
    const i = S.pron.findIndex(r => r.partido_id === id && r.user_id === e.uid);
    if (i >= 0) S.pron[i] = S.mios[id]; else S.pron.push(S.mios[id]);
    if (!S.partidosDb[id]) S.partidosDb[id] = { partido_id: id, kickoff: kick.toISOString() };
    delete S.borrador[id]; S.guardado[id] = 'ok'; dibujar(); avisarHub();
  }
  async function rpc(nombre, args, ok) {
    const c = client(); if (!c) return null;
    S.error = ''; S.msg = '';
    const { data, error } = await c.rpc(nombre, args);
    if (error) { S.error = error.message.replace(/^.*?:\s*/, '') || 'Algo salió mal.'; dibujar(); return null; }
    if (ok) S.msg = ok;
    await cargarSilencioso();
    return data == null ? true : data;
  }
  async function cargarSilencioso() { S.cargando = false; await cargar(); }

  function onClick(ev) {
    const b = ev.target.closest('[data-pd]'); if (!b || !rootEl.contains(b)) return;
    const a = b.dataset.pd;
    if (a !== 'menos' && a !== 'mas') { S.msg = ''; S.error = ''; }
    if (a === 'tab') { S.tab = b.dataset.v; dibujar(); }
    else if (a === 'entrar') location.hash = 'perfil';
    else if (a === 'mas' || a === 'menos') cambiar(b.dataset.id, b.dataset.lado, a === 'mas' ? 1 : -1);
    else if (a === 'rank') { S.rank = b.dataset.v; dibujar(); }
    else if (a === 'ver') { S.ver = b.dataset.v; dibujar(); }
    else if (a === 'quien') { S.quien = b.dataset.v; dibujar(); }
    else if (a === 'abrir-liga') { S.liga = Number(b.dataset.v); dibujar(); }
    else if (a === 'ligas-volver') { S.liga = null; S.confirmarSalir = null; dibujar(); }
    else if (a === 'salir') { S.confirmarSalir = Number(b.dataset.v); dibujar(); }
    else if (a === 'no-salir') { S.confirmarSalir = null; dibujar(); }
    else if (a === 'si-salir') { const id = Number(b.dataset.v); S.confirmarSalir = null; S.liga = null; rpc('prode_salir_liga', { p_liga: id }, 'Saliste de la liga.'); }
    else if (a === 'compartir') {
      const txt = `Sumate a mi liga "${b.dataset.n}" del Prode de Santa Bárbara con el código ${b.dataset.v}: ${location.origin}/#juegos`;
      if (navigator.share) navigator.share({ text: txt }).catch(() => {});
      else if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => { S.msg = 'Copiamos la invitación. Pegala en el grupo.'; dibujar(); }, () => {});
    }
    else if (a === 'borrar-prueba') {
      const ids = [b.dataset.id].concat(partidos().filter(p => p.prueba && p.tipo === 'liga').map(p => p.id));
      prueba = null;
      (async () => { for (const id of ids.slice(1)) { const c = client(); if (c) await c.rpc('prode_borrar_partido', { p_partido: id }); } rpc('prode_borrar_partido', { p_partido: ids[0] }, 'Se borraron los partidos de prueba.'); })();
    }
  }
  async function onSubmit(ev) {
    const f = ev.target.closest('[data-pd-form]'); if (!f || !rootEl.contains(f)) return;
    ev.preventDefault();
    const v = f.querySelector('input').value.trim(); if (!v) return;
    if (f.dataset.pdForm === 'crear') {
      const cod = await rpc('prode_crear_liga', { p_nombre: v.slice(0, 40) }, null);
      if (cod) { const l = S.ligas.find(x => x.codigo === cod); if (l) S.liga = l.id; S.msg = `Liga creada. Pasales el código ${cod} a tus amigos.`; dibujar(); }
    } else {
      const id = await rpc('prode_unirse_liga', { p_codigo: v.toUpperCase() }, null);
      if (id) { S.liga = Number(id); S.msg = 'Te sumaste a la liga.'; dibujar(); }
    }
  }

  function mount(el) {
    if (!el) return;
    if (rootEl !== el) { rootEl = el; el.addEventListener('click', onClick); el.addEventListener('submit', onSubmit); }
    cargarFixture();
    const e = est();
    if (e.admin && /[?&]prode=prueba/.test(location.search) && !prueba) {
      const f = hoyAR();
      prueba = { id: `a-${f}`, equipo: 'a', fecha: f, kickoff: new Date(`${f}T23:59:00-03:00`), sinHora: false, rival: 'PARTIDO DE PRUEBA', torneo: 'Prueba', nFecha: '', local: 'LOCAL', jugado: false, gf: null, gc: null, prueba: true };
    }
    dibujar();
    // Espera a que carguen los partidos de la planilla
    const listo = () => partidos().length || (mount.intentos = (mount.intentos || 0) + 1) > 30;
    if (!listo()) { setTimeout(() => { if (rootEl && rootEl.isConnected) mount(rootEl); }, 1000); return; }
    S.cargado = false; cargar();
  }

  function resumen() {
    const e = est(); const ps = partidos();
    const prox = ps.filter(p => !p.jugado && !empezo(p));
    let main = 'Pronosticá cada partido', badge = '';
    if (e.conectado && S.cargado) {
      const r = ranking('csb'); const yo = r.find(x => x.uid === e.uid);
      main = yo ? `${yo.pts} pts · ${yo.pos}° de ${r.length}` : 'Todavía sin puntos';
      const faltan = prox.filter(p => p.tipo !== 'liga' && !S.mios[p.id]).length;
      if (faltan) badge = faltan === 1 ? '1 por pronosticar' : `${faltan} por pronosticar`;
    }
    const px = prox.filter(p => p.tipo !== 'liga');
    const sub = px.length ? `Próximo: vs ${px[0].rival} · ${fechaCorta(px[0].fecha)}` : 'Sin partidos para pronosticar por ahora';
    return { main, sub, badge };
  }
  const avisarHub = () => document.dispatchEvent(new Event('csb-juegos'));

  window.csbProde = { mount, resumen, _ranking: ranking, _partidos: partidos, _puntos: puntos, _fixture: fixture };

  { const el = document.getElementById('v3-prode'); if (el) mount(el); }
  // Cuenta: al entrar/salir se recarga
  let hook = 0;
  (function engancharCuenta() {
    const c = cuenta();
    if (c && c.onChange) { let k = null; c.onChange(e => { const nk = e.conectado + '|' + e.uid + '|' + e.admin; if (nk !== k) { k = nk; if (rootEl && rootEl.isConnected) mount(rootEl); } }); return; }
    if (hook++ < 40) setTimeout(engancharCuenta, 250);
  })();
  // El contador "Cierra en…" se actualiza cada minuto
  setInterval(() => { if (rootEl && rootEl.isConnected && S.tab === 'pron' && !document.activeElement?.closest?.('.pd-form')) dibujar(); }, 60000);
})();
