/* ═══════════════════════════════════════════════════════════════════════════
   SANTA BÁRBARA WRAPPED 2026
   Resumen del año en formato "historias" (tipo Spotify Wrapped):
   - Wrapped del club: el año en números, torneos, goleadores, partido del
     año, rival favorito / bestia negra, racha, local vs visitante, cierre.
   - Wrapped de un jugador: partidos, goles/asist (o vallas si es arquero),
     posición, rival favorito, mejor partido, dupla del año, títulos y una
     "personalidad" según sus números.
   Todo se calcula en el navegador con los mismos datos que ya usa el sitio
   (los 4 torneos de liga 2026, A y B, con el detalle de cada partido).
   Rutas: #wrapped (club) · #wrapped/<slug-del-jugador>
   ═══════════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  const YEAR = 2026;
  const AUTO_MS = 6500;

  const esc = t => String(t == null ? '' : t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\(c\)/g, '').replace(/\s+/g, ' ').trim();
  const slug = s => (typeof slugify === 'function' ? slugify(s) : norm(s).replace(/[^a-z0-9]+/g, '-'));
  const cleanName = s => String(s || '').replace(/\(c\)/ig, '').replace(/\s+/g, ' ').trim();
  const crest = n => { try { return _crestImgHtml(n); } catch (e) { return ''; } };
  const teamShort = n => { try { return typeof _teamShort === 'function' ? _teamShort(n) : n; } catch (e) { return n; } };
  const pct = (a, b) => b > 0 ? Math.round(a / b * 100) : 0;

  const POS_NAME = {
    ARQ: 'Arquero', DFC: 'Defensor central', DFD: 'Lateral derecho', DFI: 'Lateral izquierdo', DEF: 'Defensor', LD: 'Lateral derecho', LI: 'Lateral izquierdo',
    MC: 'Mediocampista central', MCD: 'Volante central', MCI: 'Volante', MCO: 'Enganche', MI: 'Volante izquierdo', MD: 'Volante derecho',
    DC: 'Delantero centro', DEL: 'Delantero', ED: 'Extremo derecho', EI: 'Extremo izquierdo', ATI: 'Extremo izquierdo', ATD: 'Extremo derecho'
  };

  // ── Datos ────────────────────────────────────────────────────────────────
  // Liga: los 4 torneos 2026 (detalle + tabla). Copas: Recopa A y B (fases
  // eliminatorias) y la Copa Challenger (final única: entra sola apenas se
  // carga el resultado; mientras tanto se muestra como "lo que viene").
  // Los DATA_* del sitio son `const` globales (no cuelgan de window): se leen así.
  const g_ = n => { try { return new Function(`return typeof ${n} !== 'undefined' ? ${n} : null`)(); } catch (e) { return null; } };
  const LIGA = [
    { key: 'apA', sq: 'A', torneo: 'Apertura', get: () => g_('DATA_A_APERTURA2026') },
    { key: 'clA', sq: 'A', torneo: 'Clausura', get: () => g_('DATA_A') },
    { key: 'apB', sq: 'B', torneo: 'Apertura', get: () => g_('DATA_B_APERTURA2026') },
    { key: 'clB', sq: 'B', torneo: 'Clausura', get: () => g_('DATA_B') },
  ];
  const COPAS = [
    { key: 'rcA', sq: 'A', torneo: 'Recopa', badge: 'Recopa 2026', list: () => { const c = g_('COPA_BLOCKS'); return (c && c['Recopa 2026']) || []; } },
    { key: 'rcB', sq: 'B', torneo: 'Recopa', badge: 'Recopa AIFA B 2026', list: () => { const d = g_('DATA_B_RECOPA2026'); return (d && d.apertura) || []; } },
    { key: 'chA', sq: 'A', torneo: 'Challenger', badge: 'Copa Challenger 2026', list: () => { const d = g_('DATA_A_CHALLENGER2026'); return (d && d.apertura) || []; } },
  ];
  // Orden cronológico aproximado del año: Apertura → Recopa → Clausura → Challenger
  const ORD = { apA: 0, apB: 0, rcA: 1, rcB: 1, clA: 2, clB: 2, chA: 3 };
  function dataReady() {
    return LIGA.every(s => { const d = s.get(); return d && Array.isArray(d.apertura) && d.apertura.length && Array.isArray(d.partidos) && d.partidos.length; });
  }
  // Las copas se bajan de la planilla unos segundos después que la liga: se
  // espera a tenerlas (con tope de tiempo) y el cálculo se rehace si cambian.
  const copasReady = () => COPAS.every(c => c.list().length > 0);
  const dataSig = () => LIGA.map(s => { const d = s.get(); return d ? (d.apertura || []).length + ':' + (d.apertura || []).filter(m => m.resultado).length : 0; }).join(',') + '|' + COPAS.map(c => c.list().length + ':' + c.list().filter(m => m && m.resultado).length).join(',');
  function mkMatch(m, src, badge, kind) {
    const g = _csbGoles(m);
    if (g.csb == null || g.riv == null || isNaN(g.csb) || isNaN(g.riv)) return null;
    let res = g.csb > g.riv ? 'w' : g.csb < g.riv ? 'l' : 'd';
    let penWin = null;
    if (res === 'd' && m.penales && /\d+\s*-\s*\d+/.test(m.penales)) {
      const [p1, p2] = String(m.penales).match(/\d+/g).map(Number);
      const pg = _csbGoles({ ...m, gf: p1, gc: p2 });
      penWin = pg.csb > pg.riv;
    }
    const loc = String(m.local || '').trim().toUpperCase();
    const round = kind === 'copa' ? String(m.posCSB || m.fecha || '').trim() : '';
    return { ...m, src: src.key, sq: src.sq, torneo: src.torneo, kind, badge, round, csb: g.csb, riv: g.riv, res, penWin,
      cond: loc === 'LOCAL' ? 'L' : loc === 'NEUTRAL' ? 'N' : 'V', ord: ORD[src.key] * 100 + (parseInt(m.fecha) || 0) };
  }

  // Jugadores de una lista de partidos (titular o entró = jugó)
  function aggPlayers(matches) {
    const players = {};
    matches.forEach(m => {
      const played = (m.jugadores || []).filter(j => j && j.nombre && (j.titular || j.entro));
      played.forEach(j => {
        const name = cleanName(j.nombre);
        const k = norm(name);
        const p = players[k] || (players[k] = { name, key: k, pj: 0, tit: 0, sup: 0, g: 0, a: 0, vi: 0, arq: 0, rojas: 0, pos: {}, ms: [], sqs: {}, torneos: {} });
        p.pj++; if (j.titular) p.tit++; else p.sup++;
        const g = Number(j.goles) || 0, a = Number(j.asist) || 0;
        p.g += g; p.a += a; p.rojas += Number(j.rojas) || 0;
        const pos = String(j.pos || '').toUpperCase().trim();
        if (pos) p.pos[pos] = (p.pos[pos] || 0) + 1;
        if (pos === 'ARQ') { p.arq++; if (m.riv === 0) p.vi++; }
        if (m.riv === 0) p.cs = (p.cs || 0) + 1;
        if (/\(c\)/i.test(j.nombre) || j.capitan || j.esCapitan) {
          p.cap = (p.cap || 0) + 1;
          p.capRec = p.capRec || { w: 0, d: 0, l: 0 }; p.capRec[m.res]++;
          p.capSq = p.capSq || {}; p.capSq[m.sq] = (p.capSq[m.sq] || 0) + 1;
        }
        p.sqs[m.sq] = (p.sqs[m.sq] || 0) + 1;
        const t = p.torneos[m.src] || (p.torneos[m.src] = { pj: 0, g: 0, a: 0, vi: 0 });
        t.pj++; t.g += g; t.a += a; if (pos === 'ARQ' && m.riv === 0) t.vi++;
        p.ms.push({ m, g, a, pos, tit: !!j.titular, played: played.map(x => norm(cleanName(x.nombre))) });
      });
    });
    return Object.values(players).map(p => {
      const posSorted = Object.entries(p.pos).sort((a, b) => b[1] - a[1]);
      p.mainPos = posSorted[0] ? posSorted[0][0] : '';
      p.otherPos = posSorted.slice(1).map(x => x[0]);
      p.ga = p.g + p.a;
      p.mainSq = (p.sqs.A || 0) >= (p.sqs.B || 0) ? 'A' : 'B';
      p.both = !!(p.sqs.A && p.sqs.B);
      p.isArq = p.mainPos === 'ARQ';
      p.cs = p.cs || 0;
      p.cap = p.cap || 0;
      // "Muros": arqueros por sus vallas; defensores por los partidos que
      // jugaron con el arco en cero (así el podio siempre tiene 3 nombres).
      p.muro = p.isArq ? p.vi : /^(DF|LD|LI|DEF)/.test(p.mainPos) ? p.cs : 0;
      p.muroRol = p.isArq ? 'Arquero' : 'Defensa';
      return p;
    });
  }

  let _cache = null, _sig = '';
  function build() {
    const sig = dataSig();
    if (_cache && sig === _sig) return _cache;
    _sig = sig;
    const all = [];
    const torneos = [];
    LIGA.forEach(src => {
      const d = src.get();
      const byF = new Map((d.partidos || []).map(p => [String(p.fecha).trim(), p]));
      (d.apertura || []).forEach(det => {
        const p = byF.get(String(det.fecha).trim()) || {};
        const m = mkMatch({ ...p, ...det, local: p.local != null ? p.local : det.local, rival: det.rival || p.rival }, src, d.badge, 'liga');
        if (m) all.push(m);
      });
      torneos.push({ key: src.key, sq: src.sq, torneo: src.torneo, badge: d.badge, own: (d.tabla || []).find(r => r.csb) || null, total: (d.tabla || []).length });
    });
    const copas = [];
    COPAS.forEach(src => {
      const raw = src.list();
      const ms = raw.map(m => mkMatch(m, src, src.badge, 'copa')).filter(Boolean).sort((a, b) => (parseInt(a.fecha) || 0) - (parseInt(b.fecha) || 0));
      ms.forEach(m => all.push(m));
      // Resultado de la copa: campeón / eliminado en tal ronda / pendiente
      const last = ms[ms.length - 1];
      const pending = raw.find(m => m && (m.resultado == null || m.resultado === ''));
      let estado = null;
      if (last) {
        const won = last.res === 'w' || (last.res === 'd' && last.penWin === true);
        if (won && /final/i.test(last.round) && !/semi|cuartos|octavos/i.test(last.round)) estado = { t: 'Campeón', champ: true };
        else if (!won) estado = { t: `Eliminados en ${last.round.toLowerCase().replace(/^fase de /, '')}${last.res === 'd' ? ' (por penales)' : ''}`, champ: false };
        else if (pending) estado = { t: 'En juego', champ: false };
      }
      copas.push({ key: src.key, sq: src.sq, torneo: src.torneo, badge: src.badge, ms, estado, pending: pending || null });
    });
    all.sort((a, b) => a.ord - b.ord);
    _cache = { all, torneos, copas, byScope: {} };
    return _cache;
  }

  // Todo lo calculado para un alcance: 'all' (club), 'A' o 'B'
  function scope(sc) {
    const D = build();
    if (D.byScope[sc]) return D.byScope[sc];
    const matches = D.all.filter(m => sc === 'all' || m.sq === sc);
    const liga = matches.filter(m => m.kind === 'liga');
    const team = ms => {
      const t = { pj: ms.length, w: 0, d: 0, l: 0, gf: 0, gc: 0, vi: 0, pts: 0 };
      ms.forEach(m => { t[m.res]++; t.gf += m.csb; t.gc += m.riv; if (m.riv === 0) t.vi++; });
      t.pts = t.w * 3 + t.d; t.ef = pct(t.pts, t.pj * 3);
      return t;
    };
    const condStats = c => { const ms = matches.filter(m => m.cond === c); const pts = ms.reduce((s, m) => s + (m.res === 'w' ? 3 : m.res === 'd' ? 1 : 0), 0); return { pj: ms.length, ef: pct(pts, ms.length * 3), w: ms.filter(m => m.res === 'w').length }; };
    const wins = matches.filter(m => m.res === 'w').sort((a, b) => (b.csb - b.riv) - (a.csb - a.riv) || b.csb - a.csb);
    const streak = sq => {
      let best = { n: 0, from: null, to: null }, cur = 0, start = null;
      liga.filter(m => m.sq === sq).forEach(m => {
        if (m.res !== 'l') { if (!cur) start = m; cur++; if (cur > best.n) best = { n: cur, from: start, to: m }; }
        else cur = 0;
      });
      return best;
    };
    const riv = {};
    matches.forEach(m => {
      const k = m.rival + '|' + m.sq;
      const r = riv[k] || (riv[k] = { rival: m.rival, sq: m.sq, pj: 0, w: 0, d: 0, l: 0, gf: 0, gc: 0 });
      r.pj++; r[m.res]++; r.gf += m.csb; r.gc += m.riv;
    });
    const rivales = Object.values(riv);
    const favorito = [...rivales].sort((a, b) => (b.w * 3 + b.d) - (a.w * 3 + a.d) || (b.gf - b.gc) - (a.gf - a.gc) || b.gf - a.gf)[0] || null;
    const bestia = [...rivales].filter(r => r.l > 0).sort((a, b) => b.l - a.l || (b.gc - b.gf) - (a.gc - a.gf))[0] || null;
    const players = aggPlayers(matches);
    ['A', 'B'].forEach(q => {
      const mx = Math.max(0, ...players.map(p => (p.capSq && p.capSq[q]) || 0));
      players.forEach(p => { if (mx >= 5 && p.capSq && p.capSq[q] === mx) p.capitanDe = q; });
    });
    const out = { sc, matches, liga, team: (k) => team(k === 'liga' ? liga : k === 'copa' ? matches.filter(m => m.kind === 'copa') : matches), condStats, wins, streak, favorito, bestia, players,
      byKey: Object.fromEntries(players.map(p => [p.key, p])), torneos: D.torneos.filter(t => sc === 'all' || t.sq === sc), copas: D.copas.filter(c => sc === 'all' || c.sq === sc) };
    D.byScope[sc] = out;
    return out;
  }
  const titlesOf = sc => {
    const D = build();
    const t = [];
    D.torneos.forEach(x => { if ((sc === 'all' || x.sq === sc) && x.torneo === 'Clausura' && x.sq === 'A' && x.own && String(x.own.pos).replace(/\D/g, '') === '1') t.push(x.badge); });
    D.copas.forEach(c => { if ((sc === 'all' || c.sq === sc) && c.estado && c.estado.champ) t.push(c.badge); });
    return t;
  };

  function top(list, k, n, filter) {
    const arr = list.filter(p => (p[k] || 0) > 0 && (!filter || filter(p))).sort((a, b) => b[k] - a[k] || (k === 'muro' ? (b.isArq - a.isArq) : 0) || b.pj - a.pj);
    return arr.slice(0, n);
  }
  // Puesto en el plantel/club (empates comparten puesto)
  function rankIn(list, p, k) {
    return list.filter(x => (x[k] || 0) > (p[k] || 0)).length + 1;
  }
  const rankTxt = (list, p, k, label) => { const r = rankIn(list, p, k); return r <= 5 ? `${r}° ${label} del club en ${YEAR}` : ''; };

  // ── Personalidad ─────────────────────────────────────────────────────────
  function personality(p, teamPj) {
    const share = teamPj ? p.pj / teamPj : 0;
    const gpp = p.pj ? p.g / p.pj : 0, gapp = p.pj ? p.ga / p.pj : 0;
    const nPos = 1 + p.otherPos.length;
    const lateral = /^(DFD|DFI|LD|LI)$/.test(p.mainPos), def = /^(DF|LD|LI|DEF)/.test(p.mainPos);
    if (p.capitanDe) return { t: 'El Capitán', d: `Llevaste la cinta ${p.cap} veces, más que nadie en la Primera ${p.capitanDe}. Cuando había que poner la cara, la pusiste vos.`, e: '©️' };
    if (p.isArq && p.vi >= 8) return { t: 'El Muro', d: `${p.vi} vallas invictas en ${p.arq} partidos. Hacerte un gol fue una de las cosas más difíciles del año.`, e: '🧱' };
    if (p.isArq && p.vi >= 3) return { t: 'El Guardián', d: `${p.vi} veces cerraste el arco en cero. Cuando el equipo te necesitó, apareciste.`, e: '🧤' };
    if (p.isArq) return { t: 'El Último Bastión', d: `${p.arq} partidos bajo los tres palos, bancando cada pelota. El puesto más ingrato y lo bancaste.`, e: '🧤' };
    if (p.g >= 12) return { t: 'El Killer', d: `${p.g} goles en ${p.pj} partidos. Dentro del área no perdonaste a nadie.`, e: '🎯' };
    if (p.g >= 8) return { t: 'El Goleador', d: `${p.g} goles en el año. Cuando la tocabas cerca del arco, temblaban.`, e: '⚽' };
    if (p.mainPos === 'MCO' && p.a >= 3) return { t: 'El Cerebro', d: `Desde el enganche pusiste ${p.a} asistencias. El equipo pensaba a través tuyo.`, e: '🧠' };
    if (p.a >= 4 && p.a > p.g) return { t: 'El Socio', d: `${p.a} asistencias. Jugaste para que se luzcan los de adelante, y lo lograste.`, e: '🤝' };
    if (p.pj >= 6 && gapp >= 0.6) return { t: 'El Desequilibrante', d: `${p.ga} goles y asistencias en ${p.pj} partidos. Cada vez que la agarrabas, pasaba algo.`, e: '⚡' };
    if (nPos >= 4) return { t: 'El Comodín', d: `Jugaste en ${nPos} posiciones distintas. Donde te puso el técnico, cumpliste.`, e: '🃏' };
    if (p.sup > p.tit && p.sup >= 4) return { t: 'El Factor Banco', d: `Entraste desde el banco ${p.sup} veces y siempre para sumar. El cambio que cambia partidos.`, e: '🔄' };
    if (lateral && p.ga >= 2) return { t: 'El Lateral Todoterreno', d: `Defendiste tu banda y encima aportaste ${p.ga} ${p.ga === 1 ? 'participación' : 'participaciones'} de gol. Ida y vuelta los 90.`, e: '🏎️' };
    if (def && p.cs >= 6) return { t: 'El Caudillo', d: `Con vos en la defensa, el arco quedó en cero ${p.cs} veces. Pierna fuerte y cabeza fría.`, e: '🛡️' };
    if (share >= 0.85) return { t: 'El Fijo', d: `Jugaste ${p.pj} de ${teamPj} partidos. Imposible armar el equipo sin vos.`, e: '🔒' };
    if (p.pj <= 4) return { t: 'El As Bajo la Manga', d: `Pocos partidos, pero cada vez que te tocó estuviste a la altura. El año que viene, más.`, e: '🂡' };
    if (/^M/.test(p.mainPos)) return { t: 'El Motor', d: `${p.pj} partidos corriendo para todos lados. El equipo funcionó con tu pila.`, e: '⚙️' };
    if (def) return { t: 'El Caudillo', d: `${p.pj} partidos defendiendo la camiseta. Atrás no se pasaba fácil.`, e: '🛡️' };
    if (/^(DC|DEL|ED|EI|ATI|ATD)$/.test(p.mainPos)) return { t: 'El Punta', d: `Presionaste, ganaste duelos y abriste espacios. Arriba se juega así.`, e: '🔥' };
    return { t: 'El Soldado', d: `${p.pj} partidos, siempre a disposición y dejando todo.`, e: '💪' };
  }

  // Frases según los números de cada uno (para que cada Wrapped se sienta propio)
  const frasePJ = (p, share) => {
    const tr = p.pj ? p.tit / p.pj : 0;
    if (share >= 0.95) return 'No te perdiste prácticamente ninguno. Presente siempre.';
    if (tr >= 0.9 && p.pj >= 10) return 'Titular indiscutido: cuando estabas, arrancabas.';
    if (share >= 0.7) return 'Fuiste una pieza fija del equipo todo el año.';
    if (p.sup > p.tit) return 'Desde el banco o en cancha, siempre listo para entrar.';
    if (share >= 0.4) return 'Sumaste minutos importantes durante todo el año.';
    return 'Cada partido que te tocó, lo dejaste todo.';
  };
  const fraseGol = p => {
    if (p.g >= 10) return 'Doble dígito de goles: eso es de goleador de raza.';
    if (p.g >= 5) return 'Te acostumbraste a gritarlos. Y al equipo le encantó.';
    if (p.a >= 4) return 'Más que hacerlos, los fabricaste.';
    if (p.g >= 1 && p.a >= 1) return 'Gol y pase gol: completo.';
    if (p.g >= 1) return `Ese gol${p.g > 1 ? ' (y los otros)' : ''} ya es parte de la historia del club.`;
    if (p.a >= 1) return 'Un pase de gol también se festeja como propio.';
    return '';
  };
  // ── Análisis (márgenes, primer gol, remontadas, estilo) ──────────────────
  // Los parciales de la planilla son marcadores en distintos momentos del
  // partido ("0-1, 2-1"), y según el torneo vienen Local-Visitante o
  // Santa Bárbara primero: se orientan contra el resultado final. Si el
  // partido es ambiguo (ej. un 1-1 que se puede leer de las dos formas),
  // no se usa para el primer gol / remontada.
  const _pairs = m => (String(m.parciales || '').match(/\d+\s*-\s*\d+/g) || []).map(x => x.split('-').map(n => parseInt(n, 10)));
  const _fits = (m, pairs, o) => pairs.map(([a, b]) => o ? [b, a] : [a, b]).every(([x, y], i, arr) => x <= m.csb && y <= m.riv && (i === 0 || (x >= arr[i - 1][0] && y >= arr[i - 1][1])));
  // Cómo escribe los parciales cada torneo/copa (0 = Santa Bárbara primero,
  // 1 = rival primero, o 'loc' = Local-Visitante), sacado de los partidos
  // que no tienen ambigüedad — se usa para leer los empates (ej. 1-0; 1-1).
  let _orientCache = null;
  function orientOf(m) {
    if (!_orientCache || _orientCache.sig !== _sig) {
      const votes = {};
      build().all.forEach(x => {
        const pr = _pairs(x); if (!pr.length) return;
        const ok = [0, 1].filter(o => _fits(x, pr, o));
        if (ok.length !== 1) return;
        const v = votes[x.src] || (votes[x.src] = { sb0: 0, sb1: 0, locOk: 0, locNo: 0 });
        v['sb' + ok[0]]++;
        const locO = x.cond === 'L' ? 0 : 1;
        if (locO === ok[0]) v.locOk++; else v.locNo++;
      });
      const res = {};
      Object.entries(votes).forEach(([k, v]) => { res[k] = v.locOk >= v.sb0 && v.locOk >= v.sb1 && v.locNo === 0 ? 'loc' : v.sb0 >= v.sb1 ? 0 : 1; });
      _orientCache = { sig: _sig, res };
    }
    const r = _orientCache.res[m.src];
    if (r === 'loc') return m.cond === 'L' ? 0 : 1;
    return r == null ? null : r;
  }
  function flow(m) {
    const pairs = _pairs(m);
    const ok = [0, 1].filter(o => _fits(m, pairs, o));
    let seq = null;
    if (ok.length === 2 && pairs.some(([a, b]) => a !== b)) {
      const o = orientOf(m);
      if (o != null) seq = pairs.map(([a, b]) => o ? [b, a] : [a, b]);
    }
    if (ok.length === 1) seq = pairs.map(([a, b]) => ok[0] ? [b, a] : [a, b]);
    else if (ok.length === 2 && pairs.every(([a, b]) => a === b)) seq = pairs; // simétrico: da igual
    if (seq && (seq.length === 0 || seq[seq.length - 1][0] !== m.csb || seq[seq.length - 1][1] !== m.riv)) seq = [...(seq || []), [m.csb, m.riv]];
    if (!seq && !pairs.length) seq = [[m.csb, m.riv]];
    if (!seq) return null;
    const first = seq.find(([x, y]) => x + y > 0);
    let firstGoal = null;
    if (first) { if (first[1] === 0) firstGoal = 'csb'; else if (first[0] === 0) firstGoal = 'riv'; }
    if (m.csb + m.riv === 0) firstGoal = 'none';
    const wasBehind = seq.some(([x, y]) => x < y), wasAhead = seq.some(([x, y]) => x > y);
    return { firstGoal, wasBehind, wasAhead };
  }
  function analytics(matches) {
    const wins = matches.filter(m => m.res === 'w'), losses = matches.filter(m => m.res === 'l');
    const mg = (arr, a, b) => arr.filter(m => { const d = Math.abs(m.csb - m.riv); return d >= a && (b == null || d <= b); }).length;
    const scores = {};
    matches.forEach(m => { const k = `${m.csb}-${m.riv}`; scores[k] = (scores[k] || 0) + 1; });
    const topScore = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
    const rec = () => ({ w: 0, d: 0, l: 0, n: 0 });
    const first = { csb: rec(), riv: rec() };
    let remontadas = 0, rescatados = 0, perdidos = 0, known = 0;
    const remList = [];
    matches.forEach(m => {
      const f = flow(m); if (!f) return;
      known++;
      if (f.firstGoal === 'csb' || f.firstGoal === 'riv') { const r = first[f.firstGoal]; r[m.res]++; r.n++; }
      if (f.wasBehind && m.res === 'w') { remontadas++; remList.push(m); }
      if (f.wasBehind && m.res === 'd') rescatados++;
      if (f.wasAhead && m.res !== 'w') perdidos++;
    });
    const n = matches.length || 1;
    const vi = matches.filter(m => m.riv === 0).length;
    return {
      pj: matches.length, w: wins.length, l: losses.length,
      w1: mg(wins, 1, 1), w2: mg(wins, 2, 2), w3: mg(wins, 3), l1: mg(losses, 1, 1), l2: mg(losses, 2, 2), l3: mg(losses, 3),
      topScore, first, remontadas, rescatados, perdidos, remList, known,
      gfpm: matches.reduce((s, m) => s + m.csb, 0) / n, gcpm: matches.reduce((s, m) => s + m.riv, 0) / n,
      viPct: vi / n, oneGoalPct: wins.length ? mg(wins, 1, 1) / wins.length : 0, winPct: wins.length / n,
    };
  }
  function styleOf(an, L, V) {
    const f1 = x => x.toFixed(1).replace('.', ',');
    let st;
    if (an.gfpm >= 2 && an.gcpm <= 1) st = { t: 'Aplanadora', d: 'Mucho gol y arco seguro: el equipo dominó de punta a punta.', e: '🚜' };
    else if (an.gfpm >= 2) st = { t: 'Ofensivo y vertical', d: `Se jugó al ataque: ${f1(an.gfpm)} goles por partido y partidos abiertos.`, e: '⚡' };
    else if (an.gcpm <= 0.9) st = { t: 'Sólido y ordenado', d: 'Primero el arco en cero: el equipo se hizo fuerte desde atrás.', e: '🧱' };
    else if (an.winPct < 0.3) st = { t: 'Peleador', d: `Un año duro, pero el equipo nunca dejó de competir: ${an.l1} de las derrotas fueron por un solo gol.`, e: '🥊' };
    else if (an.oneGoalPct >= 0.5 && an.w >= 4) st = { t: 'Ganar sufriendo', d: 'Partidos cerrados que se ganaron por la mínima. Corazón y aguante.', e: '😤' };
    else st = { t: 'Equilibrado', d: 'Ni todo ataque ni todo defensa: un equipo que sabe jugar a lo que pide el partido.', e: '⚖️' };
    const tr = [];
    if (an.remontadas >= 3) tr.push('Remontador');
    if (an.w3 >= 3) tr.push('Con pegada');
    if (an.viPct >= 0.35) tr.push('Arco en cero');
    if (an.oneGoalPct >= 0.4 && an.w >= 4) tr.push('Sabe ganar por la mínima');
    if (L && V && L.pj && V.pj && L.ef - V.ef >= 15) tr.push('Fuerte de local');
    if (L && V && L.pj && V.pj && V.ef - L.ef >= 15) tr.push('Viajero');
    if (an.first.csb.n >= 4 && (an.first.csb.w + an.first.csb.d) / an.first.csb.n >= 0.9) tr.push('No suelta las ventajas');
    st.traits = tr.slice(0, 3);
    st.bars = [
      { l: 'Goles a favor por partido', v: f1(an.gfpm), p: Math.min(1, an.gfpm / 3) },
      { l: 'Goles en contra por partido', v: f1(an.gcpm), p: Math.min(1, an.gcpm / 3), bad: true },
      { l: 'Partidos con el arco en cero', v: Math.round(an.viPct * 100) + '%', p: an.viPct },
      { l: 'Victorias por un gol', v: Math.round(an.oneGoalPct * 100) + '%', p: an.oneGoalPct },
    ];
    return st;
  }

  // ── Slides ───────────────────────────────────────────────────────────────
  const BG = {
    green: 'linear-gradient(160deg,#0f5132 0%,#0b2b1c 55%,#04100a 100%)',
    lime: 'linear-gradient(160deg,#9be15d 0%,#2fbf71 55%,#0b3d24 100%)',
    gold: 'linear-gradient(160deg,#ffd36b 0%,#e0a52a 45%,#4a3005 100%)',
    purple: 'linear-gradient(160deg,#a98bff 0%,#5b3fd1 50%,#160d3d 100%)',
    blue: 'linear-gradient(160deg,#7cc8ff 0%,#2a6fdb 50%,#0a1d45 100%)',
    pink: 'linear-gradient(160deg,#ff8fb1 0%,#e0457b 50%,#3d0b1f 100%)',
    orange: 'linear-gradient(160deg,#ffb36b 0%,#f0662a 50%,#43150a 100%)',
    red: 'linear-gradient(160deg,#ff7a7a 0%,#c0392b 50%,#2e0707 100%)',
    dark: 'radial-gradient(120% 90% at 50% 0%,#1d6b45 0%,#07160e 60%,#030805 100%)',
    epic: 'radial-gradient(90% 60% at 50% 38%,rgba(255,196,74,.42) 0%,rgba(255,120,40,.18) 35%,transparent 70%),linear-gradient(180deg,#140805 0%,#2a0f05 45%,#050302 100%)',
  };
  const S = (bg, html, opts) => ({ bg: BG[bg] || bg, html, ...(opts || {}) });
  const big = (n, cls) => `<div class="wr-big ${cls || ''}" data-count="${esc(n)}">${esc(n)}</div>`;
  const kicker = t => `<div class="wr-k">${t}</div>`;
  const crestBox = n => `<span class="wr-crest">${crest(n)}</span>`;
  const shield = () => `<img class="wr-shield" src="/logo-csb.webp" alt="Santa Bárbara">`;

  const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
  const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  function fechaLarga(dia) {
    const m = /(\d{1,2})\/(\d{1,2})\/(\d{2,4})/.exec(String(dia || ''));
    if (!m) return String(dia || '');
    const d = new Date(+(m[3].length === 2 ? '20' + m[3] : m[3]), +m[2] - 1, +m[1]);
    return `${DIAS[d.getDay()][0].toUpperCase() + DIAS[d.getDay()].slice(1)} ${d.getDate()} de ${MESES[d.getMonth()]}`;
  }
  const SC_NAME = { all: 'Santa Bárbara', A: 'Primera A', B: 'Primera B' };
  const scopeTabs = cur => `<div class="wr-scopes">${['all', 'A', 'B'].map(k => `<button class="${k === cur ? 'on' : ''}" onclick="event.stopPropagation();window.csbWrapped.open(null,'${k}')">${k === 'all' ? 'Todo el club' : SC_NAME[k]}</button>`).join('')}</div>`;

  function copaSlide(c) {
    const ch = c.torneo === 'Challenger';
    if (!c.ms.length && c.pending) {
      const m = c.pending;
      return S('epic', `
        ${kicker('Pero falta la última página')}
        <div class="wr-title">Y el año<br><span>todavía no terminó</span></div>
        <div class="wr-match epic">
          <div class="wr-team">${shield()}<span>Santa Bárbara</span></div>
          <div class="wr-score sm">VS</div>
          <div class="wr-team">${crestBox(m.rival)}<span>${esc(teamShort(m.rival))}</span></div>
        </div>
        <div class="wr-sub"><b>Final de la ${ch ? 'Copa Challenger' : esc(c.badge)}</b><br>${esc(fechaLarga(m.dia))}${m.hora ? ` · ${esc(m.hora)}` : ''}</div>
        <div class="wr-foot">Campeones del Clausura, a 90 minutos de cerrar el año con otra copa. Se escribe el último capítulo. 💚</div>`, { cls: 'wr-epic' });
    }
    if (!c.ms.length) return null;
    const champ = c.estado && c.estado.champ;
    return S(champ ? 'gold' : ch ? 'orange' : 'pink', `
      ${kicker(`${esc(c.badge)} · Primera ${c.sq}`)}
      ${champ ? '<div class="wr-trophy">🏆</div>' : ''}
      <div class="wr-title sm">${champ ? `Campeones de la ${esc(c.torneo === 'Challenger' ? 'Copa Challenger' : c.torneo)}` : esc(c.estado ? c.estado.t : c.torneo)}</div>
      <div class="wr-path">${c.ms.map(m => `
        <div class="wr-step ${m.res === 'd' ? (m.penWin ? 'w' : 'l') : m.res}">
          <span class="wr-step-r">${esc(m.round || ('Fecha ' + m.fecha))}</span>
          <span class="wr-step-c">${crestBox(m.rival)}</span>
          <span class="wr-step-n">${esc(teamShort(m.rival))}</span>
          <b>${m.csb}-${m.riv}${m.res === 'd' && m.penales ? '<small> pen.</small>' : ''}</b>
        </div>`).join('')}</div>`);
  }

  function clubSlides(sc) {
    sc = sc || 'all';
    const X = scope(sc), D = build();
    const T = X.team(), TL = X.team('liga');
    const tor = k => D.torneos.find(t => t.key === k);
    const posTxt = t => t && t.own ? `${String(t.own.pos).replace(/[°º]/g, '')}°` : '—';
    const copa = t => t && t.own && t.own.copas && t.own.copas !== '-' ? String(t.own.copas) : '';
    const titles = titlesOf(sc);
    const nCopas = X.copas.filter(c => c.ms.length).length;
    const s = [];
    s.push(S('dark', `
      ${shield()}
      <div class="wr-title">${esc(SC_NAME[sc])}<br><span>Wrapped ${YEAR}</span></div>
      <p class="wr-p">${sc === 'all' ? 'El año del club' : `El año de la ${esc(SC_NAME[sc])}`} en la cancha, contado en números.<br>Tocá para avanzar.</p>
      ${scopeTabs(sc)}
      <div class="wr-search mini">
        <input type="search" placeholder="🔎 Buscá tu Wrapped…" oninput="window.csbWrapped._search(this.value)" onclick="event.stopPropagation()" onpointerdown="event.stopPropagation()">
        <div class="wr-results" id="wr-results" data-lazy="1"></div>
      </div>`, { cls: 'wr-intro', noAuto: true }));
    s.push(S('green', `
      ${kicker(`En ${YEAR} ${sc === 'all' ? 'jugamos' : `la ${esc(SC_NAME[sc])} jugó`}`)}
      ${big(T.pj)}
      <div class="wr-sub">partidos oficiales · ${TL.pj} de liga${nCopas ? ` y ${T.pj - TL.pj} de copa` : ''}${sc === 'all' ? ' entre la A y la B' : ''}</div>
      <div class="wr-row3"><span><b class="g">${T.w}</b>ganados</span><span><b class="e">${T.d}</b>empatados</span><span><b class="p">${T.l}</b>perdidos</span></div>
      <div class="wr-foot">${T.gf} goles a favor · ${T.vi} vallas invictas · ${T.ef}% de efectividad</div>`));
    if (sc !== 'B') {
      const apA = tor('apA'), clA = tor('clA'), A = scope('A').team('liga');
      s.push(S('gold', `
        ${kicker('Primera A · Liga')}
        <div class="wr-trophy">🏆</div>
        <div class="wr-title sm">Campeones del<br>${esc(clA ? clA.badge : 'Clausura')}</div>
        <div class="wr-chips">
          <span class="wr-chip"><i>Apertura</i><b>${posTxt(apA)}</b>${apA && apA.own ? `<small>${esc(apA.own.pts)} pts</small>` : ''}</span>
          <span class="wr-chip hl"><i>Clausura</i><b>${posTxt(clA)}</b>${clA && clA.own ? `<small>${esc(clA.own.pts)} pts</small>` : ''}</span>
        </div>
        <div class="wr-foot">${A.w} victorias en ${A.pj} partidos de liga · ${A.ef}% de efectividad</div>`));
    }
    if (sc !== 'A') {
      const apB = tor('apB'), clB = tor('clB'), B = scope('B').team('liga');
      s.push(S('blue', `
        ${kicker('Primera B · Liga')}
        ${big(B.pj)}
        <div class="wr-sub">partidos de liga, ${B.gf} goles y ${B.w} victorias</div>
        <div class="wr-chips">
          <span class="wr-chip"><i>Apertura</i><b>${posTxt(apB)}</b>${copa(apB) ? `<small>${esc(copa(apB))}</small>` : ''}</span>
          <span class="wr-chip"><i>Clausura</i><b>${posTxt(clB)}</b>${copa(clB) ? `<small>${esc(copa(clB))}</small>` : ''}</span>
        </div>
        <div class="wr-foot">Un año duro, pero la B siempre dejó todo. Se vuelve.</div>`));
    }
    // Copas ya jugadas acá; lo que falta jugar (la final de la Challenger) va
    // al final, como cierre del año.
    X.copas.filter(c => c.ms.length).forEach(c => { const x = copaSlide(c); if (x) s.push(x); });
    const pendientes = X.copas.filter(c => !c.ms.length && c.pending);
    // I. El año partido a partido (cuadraditos de resultados)
    {
      const groups = (sc === 'all' ? ['A', 'B'] : [sc]).map(q => ({ q, ms: X.matches.filter(m => m.sq === q).sort((a, b) => a.ord - b.ord) })).filter(g => g.ms.length);
      const lbl = m => m.kind === 'copa' ? 'C' : (m.torneo === 'Apertura' ? 'A' : 'C');
      s.push(S('dark', `
        ${kicker('El año, partido a partido')}
        ${groups.map(g => `<div class="wr-dots-h">Primera ${g.q} · ${g.ms.length} partidos</div>
          <div class="wr-dots">${g.ms.map(m => `<i class="${m.res === 'd' && m.penWin != null ? (m.penWin ? 'w' : 'l') : m.res}${m.kind === 'copa' ? ' cup' : ''}" title="${esc(m.badge)} · ${esc(m.rival)} ${m.csb}-${m.riv}"></i>`).join('')}</div>`).join('')}
        <div class="wr-legend"><span><i class="w"></i>Ganado</span><span><i class="d"></i>Empate</span><span><i class="l"></i>Perdido</span><span><i class="w cup"></i>Copa</span></div>
        <div class="wr-foot">Apertura, copas y Clausura, en orden.</div>`, { cls: 'wr-scroll' }));
    }
    // J. Mejor y peor momento: tramo de 5 fechas de liga con más y menos puntos
    {
      const tramos = [];
      (sc === 'all' ? ['A', 'B'] : [sc]).forEach(q => {
        ['Apertura', 'Clausura'].forEach(t => {
          const ms = X.liga.filter(m => m.sq === q && m.torneo === t).sort((a, b) => (parseInt(a.fecha) || 0) - (parseInt(b.fecha) || 0));
          for (let i = 0; i + 5 <= ms.length; i++) {
            const w = ms.slice(i, i + 5), pts = w.reduce((x, m) => x + (m.res === 'w' ? 3 : m.res === 'd' ? 1 : 0), 0);
            tramos.push({ q, t, pts, from: w[0].fecha, to: w[4].fecha, gf: w.reduce((x, m) => x + m.csb, 0), gc: w.reduce((x, m) => x + m.riv, 0) });
          }
        });
      });
      if (tramos.length) {
        const best = [...tramos].sort((a, b) => b.pts - a.pts || (b.gf - b.gc) - (a.gf - a.gc))[0];
        const worst = [...tramos].sort((a, b) => a.pts - b.pts || (a.gf - a.gc) - (b.gf - b.gc))[0];
        const card = (x, good) => `<div class="wr-rv${good ? '' : ' bad'}"><div><i>${good ? 'El mejor momento' : 'El momento más duro'}${sc === 'all' ? ` · Primera ${x.q}` : ''}</i><b>${x.pts} de 15 puntos</b><small>Fechas ${esc(x.from)} a ${esc(x.to)} del ${esc(x.t)} · ${x.gf}-${x.gc} en goles</small></div></div>`;
        s.push(S('purple', `
          ${kicker('Los momentos del año')}
          ${card(best, true)}
          ${worst.pts < best.pts ? card(worst, false) : ''}
          <div class="wr-foot">${best.pts >= 13 ? 'Una racha de esas que se recuerdan.' : 'De las buenas y de las malas, se aprende.'}</div>`));
      }
    }
    const lb = (title, k, unit, bg, emoji) => {
      const t3 = top(X.players, k, 3);
      if (!t3.length) return null;
      const rk = t3.map(p => t3.findIndex(q => q[k] === p[k]) + 1);
      return S(bg, `
        ${kicker(title)}
        <div class="wr-emoji">${emoji}</div>
        <div class="wr-podium">${t3.map((p, i) => `
          <div class="wr-pod r${rk[i]}" onclick="event.stopPropagation();window.csbWrapped.open('${esc(slug(p.name))}')">
            <span class="wr-pod-n">${rk[i]}</span>
            <span class="wr-pod-name">${esc(p.name)}<small>${k === 'muro' ? p.muroRol + ' · ' : ''}${p.both ? 'Primera A y B' : 'Primera ' + p.mainSq}</small></span>
            <span class="wr-pod-v"><b>${p[k]}</b>${unit}</span>
          </div>`).join('')}</div>
        <div class="wr-foot">${k === 'cap' ? 'Los que pusieron la cara por el equipo partido a partido. ' : k === 'muro' ? 'Atrás no pasaba nada. Gracias a ellos, el arco quedó en cero una y otra vez. ' : 'Liga y copas · '}Tocá un nombre para ver su Wrapped</div>`);
    };
    [lb('Los goleadores del año', 'g', 'goles', 'orange', '⚽'), lb('Los que más asistieron', 'a', 'asist.', 'purple', '🎯'),
     lb('Los que nunca faltaron', 'pj', 'PJ', 'lime', '🏃'), lb('Los muros del año', 'muro', 'vallas', 'blue', '🧱'), lb('Los que llevaron la cinta', 'cap', 'partidos', 'gold', '©️')].forEach(x => x && s.push(x));
    // L. Premios del año
    {
      const tpj = p => X.matches.filter(m => p.torneos[m.src]).length;
      const reg = X.players.filter(p => p.pj >= 10).map(p => ({ p, v: p.pj / tpj(p) })).sort((a, b) => b.v - a.v || b.p.pj - a.p.pj)[0];
      const banco = X.players.map(p => ({ p, v: p.ms.filter(x => !x.tit).reduce((t, x) => t + x.g, 0) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v || a.p.tit - b.p.tit)[0];
      const crec = X.players.map(p => { const h = HIST[p.key]; const prev = h ? h.filter(m => +m.anio === YEAR - 1) : []; if (prev.length < 3) return null; const pga = prev.reduce((t, m) => t + (Number(m.goles) || 0) + (Number(m.asist) || 0), 0); return { p, v: p.ga - pga, prev: pga }; }).filter(x => x && x.v > 0).sort((a, b) => b.v - a.v)[0];
      const rev = X.players.map(p => ({ p, d: debutOf(p) })).filter(x => x.d && x.d.tipo === 'club').map(x => ({ p: x.p, v: x.p.g * 2 + x.p.a + x.p.pj * 0.3 + (x.p.isArq ? x.p.vi : 0) })).sort((a, b) => b.v - a.v)[0];
      const awards = [
        reg && { e: '📅', t: 'El más regular', n: reg.p, d: `Jugó ${reg.p.pj} de ${tpj(reg.p)} partidos posibles (${Math.round(reg.v * 100)}%)` },
        banco && { e: '🔄', t: 'El revulsivo del año', n: banco.p, d: `${banco.v} gol${banco.v === 1 ? '' : 'es'} entrando desde el banco` },
        crec && { e: '📈', t: 'El que más creció', n: crec.p, d: `De ${crec.prev} a ${crec.p.ga} goles + asistencias respecto a ${YEAR - 1}` },
        rev && { e: '🌟', t: 'La revelación', n: rev.p, d: `Debutó este año: ${rev.p.pj} PJ${rev.p.g ? `, ${rev.p.g} gol${rev.p.g === 1 ? '' : 'es'}` : ''}${rev.p.isArq && rev.p.vi ? `, ${rev.p.vi} vallas` : ''}` },
      ].filter(Boolean);
      if (awards.length) s.push(S('gold', `
        ${kicker('Los premios del año')}
        <div class="wr-awards">${awards.map(a => `<button onclick="event.stopPropagation();window.csbWrapped.open('${esc(slug(a.n.name))}')"><span class="e">${a.e}</span><span><i>${esc(a.t)}</i><b>${esc(a.n.name)}</b><small>${esc(a.d)}</small></span></button>`).join('')}</div>`, { cls: 'wr-scroll' }));
    }
    // M. La dupla del club: los dos que más partidos jugaron juntos
    {
      const pairs = {};
      X.matches.forEach(m => {
        const ks = [...new Set((m.jugadores || []).filter(j => j && j.nombre && (j.titular || j.entro)).map(j => norm(cleanName(j.nombre))))].sort();
        for (let i = 0; i < ks.length; i++) for (let j = i + 1; j < ks.length; j++) { const k = ks[i] + '|' + ks[j]; pairs[k] = (pairs[k] || 0) + 1; }
      });
      const bp = Object.entries(pairs).sort((a, b) => b[1] - a[1])[0];
      if (bp) {
        const [k1, k2] = bp[0].split('|'), p1 = X.byKey[k1], p2 = X.byKey[k2];
        if (p1 && p2) s.push(S('lime', `
          ${kicker('La dupla del año')}
          <div class="wr-duo-names"><span>${esc(p1.name.split(' ')[0])}</span><i>+</i><span>${esc(p2.name.split(' ')[0])}</span></div>
          <div class="wr-title sm">${esc(p1.name)}<br>y ${esc(p2.name)}</div>
          <div class="wr-sub">${bp[1]} partidos juntos en cancha</div>
          <div class="wr-foot">Los dos que más veces compartieron cancha en ${sc === 'all' ? 'todo el club' : 'la ' + esc(SC_NAME[sc])}.</div>`));
      }
    }
    {
      const debs = X.players.map(p => ({ p, d: debutOf(p) })).filter(x => x.d && x.d.x && (sc === 'all' || x.d.tipo === 'club' ? (sc === 'all' || x.p.sqs[sc]) : sc === 'A'));
      const club = debs.filter(x => x.d.tipo === 'club'), enA = debs.filter(x => x.d.tipo === 'A');
      const chip = x => `<button onclick="event.stopPropagation();window.csbWrapped.open('${esc(slug(x.p.name))}')">${esc(x.p.name)}<small>${esc(x.d.x.m.torneo)} ${x.d.x.m.sq}</small></button>`;
      if (club.length || enA.length) s.push(S('lime', `
        ${kicker('Bienvenidos a la Primera')}
        <div class="wr-emoji">🌟</div>
        ${club.length ? `<div class="wr-sub"><b>${club.length}</b> debutaron en el club este año</div><div class="wr-chipsl">${club.map(chip).join('')}</div>` : ''}
        ${enA.length ? `<div class="wr-sub"><b>${enA.length}</b> se estrenaron en la Primera A</div><div class="wr-chipsl">${enA.map(chip).join('')}</div>` : ''}
        <div class="wr-foot">El futuro del club ya está en la cancha.</div>`, { cls: 'wr-scroll' }));
    }
    // El 11 del año: los 10 jugadores de campo más destacados + el mejor
    // arquero, sin importar el puesto. Puntaje = PJ + 2×goles + 1,5×asist.
    // (arqueros: PJ + 2×vallas). La formación sale de cuántos quedaron en
    // cada línea; solo se exige un mínimo de 3 defensores para que sea jugable.
    {
      const q = sc;
      const XQ = scope(q);
      const pool = XQ.players.filter(p => p.pj > 0);
      const pts = p => p.isArq ? p.pj + 2 * p.vi : p.pj + 2 * p.g + 1.5 * p.a;
      const ord = (x, y) => pts(y) - pts(x) || y.pj - x.pj;
      const isDef = p => /^(DF|LD|LI|DEF)/.test(p.mainPos);
      const isAtk = p => /^(DC|DEL|ED|EI|ATI|ATD)$/.test(p.mainPos);
      const arq = pool.filter(p => p.isArq).sort(ord).slice(0, 1);
      const campo = pool.filter(p => !p.isArq).sort(ord);
      let top = campo.slice(0, 10);
      const faltan = 3 - top.filter(isDef).length;
      if (faltan > 0) {
        const extra = campo.filter(p => isDef(p) && !top.includes(p)).slice(0, faltan);
        const sacar = top.filter(p => !isDef(p)).slice(-extra.length);
        top = top.filter(p => !sacar.includes(p)).concat(extra);
      }
      // Orden en cada línea, de izquierda a derecha
      const lado = { DFI: 0, LI: 0, DFC: 1, DEF: 1, DFD: 2, LD: 2, MI: 0, MCD: 1, MC: 2, MCO: 3, MD: 4, EI: 0, ATI: 1, DC: 2, DEL: 2, ATD: 3, ED: 4 };
      const lr = l => l.sort((x, y) => (lado[x.mainPos] ?? 2) - (lado[y.mainPos] ?? 2));
      const def = lr(top.filter(isDef)), del = lr(top.filter(isAtk)), med = lr(top.filter(p => !isDef(p) && !isAtk(p)));
      const esquema = [def.length, med.length, del.length].filter(Boolean).join('-');
      const lines = [del, med, def, arq].filter(l => l.length);
      const last = n => esc(n.split(' ').slice(-1)[0]);
      const stat = p => p.isArq ? `${p.pj} PJ · ${p.vi} VI` : `${p.pj} PJ${p.g ? ` · ${p.g} G` : ''}${p.a ? ` · ${p.a} A` : ''}`;
      if (arq.length) s.push(S('green', `
        ${kicker(`El 11 del año · ${q === 'all' ? 'Todo el club' : 'Primera ' + q}`)}
        <div class="wr-sub"><b>${esquema}</b></div>
        <div class="wr-pitch">${lines.map(l => `<div class="wr-line">${l.map(p => `<button onclick="event.stopPropagation();window.csbWrapped.open('${esc(slug(p.name))}')"><i>${esc(p.mainPos)}</i><b>${last(p.name)}</b><small>${stat(p)}</small></button>`).join('')}</div>`).join('')}</div>
        <div class="wr-foot">Los 11 más destacados del año según partidos, goles y asistencias (arquero: partidos y vallas invictas). Tocá uno para ver su Wrapped.</div>`, { cls: 'wr-scroll' }));
    }
    // Partido del año: en la A y en todo el club, el del título (el partido
    // del Clausura A marcado "campeones" en la planilla — 4-0 a GEBA, F14);
    // en la B (y si no se encuentra), la goleada más grande.
    const champMatch = sc !== 'B' ? (D.all.find(m => m.src === 'clA' && /^geba$/i.test(String(m.rival).trim()) && String(m.fecha) === '14')
      || D.all.find(m => m.src === 'clA' && /^\s*campeones/i.test(String(m.obs || '')))) : null;
    const w = champMatch || X.wins[0];
    if (w) s.push(S(champMatch ? 'gold' : 'pink', `
      ${kicker('El partido del año')}
      ${champMatch ? '<div class="wr-trophy sm">🏆</div><div class="wr-title sm">El día que salimos campeones</div>' : ''}
      <div class="wr-match">
        <div class="wr-team">${shield()}<span>Santa Bárbara</span></div>
        <div class="wr-score">${w.csb}-${w.riv}</div>
        <div class="wr-team">${crestBox(w.rival)}<span>${esc(teamShort(w.rival))}</span></div>
      </div>
      <div class="wr-sub">${esc(w.badge)} · ${w.kind === 'copa' ? esc(w.round) : 'Fecha ' + esc(w.fecha)}</div>
      <div class="wr-foot">${champMatch ? 'Goleada y a festejar: campeones del Clausura AIFA A. El partido que nadie se va a olvidar.' : 'La goleada más grande del año. Ese día salió todo.'}</div>`));
    const fav = X.favorito, bes = X.bestia;
    if (fav || bes) s.push(S('dark', `
      ${kicker('Rivales')}
      ${fav ? `<div class="wr-rv">
        ${crestBox(fav.rival)}
        <div><i>Rival favorito</i><b>${esc(teamShort(fav.rival))}</b><small>${fav.w}G ${fav.d}E ${fav.l}P · ${fav.gf}-${fav.gc} en goles</small></div></div>` : ''}
      ${bes ? `<div class="wr-rv bad">
        ${crestBox(bes.rival)}
        <div><i>Bestia negra</i><b>${esc(teamShort(bes.rival))}</b><small>${bes.l} derrota${bes.l === 1 ? '' : 's'} · ${bes.gf}-${bes.gc} en goles</small></div></div>` : ''}`));
    const sqs = sc === 'all' ? ['A', 'B'] : [sc];
    const st = sqs.map(q => ({ ...X.streak(q), sq: q })).sort((a, b) => b.n - a.n)[0];
    if (st && st.n >= 3) s.push(S('lime', `
      ${kicker('La racha del año')}
      ${big(st.n)}
      <div class="wr-sub">partidos de liga seguidos sin perder${sc === 'all' ? ` · Primera ${st.sq}` : ''}</div>
      <div class="wr-foot">De la fecha ${esc(st.from.fecha)} del ${esc(st.from.torneo)} a la fecha ${esc(st.to.fecha)} del ${esc(st.to.torneo)}</div>`));
    const L = X.condStats('L'), V = X.condStats('V');
    if (L.pj && V.pj) s.push(S('purple', `
      ${kicker('¿Local o visitante?')}
      <div class="wr-vs">
        <div><b>${L.ef}%</b><span>de efectividad<br>de local</span><small>${L.w} triunfos en ${L.pj}</small></div>
        <div><b>${V.ef}%</b><span>de efectividad<br>de visitante</span><small>${V.w} triunfos en ${V.pj}</small></div>
      </div>
      <div class="wr-foot">${L.ef >= V.ef ? 'En casa somos otra cosa.' : 'Afuera nos hacemos fuertes.'}</div>`));
    // ── Análisis ──
    const AN = analytics(X.matches);
    if (AN.w) {
      const mx = Math.max(AN.w1, AN.w2, AN.w3, 1);
      const bar = (lbl, v, cls) => `<div class="wr-hbar ${cls || ''}"><span>${lbl}</span><i style="--p:${(v / mx * 100).toFixed(0)}%"><u></u></i><b>${v}</b></div>`;
      s.push(S('orange', `
        ${kicker('¿Por cuánto ganamos?')}
        ${big(AN.w)}
        <div class="wr-sub">victorias en el año</div>
        <div class="wr-hbars">${bar('Por 1 gol', AN.w1)}${bar('Por 2 goles', AN.w2)}${bar('Por 3 o más', AN.w3, 'hot')}</div>
        <div class="wr-foot">${AN.w1 / AN.w >= 0.5 ? `${AN.w1} de ${AN.w} fueron por la mínima: partidos peleados hasta el final.` : AN.w3 / AN.w >= 0.35 ? `${AN.w3} goleadas de 3 o más: cuando se abría el partido, no había freno.` : 'Un poco de todo: triunfos ajustados y tardes de goleada.'}${AN.l ? ` Y de ${AN.l === 1 ? 'la única derrota' : `las ${AN.l} derrotas`}, ${AN.l === 1 ? (AN.l1 ? 'fue por un solo gol' : 'fue por más de un gol') : `${AN.l1} ${AN.l1 === 1 ? 'fue' : 'fueron'} por un solo gol`}.` : ''}</div>`));
    }
    if (AN.first.csb.n + AN.first.riv.n >= 4) {
      const fc = AN.first.csb, fr = AN.first.riv;
      const rr = r => `<span class="g">${r.w}G</span> <span class="e">${r.d}E</span> <span class="p">${r.l}P</span>`;
      s.push(S('purple', `
        ${kicker('El primer golpe')}
        <div class="wr-vs">
          <div><b>${fc.n ? pct(fc.w * 3 + fc.d, fc.n * 3) : 0}%</b><span>de efectividad cuando<br>hicimos el primer gol</span><small>${fc.n} partidos · ${rr(fc)}</small></div>
          <div><b>${fr.n ? pct(fr.w * 3 + fr.d, fr.n * 3) : 0}%</b><span>cuando lo hizo<br>el rival</span><small>${fr.n} partidos · ${rr(fr)}</small></div>
        </div>
        <div class="wr-foot">${AN.remontadas ? `<b>${AN.remontadas} remontada${AN.remontadas === 1 ? '' : 's'}</b>: estuvimos abajo y lo ganamos igual${AN.rescatados ? `. Y otros ${AN.rescatados} empates rescatados de atrás` : ''}.` : AN.rescatados ? `${AN.rescatados} empates rescatados después de ir perdiendo.` : 'Cuando nos ganaban, costó darlo vuelta.'}</div>`));
    }
    {
      const scorers = X.players.filter(p => p.g > 0).length;
      const evo = (sc === 'all' ? ['A', 'B'] : [sc]).map(q => {
        const ap = X.liga.filter(m => m.sq === q && m.torneo === 'Apertura'), cl = X.liga.filter(m => m.sq === q && m.torneo === 'Clausura');
        const ef = ms => pct(ms.reduce((t, m) => t + (m.res === 'w' ? 3 : m.res === 'd' ? 1 : 0), 0), ms.length * 3);
        return { q, ap: ef(ap), cl: ef(cl) };
      }).filter(e => e.ap || e.cl);
      s.push(S('blue', `
        ${kicker('Datos de color')}
        <div class="wr-facts">
          ${AN.topScore ? `<div><b>${esc(AN.topScore[0])}</b><span>el resultado que más se repitió (${AN.topScore[1]} veces)</span></div>` : ''}
          <div><b>${scorers}</b><span>jugadores distintos hicieron al menos un gol</span></div>
          ${(() => { const mm = X.matches.map(m => ({ m, n: (m.jugadores || []).filter(j => j && (Number(j.goles) || 0) > 0 && (j.titular || j.entro)).length })).sort((a, b) => b.n - a.n || b.m.csb - a.m.csb)[0]; return mm && mm.n >= 3 ? `<div><b>${mm.n}</b><span>goleadores distintos en un mismo partido: ${mm.m.csb}-${mm.m.riv} a ${esc(teamShort(mm.m.rival))} (${esc(mm.m.badge)}${mm.m.kind === 'copa' ? '' : ', F' + esc(mm.m.fecha)})</span></div>` : ''; })()}
          ${evo.map(e => `<div><b>${e.ap}% → ${e.cl}%</b><span>efectividad Apertura → Clausura${sc === 'all' ? ` · Primera ${e.q}` : ''}${e.cl > e.ap + 5 ? ' 📈' : e.cl < e.ap - 5 ? ' 📉' : ''}</span></div>`).join('')}
        </div>`));
    }
    // Estilo del equipo (A y B por separado)
    const styleCard = q => {
      const XQ = scope(q), an = analytics(XQ.matches), st = styleOf(an, XQ.condStats('L'), XQ.condStats('V'));
      return `<div class="wr-style">
        <div class="wr-style-h"><span class="wr-style-e">${st.e}</span><div><i>Primera ${q}</i><b>${esc(st.t)}</b></div></div>
        <p>${esc(st.d)}</p>
        ${sc !== 'all' ? `<div class="wr-mbars">${st.bars.map(b => `<div class="${b.bad ? 'bad' : ''}"><span>${b.l}</span><i style="--p:${(b.p * 100).toFixed(0)}%"><u></u></i><b>${b.v}</b></div>`).join('')}</div>` : ''}
        ${st.traits.length ? `<div class="wr-traits">${st.traits.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
      </div>`;
    };
    s.push(S('dark', `
      ${kicker(sc === 'all' ? 'El estilo de cada equipo' : 'El estilo del equipo')}
      ${(sc === 'all' ? ['A', 'B'] : [sc]).map(styleCard).join('')}`, { cls: 'wr-scroll' }));
    pendientes.forEach(c => s.push(copaSlide(c)));
    const g1 = top(X.players, 'g', 1)[0];
    s.push(S('dark', `
      ${shield()}
      <div class="wr-k">${esc(SC_NAME[sc])} · ${YEAR}</div>
      <div class="wr-card">
        <div><b>${T.pj}</b><span>partidos</span></div>
        <div><b>${T.gf}</b><span>goles</span></div>
        <div><b>${T.w}</b><span>victorias</span></div>
        ${titles.length ? `<div><b>🏆 ${titles.length}</b><span>título${titles.length === 1 ? '' : 's'}</span></div>` : `<div><b>${T.vi}</b><span>vallas invictas</span></div>`}
      </div>
      ${g1 ? `<div class="wr-sub">Goleador: <b>${esc(g1.name)}</b> (${g1.g})</div>` : ''}
      ${scopeTabs(sc)}
      <div class="wr-search">
        <div class="wr-k">Ahora, tu Wrapped</div>
        <input type="search" placeholder="Buscá tu nombre…" oninput="window.csbWrapped._search(this.value)" onclick="event.stopPropagation()">
        <div class="wr-results" id="wr-results"></div>
      </div>`, { cls: 'wr-final', noAuto: true }));
    return s;
  }

  function playerSlides(p) {
    const X = scope('all'), D = build();
    const first = p.name.split(' ')[0];
    const torneosJugados = Object.keys(p.torneos);
    const teamPj = X.matches.filter(m => torneosJugados.includes(m.src)).length;
    const pers = personality(p, teamPj);
    const copasPj = p.ms.filter(x => x.m.kind === 'copa').length;
    const s = [];
    s.push(S('dark', `
      ${shield()}
      <div class="wr-k">Wrapped ${YEAR}</div>
      <div class="wr-title">${esc(p.name)}</div>
      <p class="wr-p">Tu año en Santa Bárbara.<br>Tocá para avanzar.</p>`, { cls: 'wr-intro' }));
    const deb = debutOf(p);
    if (deb && deb.x) {
      const m = deb.x.m;
      s.push(S('epic', `
        ${kicker('Un año para no olvidar')}
        <div class="wr-emoji xl">🌟</div>
        <div class="wr-title">${deb.tipo === 'club' ? 'Debutaste en<br><span>Santa Bárbara</span>' : 'Debutaste en<br><span>la Primera A</span>'}</div>
        <div class="wr-match epic">
          <div class="wr-team">${shield()}<span>Santa Bárbara</span></div>
          <div class="wr-score">${m.csb}-${m.riv}</div>
          <div class="wr-team">${crestBox(m.rival)}<span>${esc(teamShort(m.rival))}</span></div>
        </div>
        <div class="wr-sub"><b>${esc(m.badge)} · ${m.kind === 'copa' ? esc(m.round) : 'Fecha ' + esc(m.fecha)}</b>${deb.x.g ? ` · ¡y con gol!` : ''}</div>
        <div class="wr-foot">${deb.tipo === 'club' ? 'El primero de muchos. Bienvenido a la familia. 💚' : 'Llegaste a la Primera A y ya sos parte de la historia del equipo.'}${deb.tipo === 'A' && p.torneos.clA ? ' Y encima, el año del título.' : ''}</div>`, { cls: 'wr-epic' }));
    }
    s.push(S('green', `
      ${kicker(`${esc(first)}, este año jugaste`)}
      ${big(p.pj)}
      <div class="wr-sub">partidos${copasPj ? ` (${copasPj} de copa)` : ''} · ${pct(p.pj, teamPj)}% de los partidos del equipo</div>
      <div class="wr-row3"><span><b>${p.tit}</b>de titular</span><span><b>${p.sup}</b>desde el banco</span><span><b>${torneosJugados.length}</b>torneo${torneosJugados.length === 1 ? '' : 's'}</span></div>
      <div class="wr-foot">${esc(frasePJ(p, teamPj ? p.pj / teamPj : 0))}${p.both ? ' Y encima jugaste en la A y en la B.' : ''}</div>`));
    // Cómo le fue al equipo con él en cancha (y sin él, en los mismos torneos)
    {
      const con = { w: 0, d: 0, l: 0 }, sin = { w: 0, d: 0, l: 0, n: 0 };
      const jugados = new Set(p.ms.map(x => x.m));
      p.ms.forEach(x => con[x.m.res]++);
      X.matches.filter(m => torneosJugados.includes(m.src) && !jugados.has(m)).forEach(m => { sin[m.res]++; sin.n++; });
      const efCon = pct(con.w * 3 + con.d, p.pj * 3), efSin = sin.n ? pct(sin.w * 3 + sin.d, sin.n * 3) : null;
      let racha = 0, cur = 0;
      [...p.ms].sort((a, b) => a.m.ord - b.m.ord).forEach(x => { if (x.m.res !== 'l') { cur++; racha = Math.max(racha, cur); } else cur = 0; });
      const diff = efSin == null ? null : efCon - efSin;
      s.push(S('lime', `
        ${kicker('Con vos en cancha')}
        ${big(efCon + '%')}
        <div class="wr-sub">de efectividad del equipo en los partidos que jugaste</div>
        <div class="wr-row3"><span><b class="g">${con.w}</b>ganados</span><span><b class="e">${con.d}</b>empatados</span><span><b class="p">${con.l}</b>perdidos</span></div>
        <div class="wr-foot">${efSin == null ? 'Jugaste todos los partidos: el equipo fue con vos de principio a fin.'
          : sin.n < 3 ? `Te perdiste solo ${sin.n} partido${sin.n === 1 ? '' : 's'} en todo el año.`
          : diff >= 10 ? `Sin vos, el equipo sacó el ${efSin}%. Con vos, ${diff} puntos más de efectividad: se nota cuando estás.`
          : diff <= -10 ? `Sin vos el equipo sacó el ${efSin}%. El año que viene, a darlo vuelta.`
          : `Sin vos, el ${efSin}%: el equipo mantuvo el nivel en todo momento.`}${racha >= 4 ? `<br>Tu racha: <b>${racha} partidos seguidos sin perder</b> con vos en cancha.` : ''}</div>`));
    }
    if (p.cap > 0) {
      const cr = p.capRec || { w: 0, d: 0, l: 0 };
      const capRank = rankIn(X.players, p, 'cap');
      s.push(S('gold', `
        ${kicker('¿Qué tan capitán fuiste?')}
        <div class="wr-emoji">©️</div>
        ${big(p.cap)}
        <div class="wr-sub">partido${p.cap === 1 ? '' : 's'} con la cinta · ${pct(p.cap, p.pj)}% de los que jugaste</div>
        <div class="wr-row3"><span><b class="g">${cr.w}</b>ganados</span><span><b class="e">${cr.d}</b>empatados</span><span><b class="p">${cr.l}</b>perdidos</span></div>
        <div class="wr-foot">${p.capitanDe ? `El que más veces llevó la cinta en la Primera ${p.capitanDe}. La voz del equipo dentro de la cancha.` : capRank <= 3 ? `${capRank}° en partidos como capitán del club este año.` : p.cap === 1 ? 'Una vez con la cinta ya es para siempre.' : 'Cuando faltó el capitán, el equipo te eligió a vos.'}${cr.w ? ` Con vos de capitán: ${pct(cr.w * 3 + cr.d, p.cap * 3)}% de efectividad.` : ''}</div>`));
    }
    if (p.isArq) {
      const r = rankTxt(X.players, p, 'vi', 'en vallas invictas');
      s.push(S('blue', `
        ${kicker('Con los guantes puestos')}
        ${big(p.vi)}
        <div class="wr-sub">vallas invictas en ${p.arq} partidos al arco</div>
        ${r ? `<div class="wr-foot">${r}</div>` : ''}`));
    }
    const isDef = /^(DF|LD|LI|DEF)/.test(p.mainPos);
    if (!p.isArq && isDef && p.ga === 0 && p.cs > 0) {
      s.push(S('blue', `
        ${kicker('Tu aporte no se mide en goles')}
        ${big(p.cs)}
        <div class="wr-sub">partidos con vos en cancha y el arco en cero</div>
        <div class="wr-foot">${p.cs >= 6 ? 'Atrás eras una garantía.' : 'Cada valla invicta también es tuya.'}</div>`));
    } else if (!p.isArq || p.ga > 0) {
      const t = [p.g > 0 ? rankTxt(X.players, p, 'g', 'goleador') : '', p.a > 0 ? rankTxt(X.players, p, 'a', 'en asistencias') : ''].filter(Boolean);
      s.push(S('orange', `
        ${kicker('Tu aporte en ataque')}
        <div class="wr-duo"><div><b data-count="${p.g}">${p.g}</b><span>gol${p.g === 1 ? '' : 'es'}</span></div><div><b data-count="${p.a}">${p.a}</b><span>asistencia${p.a === 1 ? '' : 's'}</span></div></div>
        <div class="wr-sub">${p.ga} participaciones de gol${p.pj ? ` · ${(p.ga / p.pj).toFixed(2).replace('.', ',')} por partido` : ''}</div>
        ${t.length || fraseGol(p) ? `<div class="wr-foot">${[...t, esc(fraseGol(p))].filter(Boolean).join('<br>')}</div>` : ''}`));
    }
    // C. Goles que valieron puntos (sin tu gol, el resultado era otro)
    if (p.g > 0) {
      let pts = 0, dec = 0;
      p.ms.forEach(x => {
        if (!x.g) return;
        const sin = x.m.csb - x.g, r = x.m.riv;
        if (x.m.res === 'w' && sin <= r) { dec++; pts += sin === r ? 2 : 3; }
        else if (x.m.res === 'd') { dec++; pts += 1; }
      });
      if (dec) s.push(S('red', `
        ${kicker('Goles que valieron puntos')}
        ${big(pts)}
        <div class="wr-sub">puntos que sumó el equipo gracias a tus goles</div>
        <div class="wr-foot">En ${dec} partido${dec === 1 ? '' : 's'}, sin tu gol el resultado hubiera sido otro. ${pts >= 8 ? 'Goles que valen campeonatos.' : pts >= 4 ? 'De esos goles que cambian una tabla.' : 'Cada punto cuenta, y ese lo pusiste vos.'}</div>`));
    }
    // B. Tu primer gol del año
    {
      const fg = [...p.ms].sort((a, b) => a.m.ord - b.m.ord).find(x => x.g > 0);
      if (fg) s.push(S('pink', `
        ${kicker('Tu primer gol del año')}
        <div class="wr-emoji xl">⚽</div>
        <div class="wr-match">
          <div class="wr-team">${shield()}<span>Santa Bárbara</span></div>
          <div class="wr-score">${fg.m.csb}-${fg.m.riv}</div>
          <div class="wr-team">${crestBox(fg.m.rival)}<span>${esc(teamShort(fg.m.rival))}</span></div>
        </div>
        <div class="wr-sub">${esc(fg.m.badge)} · ${fg.m.kind === 'copa' ? esc(fg.m.round) : 'Fecha ' + esc(fg.m.fecha)}${fg.g > 1 ? ` · ¡y fueron ${fg.g}!` : ''}</div>
        <div class="wr-foot">${fg.m.res === 'w' ? 'Y encima se ganó. Arranque soñado.' : fg.m.res === 'd' ? 'Valió un punto.' : 'No alcanzó ese día, pero el grito quedó.'}</div>`));
    }
    // A. ¿Local o visitante?
    {
      const cs = c => { const xs = p.ms.filter(x => x.m.cond === c); const pt = xs.reduce((t, x) => t + (x.m.res === 'w' ? 3 : x.m.res === 'd' ? 1 : 0), 0); return { n: xs.length, g: xs.reduce((t, x) => t + x.g, 0), a: xs.reduce((t, x) => t + x.a, 0), ef: pct(pt, xs.length * 3) }; };
      const L = cs('L'), V = cs('V');
      if (L.n >= 2 && V.n >= 2) s.push(S('purple', `
        ${kicker('¿Local o visitante?')}
        <div class="wr-vs">
          <div><b>${L.ef}%</b><span>efectividad del equipo<br>con vos de local</span><small>${L.n} PJ${p.isArq ? '' : ` · ${L.g} gol${L.g === 1 ? '' : 'es'} · ${L.a} asist.`}</small></div>
          <div><b>${V.ef}%</b><span>efectividad del equipo<br>con vos de visitante</span><small>${V.n} PJ${p.isArq ? '' : ` · ${V.g} gol${V.g === 1 ? '' : 'es'} · ${V.a} asist.`}</small></div>
        </div>
        <div class="wr-foot">${!p.isArq && L.g + L.a !== V.g + V.a ? (L.g + L.a > V.g + V.a ? 'En casa te agrandás.' : 'Afuera te sentís como en casa.') : L.ef >= V.ef + 10 ? 'En casa el equipo con vos es otra cosa.' : V.ef >= L.ef + 10 ? 'De visitante, el equipo con vos se hace fuerte.' : 'Local o visitante, siempre el mismo.'}</div>`));
    }
    if (p.mainPos) {
      let pc = '#34d17b'; try { pc = _plantelPosColor(p.mainPos) || pc; } catch (e) {}
      s.push(S('purple', `
        ${kicker('Tu lugar en la cancha')}
        <div class="wr-pos" style="--pc:${pc}">${esc(p.mainPos)}</div>
        <div class="wr-title sm">${esc(POS_NAME[p.mainPos] || p.mainPos)}</div>
        <div class="wr-sub">${p.pos[p.mainPos]} partido${p.pos[p.mainPos] === 1 ? '' : 's'} en esa posición</div>
        ${p.otherPos.length ? `<div class="wr-foot">También jugaste de ${p.otherPos.slice(0, 4).map(x => `<b>${esc(x)}</b>`).join(', ')}.${p.otherPos.length >= 3 ? ` ${1 + p.otherPos.length} posiciones en un año: versatilidad pura.` : ''}</div>` : `<div class="wr-foot">Un especialista: ${p.pj} partidos y siempre en el mismo puesto.</div>`}`));
    }
    const vsR = {};
    p.ms.forEach(x => { const r = vsR[x.m.rival] || (vsR[x.m.rival] = { rival: x.m.rival, ga: 0, g: 0, a: 0, w: 0, pj: 0 }); r.ga += x.g + x.a; r.g += x.g; r.a += x.a; r.pj++; if (x.m.res === 'w') r.w++; });
    const rvs = Object.values(vsR);
    const rf = rvs.filter(r => r.ga > 0).sort((a, b) => b.ga - a.ga || b.g - a.g)[0] || rvs.sort((a, b) => b.w - a.w || b.pj - a.pj)[0];
    if (rf) s.push(S('pink', `
      ${kicker('Tu rival favorito')}
      ${crestBox(rf.rival).replace('wr-crest', 'wr-crest xl')}
      <div class="wr-title sm">${esc(teamShort(rf.rival))}</div>
      <div class="wr-sub">${rf.ga > 0 ? `${rf.g ? `${rf.g} gol${rf.g === 1 ? '' : 'es'}` : ''}${rf.g && rf.a ? ' y ' : ''}${rf.a ? `${rf.a} asistencia${rf.a === 1 ? '' : 's'}` : ''} contra ellos` : `${rf.w} victoria${rf.w === 1 ? '' : 's'} en ${rf.pj} partido${rf.pj === 1 ? '' : 's'}`}</div>
      <div class="wr-foot">${rf.ga >= 3 ? 'Ver esa camiseta enfrente te ponía en modo bestia.' : rf.ga > 0 ? 'Contra ellos siempre aparecías.' : 'Cada vez que los enfrentaste, se fueron con las manos vacías.'}</div>`));
    {
      const rd = Object.values(p.ms.reduce((o, x) => { const r = o[x.m.rival] || (o[x.m.rival] = { rival: x.m.rival, pj: 0, w: 0, d: 0, l: 0, gf: 0, gc: 0 }); r.pj++; r[x.m.res]++; r.gf += x.m.csb; r.gc += x.m.riv; return o; }, {}))
        .filter(r => r.l > 0 && (!rf || r.rival !== rf.rival)).sort((a, b) => (a.w * 3 + a.d) / a.pj - (b.w * 3 + b.d) / b.pj || b.l - a.l || (b.gc - b.gf) - (a.gc - a.gf))[0];
      if (rd) s.push(S('red', `
        ${kicker('Tu rival más difícil')}
        ${crestBox(rd.rival).replace('wr-crest', 'wr-crest xl')}
        <div class="wr-title sm">${esc(teamShort(rd.rival))}</div>
        <div class="wr-sub">Con vos en cancha: ${rd.w}G ${rd.d}E ${rd.l}P · ${rd.gf}-${rd.gc} en goles</div>
        <div class="wr-foot">${rd.l >= 2 ? 'Una cuenta pendiente para el año que viene.' : 'El partido que más te costó. Revancha pendiente.'}</div>`));
    }
    const best = [...p.ms].sort((a, b) => {
      const sc = x => (p.isArq ? (x.m.riv === 0 ? 3 : 0) : 0) + x.g * 2 + x.a + (x.m.res === 'w' ? 0.5 : 0) + (x.m.csb - x.m.riv) * 0.05;
      return sc(b) - sc(a);
    })[0];
    if (best) {
      const why = [best.g ? `${best.g} gol${best.g === 1 ? '' : 'es'}` : '', best.a ? `${best.a} asistencia${best.a === 1 ? '' : 's'}` : '', p.isArq && best.m.riv === 0 ? 'valla invicta' : ''].filter(Boolean).join(' + ');
      s.push(S('gold', `
        ${kicker('Tu partido del año')}
        <div class="wr-match">
          <div class="wr-team">${shield()}<span>Santa Bárbara</span></div>
          <div class="wr-score">${best.m.csb}-${best.m.riv}</div>
          <div class="wr-team">${crestBox(best.m.rival)}<span>${esc(teamShort(best.m.rival))}</span></div>
        </div>
        <div class="wr-sub">${esc(best.m.badge)} · ${best.m.kind === 'copa' ? esc(best.m.round) : 'Fecha ' + esc(best.m.fecha)}</div>
        <div class="wr-foot">${why ? `Ese día: <b>${esc(why)}</b>. ` : ''}${best.g >= 3 ? '¡Hat-trick! Te llevaste la pelota a casa.' : best.g === 2 ? 'Doblete: tarde perfecta.' : best.m.kind === 'copa' ? 'En copa, donde se juegan las finales.' : best.m.csb - best.m.riv >= 3 ? 'Una de esas tardes en las que sale todo.' : 'De esos partidos que se recuerdan.'}</div>`));
    }
    const together = {};
    p.ms.forEach(x => x.played.forEach(k => { if (k !== p.key) together[k] = (together[k] || 0) + 1; }));
    const duoK = Object.entries(together).sort((a, b) => b[1] - a[1])[0];
    const duo = duoK && X.byKey[duoK[0]];
    if (duo) s.push(S('lime', `
      ${kicker('Tu dupla del año')}
      <div class="wr-duo-names"><span>${esc(first)}</span><i>+</i><span>${esc(duo.name.split(' ')[0])}</span></div>
      <div class="wr-title sm">${esc(duo.name)}</div>
      <div class="wr-sub">Compartieron cancha en ${duoK[1]} partidos</div>
      <div class="wr-foot">${duoK[1] >= p.pj * 0.9 ? 'Prácticamente inseparables: donde jugaba uno, jugaba el otro.' : 'Se entendían de memoria.'}</div>`));
    // D. Socio de gol: el compañero que más veces dio una asistencia en un
    // partido en el que vos hiciste gol (o al revés). La planilla no dice
    // quién asistió a quién, así que es "en el mismo partido".
    if (p.ga > 0) {
      const soc = {};
      p.ms.forEach(x => {
        (x.m.jugadores || []).forEach(j => {
          if (!j || !j.nombre || !(j.titular || j.entro)) return;
          const k = norm(cleanName(j.nombre)); if (k === p.key) return;
          const jg = Number(j.goles) || 0, ja = Number(j.asist) || 0;
          const v = Math.min(x.g, ja) + Math.min(x.a, jg);
          if (v > 0) { const o = soc[k] || (soc[k] = { name: cleanName(j.nombre), n: 0, yoG: 0, yoA: 0 }); o.n += v; o.yoG += Math.min(x.g, ja); o.yoA += Math.min(x.a, jg); }
        });
      });
      const sc1 = Object.values(soc).sort((a, b) => b.n - a.n)[0];
      if (sc1 && sc1.n >= 2) s.push(S('orange', `
        ${kicker('Tu socio de gol')}
        <div class="wr-duo-names"><span>${esc(first)}</span><i>⚽</i><span>${esc(sc1.name.split(' ')[0])}</span></div>
        <div class="wr-title sm">${esc(sc1.name)}</div>
        <div class="wr-sub">${sc1.yoG ? `${sc1.yoG} ${sc1.yoG === 1 ? 'vez' : 'veces'} vos hiciste el gol y él dio la asistencia` : ''}${sc1.yoG && sc1.yoA ? ', y ' : ''}${sc1.yoA ? `${sc1.yoA} ${sc1.yoA === 1 ? 'vez' : 'veces'} al revés` : ''}</div>
        <div class="wr-foot">Contando goles y asistencias de los dos en el mismo partido. Se buscaban solos.</div>`));
    }
    // Copas que jugó
    const misCopas = D.copas.filter(c => p.torneos[c.key]);
    if (misCopas.length) s.push(S('orange', `
      ${kicker('Tus copas')}
      <div class="wr-emoji">🏟️</div>
      <div class="wr-cups">${misCopas.map(c => `
        <div class="wr-cup${c.estado && c.estado.champ ? ' champ' : ''}">
          <b>${esc(c.badge)}</b>
          <span>${p.torneos[c.key].pj} partido${p.torneos[c.key].pj === 1 ? '' : 's'}${p.torneos[c.key].g ? ` · ${p.torneos[c.key].g} gol${p.torneos[c.key].g === 1 ? '' : 'es'}` : ''}${p.torneos[c.key].a ? ` · ${p.torneos[c.key].a} asist.` : ''}</span>
          <small>${c.estado && c.estado.champ ? '🏆 Campeones' : esc(c.estado ? c.estado.t : '')}</small>
        </div>`).join('')}</div>`));
    // Títulos
    const misTitulos = [];
    if (p.torneos.clA) misTitulos.push({ badge: `Clausura AIFA A ${YEAR}`, t: p.torneos.clA });
    D.copas.forEach(c => { if (c.estado && c.estado.champ && p.torneos[c.key]) misTitulos.push({ badge: c.badge, t: p.torneos[c.key] }); });
    if (misTitulos.length) s.push(S('gold', `
      ${kicker('Y lo más importante')}
      <div class="wr-trophy">🏆${misTitulos.length > 1 ? '🏆' : ''}</div>
      <div class="wr-title sm">Campeón${misTitulos.length > 1 ? ` x${misTitulos.length}` : ''}</div>
      <div class="wr-sub">${misTitulos.map(x => `${esc(x.badge)} (${x.t.pj} PJ${x.t.g ? `, ${x.t.g} gol${x.t.g === 1 ? '' : 'es'}` : ''})`).join('<br>')}</div>`));
    // Torneo por torneo
    {
      const NOMBRE = { apA: 'Apertura A', clA: 'Clausura A', apB: 'Apertura B', clB: 'Clausura B', rcA: 'Recopa A', rcB: 'Recopa B', chA: 'Challenger' };
      const ts = Object.entries(p.torneos).sort((a, b) => (ORD[a[0]] - ORD[b[0]]));
      if (ts.length >= 2) {
        const score = t => t.g * 2 + t.a + t.vi * 1.5 + t.pj * 0.2;
        const best = [...ts].sort((a, b) => score(b[1]) - score(a[1]))[0][0];
        s.push(S('blue', `
          ${kicker('Tu año, torneo por torneo')}
          <div class="wr-tt">${ts.map(([k, t]) => `
            <div class="${k === best ? 'best' : ''}"><b>${esc(NOMBRE[k] || k)}</b>
              <span><i>${t.pj}</i>PJ</span>${p.isArq ? `<span><i>${t.vi}</i>vallas</span>` : `<span><i>${t.g}</i>goles</span><span><i>${t.a}</i>asist.</span>`}
              ${k === best ? '<em>Tu mejor torneo</em>' : ''}</div>`).join('')}</div>`));
      }
    }
    // Tu 2026 vs tu 2025
    {
      const h = HIST[p.key];
      const prev = h ? h.filter(m => +m.anio === YEAR - 1) : [];
      if (prev.length >= 3) {
        const pg = prev.reduce((t, m) => t + (Number(m.goles) || 0), 0), pa = prev.reduce((t, m) => t + (Number(m.asist) || 0), 0);
        const pvi = p.isArq ? prev.filter(m => m.gf != null && m.gc != null && _csbGoles(m).riv === 0).length : null;
        const row = (lbl, a, b) => { const d = b - a; return `<div><span>${lbl}</span><b>${a}</b><i class="${d > 0 ? 'up' : d < 0 ? 'down' : ''}">${d > 0 ? '▲' : d < 0 ? '▼' : '='}</i><b>${b}</b></div>`; };
        const mejoras = [p.pj > prev.length, p.g > pg, p.a > pa].filter(Boolean).length;
        s.push(S('purple', `
          ${kicker(`Tu ${YEAR} vs tu ${YEAR - 1}`)}
          <div class="wr-cmp"><div class="h"><span></span><b>${YEAR - 1}</b><i></i><b>${YEAR}</b></div>
            ${row('Partidos', prev.length, p.pj)}
            ${p.isArq ? row('Vallas invictas', pvi, p.vi) : row('Goles', pg, p.g)}
            ${row('Asistencias', pa, p.a)}
          </div>
          <div class="wr-foot">${mejoras >= 2 ? 'Un año de crecimiento: superaste a tu versión del año pasado.' : mejoras === 1 ? 'En algo mejoraste: el año que viene, a ir por más.' : 'El año pasado pusiste la vara alta. A recuperarla en ' + (YEAR + 1) + '.'}</div>`));
      }
    }
    // F. Tu lugar en la historia del club (El Nido) y a cuánto estás del próximo
    {
      let list = []; try { list = (typeof window._nidoGetMerged === 'function' ? window._nidoGetMerged() : []) || []; } catch (e) {}
      const me = list.find(x => norm(cleanName(x.nombre)) === p.key);
      if (me && list.length > 10) {
        const rk = (k) => { const v = Number(me[k]) || 0; const better = list.filter(x => (Number(x[k]) || 0) > v); const next = better.sort((a, b) => (Number(a[k]) || 0) - (Number(b[k]) || 0))[0]; return { pos: better.length + 1, v, next, falta: next ? (Number(next[k]) || 0) - v : 0 }; };
        const cats = [['pj', 'en partidos', 'partidos'], p.isArq ? ['vallas', 'en vallas invictas', 'vallas'] : ['goles', 'en goles', 'goles'], ['asist', 'en asistencias', 'asist.']]
          .map(([k, lbl, u]) => ({ k, lbl, u, ...rk(k) })).filter(c => c.v > 0);
        const mejor = [...cats].sort((a, b) => a.pos - b.pos)[0];
        if (mejor) s.push(S('dark', `
          ${kicker('Tu lugar en la historia del club')}
          <div class="wr-emoji">🏛️</div>
          <div class="wr-facts">${cats.map(c => `<div><b>${c.pos}°</b><span>${esc(c.lbl)} en la historia (${c.v} ${esc(c.u)})${c.next && c.falta <= 15 ? ` · a ${c.falta} de ${esc(cleanName(c.next.nombre).split(' ').slice(-1)[0])}` : ''}</span></div>`).join('')}</div>
          <div class="wr-foot">${mejor.pos <= 10 ? `Top 10 histórico ${esc(mejor.lbl)}. Ya sos parte de El Nido.` : mejor.next && mejor.falta <= 5 ? `Estás a ${mejor.falta} de subir un puesto ${esc(mejor.lbl)}. ${YEAR + 1} te espera.` : 'Cada partido suma a la historia del club.'}</div>`));
      }
    }
    // G. Hitos: cifras redondas alcanzadas este año en el club. Los totales
    // salen de El Nido (incluye copas de todos los años); lo de antes de este
    // año = total − lo de este año. Si no está en El Nido, se usa el historial.
    {
      let me = null; try { me = ((typeof window._nidoGetMerged === 'function' ? window._nidoGetMerged() : []) || []).find(x => norm(cleanName(x.nombre)) === p.key); } catch (e) {}
      const h = HIST[p.key] || [];
      const sum = (arr, k) => arr.reduce((t, m) => t + (Number(m[k]) || 0), 0);
      const vis = arr => arr.filter(m => m.gf != null && m.gc != null && _csbGoles(m).riv === 0).length;
      let tot = null;
      if (me) tot = { pj: Number(me.pj) || 0, g: Number(me.goles) || 0, a: Number(me.asist) || 0, vi: Number(me.vallas) || 0 };
      else if (h.length) { const now = h.filter(m => +m.anio <= YEAR); tot = { pj: now.length, g: sum(now, 'goles'), a: sum(now, 'asist'), vi: vis(now) }; }
      if (tot) {
        const H = [];
        const cruz = (ahora, delAnio, marcas, txt, unidad) => {
          const antes = ahora - delAnio; const m = marcas.filter(x => antes < x && ahora >= x).pop();
          if (m) H.push({ m, txt, extra: ahora > m ? `ya vas ${ahora} ${unidad}` : '' });
        };
        cruz(tot.pj, p.pj, [25, 50, 75, 100, 125, 150, 175, 200, 250, 300], 'partidos en el club', 'partidos');
        cruz(tot.g, p.g, [1, 5, 10, 15, 20, 25, 30, 40, 50, 60, 75, 100], 'goles en el club', 'goles');
        cruz(tot.a, p.a, [5, 10, 15, 20, 25, 30, 40, 50, 75, 100], 'asistencias en el club', 'asistencias');
        if (p.isArq) cruz(tot.vi, p.vi, [10, 25, 50, 75, 100], 'vallas invictas en el club', 'vallas');
        if (H.length) s.push(S('gold', `
          ${kicker('Hitos del año')}
          <div class="wr-emoji">🎖️</div>
          <div class="wr-facts">${H.map(x => `<div><b>${x.m}</b><span>${x.m === 1 && /goles/.test(x.txt) ? 'tu primer gol en el club' : esc(x.txt)}${x.extra ? ` · ${esc(x.extra)}` : ''}</span></div>`).join('')}</div>
          <div class="wr-foot">Números que quedan para siempre.</div>`));
      }
    }
    const chPend = D.copas.find(c => c.key === 'chA' && !c.ms.length && c.pending);
    if (chPend && p.torneos.clA) s.push(S('epic', `
      ${kicker('Y todavía te queda una')}
      <div class="wr-title">La final<br><span>de la Challenger</span></div>
      <div class="wr-match epic">
        <div class="wr-team">${shield()}<span>Santa Bárbara</span></div>
        <div class="wr-score sm">VS</div>
        <div class="wr-team">${crestBox(chPend.pending.rival)}<span>${esc(teamShort(chPend.pending.rival))}</span></div>
      </div>
      <div class="wr-sub"><b>${esc(fechaLarga(chPend.pending.dia))}${chPend.pending.hora ? ` · ${esc(chPend.pending.hora)}` : ''}</b></div>
      <div class="wr-foot">${esc(first)}, el año se cierra con una final. A dejar todo una vez más. 💚</div>`, { cls: 'wr-epic' }));
    s.push(S('dark', `
      ${kicker('Tu personalidad en la cancha')}
      <div class="wr-emoji xl">${pers.e}</div>
      <div class="wr-title">${esc(pers.t)}</div>
      <p class="wr-p">${esc(pers.d)}${p.cap >= 2 && !p.capitanDe ? ` Y encima, ${p.cap} partidos con la cinta.` : ''}</p>`));
    let nido = null; try { nido = typeof _nidoFindPlayer === 'function' ? _nidoFindPlayer(p.name) : null; } catch (e) {}
    s.push(S('dark', `
      ${shield()}
      <div class="wr-k">${esc(p.name)} · Wrapped ${YEAR}</div>
      <div class="wr-card">
        <div><b>${p.pj}</b><span>partidos</span></div>
        ${p.isArq ? `<div><b>${p.vi}</b><span>valla${p.vi === 1 ? '' : 's'}</span></div>` : `<div><b>${p.g}</b><span>gol${p.g === 1 ? '' : 'es'}</span></div>`}
        <div><b>${p.a}</b><span>asist.</span></div>
        <div><b>${esc(p.mainPos || '—')}</b><span>posición</span></div>
      </div>
      <div class="wr-sub"><b>${esc(pers.e)} ${esc(pers.t)}</b>${p.cap && !p.capitanDe ? ` · ©️ ${p.cap} de capitán` : ''}${misTitulos.length ? ` · 🏆 Campeón${misTitulos.length > 1 ? ' x' + misTitulos.length : ''}` : ''}</div>
      ${nido && nido.pj ? `<div class="wr-foot">En toda tu historia en el club: ${nido.pj} partidos${nido.goles ? `, ${nido.goles} goles` : ''}${nido.vallas && p.isArq ? `, ${nido.vallas} vallas` : ''}</div>` : ''}
      <div class="wr-actions">
        <button onclick="event.stopPropagation();window.csbWrapped.share()">Compartir imagen</button>
        <button class="alt" onclick="event.stopPropagation();window.csbWrapped.open(null,'${p.both ? 'all' : p.mainSq}')">Wrapped de la ${p.both ? 'temporada' : p.mainSq}</button>
      </div>`, { cls: 'wr-final', noAuto: true }));
    return s;
  }

  // ── Visor ────────────────────────────────────────────────────────────────
  let st = { slides: [], i: 0, timer: null, t0: 0, paused: false, elapsed: 0, who: null };
  function root() {
    let el = document.getElementById('wr');
    if (el) return el;
    el = document.createElement('div');
    el.id = 'wr';
    el.innerHTML = `<div class="wr-back"></div><div class="wr-frame">
      <div class="wr-bars"></div>
      <div class="wr-top"><span class="wr-brand">${shield()}<b>Wrapped ${YEAR}</b></span>
        <button class="wr-ic" data-act="share" title="Compartir"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7"/><path d="m16 6-4-4-4 4"/><path d="M12 2v14"/></svg></button>
        <button class="wr-ic" data-act="close" title="Cerrar"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg></button></div>
      <div class="wr-stage"></div>
      <div class="wr-nav prev" data-act="prev"></div><div class="wr-nav next" data-act="next"></div>
      <div class="wr-toast"></div>
      <div class="wr-wm">club-santa-barbara.netlify.app · #wrapped</div>
    </div>`;
    document.body.appendChild(el);
    el.addEventListener('click', e => {
      const a = e.target.closest('[data-act]');
      if (!a) { if (e.target.classList.contains('wr-back')) close(); return; }
      const act = a.dataset.act;
      if (act === 'close') close(); else if (act === 'share') share(); else if (act === 'prev') go(st.i - 1); else if (act === 'next') go(st.i + 1);
    });
    const stage = el.querySelector('.wr-frame');
    let holdT = null;
    stage.addEventListener('pointerdown', e => { if (e.target.closest('input,button')) return; holdT = setTimeout(() => pause(true), 220); });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => stage.addEventListener(ev, () => { clearTimeout(holdT); if (st.paused) setTimeout(() => pause(false), 30); }));
    let sx = null;
    stage.addEventListener('touchstart', e => { sx = e.target.closest('input,.wr-results') ? null : e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) { e.preventDefault(); go(st.i + (dx < 0 ? 1 : -1)); } });
    document.addEventListener('keydown', e => {
      if (!document.body.classList.contains('wr-open')) return;
      if (e.target && e.target.tagName === 'INPUT' && e.key !== 'Escape') return;
      if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') go(st.i + 1); else if (e.key === 'ArrowLeft') go(st.i - 1);
    });
    return el;
  }
  function renderBars() {
    const el = root();
    el.querySelector('.wr-bars').innerHTML = st.slides.map((_, i) => `<i class="${i < st.i ? 'done' : ''}"><u></u></i>`).join('');
  }
  function go(i) {
    if (i < 0) i = 0;
    if (i >= st.slides.length) { const last = st.slides.length - 1; if (st.i === last) return; i = last; }
    st.i = i; st.elapsed = 0;
    const el = root(), sl = st.slides[i];
    const stage = el.querySelector('.wr-stage');
    el.querySelector('.wr-frame').style.background = sl.bg;
    stage.innerHTML = `<div class="wr-slide ${sl.cls || ''}">${sl.html}</div>`;
    // En la pantalla final (buscador / botones) no van las zonas táctiles de
    // avanzar/retroceder: tapaban el input. Se vuelve con swipe o flechas.
    el.classList.toggle('at-final', !!(sl.cls && sl.cls.includes('wr-final')));
    stage.querySelectorAll('[data-count]').forEach(countUp);
    renderBars();
    tick();
    if (sl.cls && sl.cls.includes('wr-final') && st.who === null) _search('');
  }
  function countUp(node) {
    const raw = String(node.dataset.count);
    const target = parseInt(raw, 10), suf = raw.replace(/^\d+/, '');
    if (!(target > 1) || target > 9999) return;
    const t0 = performance.now(), dur = 900;
    const step = now => { const k = Math.min(1, (now - t0) / dur); node.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))) + suf; if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  function tick() {
    clearInterval(st.timer);
    const sl = st.slides[st.i];
    const bar = root().querySelectorAll('.wr-bars i')[st.i];
    const u = bar && bar.querySelector('u');
    if (sl.noAuto || st.i === st.slides.length - 1) { if (u) u.style.width = '100%'; return; }
    st.t0 = performance.now() - st.elapsed;
    st.timer = setInterval(() => {
      if (st.paused) return;
      st.elapsed = performance.now() - st.t0;
      if (u) u.style.width = Math.min(100, st.elapsed / AUTO_MS * 100) + '%';
      if (st.elapsed >= AUTO_MS) go(st.i + 1);
    }, 50);
  }
  function pause(on) {
    if (on === st.paused) return;
    st.paused = on;
    if (!on) st.t0 = performance.now() - st.elapsed;
    root().classList.toggle('paused', on);
  }
  function setHash(h) {
    try { if (location.hash !== h) history.pushState(null, '', h || (location.pathname + location.search)); } catch (e) {}
  }

  const SC_SLUG = { A: 'primera-a', B: 'primera-b' };
  const HIST = {};
  // Debut del año: 'club' (primer partido en Santa Bárbara) o 'A' (primer
  // partido en la Primera A). Devuelve también el partido del debut.
  function debutOf(p) {
    const h = HIST[p.key];
    if (!h) return null;
    const prev = h.filter(m => +m.anio < YEAR);
    const sorted = [...p.ms].sort((a, b) => a.m.ord - b.m.ord);
    if (!prev.length) return { tipo: 'club', x: sorted[0] };
    if (p.sqs.A && !prev.some(m => /primera\s*a/i.test(String(m.categoria || '')))) return { tipo: 'A', x: sorted.find(y => y.m.sq === 'A') };
    return null;
  }
  function open(playerSlug, sc) {
    if (playerSlug === 'primera-a') { playerSlug = null; sc = 'A'; } else if (playerSlug === 'primera-b') { playerSlug = null; sc = 'B'; }
    sc = sc || 'all';
    const el = root();
    document.body.classList.add('wr-open');
    el.classList.add('on');
    if (!dataReady() || (!copasReady() && !open._copasWaited)) {
      el.querySelector('.wr-frame').style.background = BG.dark;
      el.querySelector('.wr-stage').innerHTML = `<div class="wr-slide wr-intro">${shield()}<div class="wr-k">Preparando tu Wrapped…</div></div>`;
      let n = 0;
      const wait = setInterval(() => {
        n++;
        if (dataReady() && (copasReady() || n > 16)) { clearInterval(wait); open._copasWaited = true; open(playerSlug, sc); }
        else if (n > 40) clearInterval(wait);
      }, 500);
      return;
    }
    // El Nido (historia completa en el club) se carga aparte: se espera un
    // poco para poder mostrarlo en el cierre del Wrapped de un jugador.
    if (playerSlug && typeof window._nidoEnsureLoaded === 'function' && !open._nido) {
      open._nido = true;
      Promise.race([Promise.resolve(window._nidoEnsureLoaded()).catch(() => {}), new Promise(r => setTimeout(r, 2500))]).then(() => open(playerSlug));
      return;
    }
    // Historial completo de cada jugador (todas las temporadas) para saber
    // quién debutó este año — en el club o en la Primera A.
    if (!open._hist && typeof window._csbPlayerMatches === 'function') {
      open._hist = true;
      const names = scope('all').players.map(x => x.name);
      Promise.race([
        Promise.all(names.map(n => Promise.resolve(window._csbPlayerMatches(n)).then(ms => { HIST[norm(n)] = ms || []; }).catch(() => {}))),
        new Promise(r => setTimeout(r, 4000)),
      ]).then(() => open(playerSlug, sc));
      return;
    }
    const X = scope('all');
    let p = null;
    if (playerSlug) p = X.players.find(x => slug(x.name) === playerSlug) || null;
    st.who = p ? p.name : null;
    st.sc = p ? null : sc;
    st.slides = p ? playerSlides(p) : clubSlides(sc);
    st.paused = false;
    setHash(p ? '#wrapped/' + slug(p.name) : sc !== 'all' ? '#wrapped/' + SC_SLUG[sc] : '#wrapped');
    go(0);
  }
  function close() {
    clearInterval(st.timer);
    const el = document.getElementById('wr');
    if (el) el.classList.remove('on');
    document.body.classList.remove('wr-open');
    if (/^#wrapped/.test(location.hash)) {
      try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
    }
  }
  function toast(msg) {
    const t = root().querySelector('.wr-toast');
    t.textContent = msg; t.classList.add('on');
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('on'), 2200);
  }
  // Compartir: genera una imagen (PNG) de la pantalla actual para subir a
  // historias. Si el celular puede compartir archivos, abre el menú de
  // compartir; si no, la descarga. Si algo falla, comparte el link.
  function shareUrl() { return location.origin + '/' + (st.who ? '#wrapped/' + slug(st.who) : st.sc && st.sc !== 'all' ? '#wrapped/' + SC_SLUG[st.sc] : '#wrapped'); }
  function shareText() { return st.who ? `Mi Wrapped ${YEAR} en Santa Bárbara ⚽💚` : `${st.sc && st.sc !== 'all' ? (st.sc === 'A' ? 'Primera A' : 'Primera B') + ' · ' : ''}Santa Bárbara Wrapped ${YEAR} ⚽💚`; }
  function loadH2C() {
    if (window.html2canvas) return Promise.resolve(window.html2canvas);
    return new Promise((res, rej) => {
      const sc = document.createElement('script');
      sc.src = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
      sc.onload = () => res(window.html2canvas); sc.onerror = rej;
      document.head.appendChild(sc);
    });
  }
  async function share() {
    const el = root(), frame = el.querySelector('.wr-frame');
    pause(true);
    toast('Generando imagen…');
    try {
      const h2c = await loadH2C();
      el.classList.add('capturing');
      await new Promise(r => setTimeout(r, 60));
      const canvas = await h2c(frame, {
        backgroundColor: '#04100a', scale: Math.min(3, Math.max(2, window.devicePixelRatio || 2)), useCORS: true, logging: false,
        ignoreElements: n => n.classList && (n.classList.contains('wr-ic') || n.classList.contains('wr-nav') || n.classList.contains('wr-toast') || n.classList.contains('wr-bars')),
      });
      el.classList.remove('capturing');
      const blob = await new Promise(r => canvas.toBlob(r, 'image/png'));
      const name = `wrapped-${YEAR}-${st.who ? slug(st.who) : (st.sc || 'all').toLowerCase()}-${st.i + 1}.png`;
      const file = new File([blob], name, { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: `Santa Bárbara Wrapped ${YEAR}`, text: `${shareText()} ${shareUrl()}` }); } catch (e) { if (!e || e.name !== 'AbortError') throw e; }
      } else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 4000);
        toast('Imagen descargada');
      }
    } catch (e) {
      el.classList.remove('capturing');
      try {
        if (navigator.share) { await navigator.share({ title: `Santa Bárbara Wrapped ${YEAR}`, text: shareText(), url: shareUrl() }); }
        else { await navigator.clipboard.writeText(`${shareText()} ${shareUrl()}`); toast('Link copiado'); }
      } catch (e2) { if (!e2 || e2.name !== 'AbortError') toast(shareUrl()); }
    } finally {
      pause(false);
    }
  }
  function _search(q) {
    const box = document.getElementById('wr-results');
    if (!box) return;
    const D = scope(st.sc && st.sc !== 'all' ? st.sc : 'all');
    const nq = norm(q);
    // En la portada la lista aparece recién cuando se empieza a escribir.
    if (box.dataset.lazy && !nq) { box.innerHTML = ''; return; }
    const res = D.players.filter(p => !nq || norm(p.name).includes(nq)).sort((a, b) => b.pj - a.pj).slice(0, box.dataset.lazy ? 5 : nq ? 8 : 6);
    box.innerHTML = res.map(p => `<button onclick="event.stopPropagation();window.csbWrapped.open('${esc(slug(p.name))}')"><span>${esc(p.name)}</span><small>${p.both ? 'Primera A y B' : 'Primera ' + p.mainSq} · ${p.pj} PJ</small></button>`).join('') || '<div class="wr-none">No encontramos ese nombre en 2026</div>';
  }

  // ── Entrada en el inicio + rutas ─────────────────────────────────────────
  function makeBanner() {
    const b = document.createElement('button');
    b.className = 'wr-banner';
    b.type = 'button';
    b.innerHTML = `<span class="wr-banner-art"><i></i><i></i><i></i></span>
      <span class="wr-banner-txt"><small>Nuevo</small><b>Santa Bárbara Wrapped ${YEAR}</b><span>Tu año en la cancha, en historias</span></span>
      <span class="wr-banner-go">Ver ›</span>`;
    b.addEventListener('click', () => open());
    return b;
  }
  // Inicio de escritorio (.v3-home, después de la ficha de campeón) y de
  // celular (#v3-mhome, después del botón de campeón).
  // El banner del inicio es de la temporada: desde el 1° de enero del año
  // siguiente deja de aparecer (los links #wrapped compartidos siguen andando).
  function bannerVigente() { return new Date().getFullYear() <= YEAR; }
  function injectBanner() {
    if (!bannerVigente()) { document.querySelectorAll('.wr-banner').forEach(b => b.remove()); return; }
    const home = document.querySelector('.v3-home');
    if (home && !home.querySelector('.wr-banner')) {
      const champ = home.querySelector('#v3-champ');
      if (champ) champ.insertAdjacentElement('afterend', makeBanner()); else home.prepend(makeBanner());
    }
    const mh = document.getElementById('v3-mhome');
    if (mh && !mh.querySelector('.wr-banner')) {
      // Después de los carteles de campeones (todos), o del partido de arriba
      const champs = mh.querySelectorAll('.mh-champ');
      const ref = champs.length ? champs[champs.length - 1] : mh.querySelector('.mh-hero');
      const b = makeBanner(); b.classList.add('m');
      if (ref) ref.insertAdjacentElement('afterend', b); else mh.prepend(b);
    }
  }
  function fromHash() {
    const m = /^#wrapped(?:\/([a-z0-9-]+))?$/.exec(location.hash);
    if (m) { open(m[1] || null); return true; }
    if (document.body.classList.contains('wr-open')) close();
    return false;
  }
  window.addEventListener('hashchange', fromHash);
  window.addEventListener('popstate', () => { if (!/^#wrapped/.test(location.hash) && document.body.classList.contains('wr-open')) close(); });
  const mo = new MutationObserver(() => injectBanner());
  function boot() {
    injectBanner();
    mo.observe(document.body, { childList: true, subtree: true });
    if (/^#wrapped/.test(location.hash)) fromHash();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  window.csbWrapped = { open, close, share, _search, _data: () => build(), _scope: scope, _pers: personality, _an: analytics, _style: styleOf, _slides: { club: sc => clubSlides(sc), player: n => { const x = scope('all').players.find(p => p.name === n); return x ? playerSlides(x) : null; } }, _hist: HIST };
})();
