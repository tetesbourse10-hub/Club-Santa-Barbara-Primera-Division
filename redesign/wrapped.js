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
  const SOURCES = [
    { key: 'apA', sq: 'A', torneo: 'Apertura', get: () => window.DATA_A_APERTURA2026 || (typeof DATA_A_APERTURA2026 !== 'undefined' ? DATA_A_APERTURA2026 : null) },
    { key: 'clA', sq: 'A', torneo: 'Clausura', get: () => (typeof DATA_A !== 'undefined' ? DATA_A : null) },
    { key: 'apB', sq: 'B', torneo: 'Apertura', get: () => (typeof DATA_B_APERTURA2026 !== 'undefined' ? DATA_B_APERTURA2026 : null) },
    { key: 'clB', sq: 'B', torneo: 'Clausura', get: () => (typeof DATA_B !== 'undefined' ? DATA_B : null) },
  ];
  function dataReady() {
    return SOURCES.every(s => { const d = s.get(); return d && Array.isArray(d.apertura) && d.apertura.length && Array.isArray(d.partidos) && d.partidos.length; });
  }

  let _cache = null;
  function build() {
    if (_cache) return _cache;
    const matches = [];
    const torneos = [];
    SOURCES.forEach((src, si) => {
      const d = src.get();
      const byF = new Map((d.partidos || []).map(p => [String(p.fecha).trim(), p]));
      (d.apertura || []).forEach(det => {
        const p = byF.get(String(det.fecha).trim()) || {};
        const m = { ...p, ...det, local: p.local != null ? p.local : det.local, rival: det.rival || p.rival };
        const g = _csbGoles(m);
        if (g.csb == null || g.riv == null || isNaN(g.csb) || isNaN(g.riv)) return;
        const res = g.csb > g.riv ? 'w' : g.csb < g.riv ? 'l' : 'd';
        const loc = String(m.local || '').trim().toUpperCase();
        matches.push({ ...m, src: src.key, sq: src.sq, torneo: src.torneo, badge: d.badge, csb: g.csb, riv: g.riv, res,
          cond: loc === 'LOCAL' ? 'L' : loc === 'NEUTRAL' ? 'N' : 'V', ord: si * 100 + (parseInt(m.fecha) || 0) });
      });
      const own = (d.tabla || []).find(r => r.csb) || null;
      torneos.push({ key: src.key, sq: src.sq, torneo: src.torneo, badge: d.badge, own, total: (d.tabla || []).length });
    });
    matches.sort((a, b) => a.ord - b.ord);

    // Equipo
    const team = sq => {
      const ms = matches.filter(m => !sq || m.sq === sq);
      const t = { pj: ms.length, w: 0, d: 0, l: 0, gf: 0, gc: 0, vi: 0, pts: 0 };
      ms.forEach(m => { t[m.res]++; t.gf += m.csb; t.gc += m.riv; if (m.riv === 0) t.vi++; });
      t.pts = t.w * 3 + t.d; t.ef = pct(t.pts, t.pj * 3);
      return t;
    };
    const condStats = c => { const ms = matches.filter(m => m.cond === c); const pts = ms.reduce((s, m) => s + (m.res === 'w' ? 3 : m.res === 'd' ? 1 : 0), 0); return { pj: ms.length, ef: pct(pts, ms.length * 3), w: ms.filter(m => m.res === 'w').length }; };

    // Partido del año: la goleada más grande (desempate: más goles a favor)
    const wins = matches.filter(m => m.res === 'w').sort((a, b) => (b.csb - b.riv) - (a.csb - a.riv) || b.csb - a.csb);
    // Rachas invictas por plantel (orden cronológico Apertura → Clausura)
    const streak = sq => {
      let best = { n: 0, from: null, to: null }, cur = 0, start = null;
      matches.filter(m => m.sq === sq).forEach(m => {
        if (m.res !== 'l') { if (!cur) start = m; cur++; if (cur > best.n) best = { n: cur, from: start, to: m }; }
        else cur = 0;
      });
      return best;
    };
    // Rivales
    const riv = {};
    matches.forEach(m => {
      const k = m.rival + '|' + m.sq;
      const r = riv[k] || (riv[k] = { rival: m.rival, sq: m.sq, pj: 0, w: 0, d: 0, l: 0, gf: 0, gc: 0 });
      r.pj++; r[m.res]++; r.gf += m.csb; r.gc += m.riv;
    });
    const rivales = Object.values(riv);
    const favorito = [...rivales].sort((a, b) => (b.w * 3 + b.d) - (a.w * 3 + a.d) || (b.gf - b.gc) - (a.gf - a.gc) || b.gf - a.gf)[0] || null;
    const bestia = [...rivales].filter(r => r.l > 0).sort((a, b) => b.l - a.l || (b.gc - b.gf) - (a.gc - a.gf))[0] || null;

    // Jugadores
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
        p.sqs[m.sq] = (p.sqs[m.sq] || 0) + 1;
        const tk = m.src; const t = p.torneos[tk] || (p.torneos[tk] = { pj: 0, g: 0, a: 0, vi: 0 });
        t.pj++; t.g += g; t.a += a; if (pos === 'ARQ' && m.riv === 0) t.vi++;
        p.ms.push({ m, g, a, pos, tit: !!j.titular, played: played.map(x => norm(cleanName(x.nombre))) });
      });
    });
    const list = Object.values(players).map(p => {
      const posSorted = Object.entries(p.pos).sort((a, b) => b[1] - a[1]);
      p.mainPos = posSorted[0] ? posSorted[0][0] : '';
      p.otherPos = posSorted.slice(1).map(x => x[0]);
      p.ga = p.g + p.a;
      p.mainSq = (p.sqs.A || 0) >= (p.sqs.B || 0) ? 'A' : 'B';
      p.isArq = p.mainPos === 'ARQ';
      return p;
    });
    _cache = { matches, torneos, team, condStats, wins, streak, rivales, favorito, bestia, players: list, byKey: players };
    return _cache;
  }

  function top(list, k, n, filter) {
    const arr = list.filter(p => (p[k] || 0) > 0 && (!filter || filter(p))).sort((a, b) => b[k] - a[k] || b.pj - a.pj);
    return arr.slice(0, n);
  }
  // Puesto en todo el club (A y B juntas): empates comparten puesto
  function rankIn(list, p, k) {
    return list.filter(x => (x[k] || 0) > (p[k] || 0)).length + 1;
  }
  const rankTxt = (D, p, k, label) => { const r = rankIn(D.players, p, k); return r <= 5 ? `${r}° ${label} del club en ${YEAR}` : ''; };

  // ── Personalidad ─────────────────────────────────────────────────────────
  function personality(p, teamPj) {
    const share = teamPj ? p.pj / teamPj : 0;
    if (p.isArq && p.vi >= 5) return { t: 'El Muro', d: `${p.vi} partidos con el arco en cero. Pasarte era una misión imposible.`, e: '🧱' };
    if (p.isArq) return { t: 'El Guardián', d: 'El último en rendirse. Atajaste, ordenaste y bancaste al equipo.', e: '🧤' };
    if (p.g >= 8) return { t: 'El Goleador', d: `${p.g} goles en el año. Cuando la tocabas cerca del arco, temblaban.`, e: '🎯' };
    if (p.a >= 4 && p.a > p.g) return { t: 'El Socio', d: `${p.a} asistencias. Hiciste jugar a todos los de alrededor.`, e: '🤝' };
    if (p.pj >= 6 && p.ga / p.pj >= 0.6) return { t: 'El Desequilibrante', d: 'Cada vez que entrabas, pasaba algo. Números de crack por partido.', e: '⚡' };
    if (p.sup > p.tit && p.sup >= 4) return { t: 'El Revulsivo', d: `Entraste desde el banco ${p.sup} veces para cambiar la historia.`, e: '🔄' };
    if (share >= 0.85) return { t: 'El Fijo', d: 'Imposible armar el equipo sin vos. Estuviste en casi todas.', e: '🔒' };
    if (/^DF/.test(p.mainPos)) return { t: 'El Caudillo', d: 'Defensa firme, pierna fuerte y cabeza fría.', e: '🛡️' };
    if (/^M/.test(p.mainPos)) return { t: 'El Motor', d: 'Ida y vuelta todo el partido. El equipo funcionó con tu pila.', e: '⚙️' };
    return { t: 'El Soldado', d: 'Siempre a disposición, siempre dejando todo.', e: '💪' };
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
  };
  const S = (bg, html, opts) => ({ bg: BG[bg] || bg, html, ...(opts || {}) });
  const big = (n, cls) => `<div class="wr-big ${cls || ''}" data-count="${esc(n)}">${esc(n)}</div>`;
  const kicker = t => `<div class="wr-k">${t}</div>`;
  const crestBox = n => `<span class="wr-crest">${crest(n)}</span>`;
  const shield = () => `<img class="wr-shield" src="/logo-csb.webp" alt="Santa Bárbara">`;

  function clubSlides() {
    const D = build();
    const T = D.team(), A = D.team('A'), B = D.team('B');
    const tor = k => D.torneos.find(t => t.key === k);
    const posTxt = t => t && t.own ? `${String(t.own.pos).replace(/[°º]/g, '')}°` : '—';
    const copa = t => t && t.own && t.own.copas && t.own.copas !== '-' ? String(t.own.copas) : '';
    const s = [];
    s.push(S('dark', `
      ${shield()}
      <div class="wr-title">Santa Bárbara<br><span>Wrapped ${YEAR}</span></div>
      <p class="wr-p">El año en la cancha, contado en números.<br>Tocá para avanzar.</p>`, { cls: 'wr-intro' }));
    s.push(S('green', `
      ${kicker(`En ${YEAR} jugamos`)}
      ${big(T.pj)}
      <div class="wr-sub">partidos de liga entre Primera A y Primera B</div>
      <div class="wr-row3"><span><b class="g">${T.w}</b>ganados</span><span><b class="e">${T.d}</b>empatados</span><span><b class="p">${T.l}</b>perdidos</span></div>
      <div class="wr-foot">${T.gf} goles a favor · ${T.vi} vallas invictas</div>`));
    const apA = tor('apA'), clA = tor('clA');
    s.push(S('gold', `
      ${kicker('Primera A')}
      <div class="wr-trophy">🏆</div>
      <div class="wr-title sm">Campeones del<br>${esc(clA ? clA.badge : 'Clausura')}</div>
      <div class="wr-chips">
        <span class="wr-chip"><i>Apertura</i><b>${posTxt(apA)}</b>${apA && apA.own ? `<small>${esc(apA.own.pts)} pts</small>` : ''}</span>
        <span class="wr-chip hl"><i>Clausura</i><b>${posTxt(clA)}</b>${clA && clA.own ? `<small>${esc(clA.own.pts)} pts</small>` : ''}</span>
      </div>
      <div class="wr-foot">${A.w} victorias en ${A.pj} partidos · ${A.ef}% de efectividad</div>`));
    const apB = tor('apB'), clB = tor('clB');
    s.push(S('blue', `
      ${kicker('Primera B')}
      ${big(B.pj)}
      <div class="wr-sub">partidos, ${B.gf} goles y ${B.w} victorias</div>
      <div class="wr-chips">
        <span class="wr-chip"><i>Apertura</i><b>${posTxt(apB)}</b>${copa(apB) ? `<small>${esc(copa(apB))}</small>` : ''}</span>
        <span class="wr-chip"><i>Clausura</i><b>${posTxt(clB)}</b>${copa(clB) ? `<small>${esc(copa(clB))}</small>` : ''}</span>
      </div>
      <div class="wr-foot">Un año duro, pero la B siempre dejó todo. Se vuelve.</div>`));
    const lb = (title, k, unit, bg, emoji) => {
      const t3 = top(D.players, k, 3);
      if (!t3.length) return null;
      // Empates comparten puesto (1, 1, 3…)
      const rk = t3.map((p, i) => t3.findIndex(q => q[k] === p[k]) + 1);
      return S(bg, `
        ${kicker(title)}
        <div class="wr-emoji">${emoji}</div>
        <div class="wr-podium">${t3.map((p, i) => `
          <div class="wr-pod r${rk[i]}" onclick="window.csbWrapped.open('${esc(slug(p.name))}')">
            <span class="wr-pod-n">${rk[i]}</span>
            <span class="wr-pod-name">${esc(p.name)}<small>Primera ${p.mainSq}</small></span>
            <span class="wr-pod-v"><b>${p[k]}</b>${unit}</span>
          </div>`).join('')}</div>
        <div class="wr-foot">Tocá un nombre para ver su Wrapped</div>`);
    };
    [lb('Los goleadores del año', 'g', 'goles', 'orange', '⚽'), lb('Los que más asistieron', 'a', 'asist.', 'purple', '🎯'),
     lb('Los que nunca faltaron', 'pj', 'PJ', 'lime', '🏃'), lb('Los muros del año', 'vi', 'vallas', 'blue', '🧤')].forEach(x => x && s.push(x));
    const w = D.wins[0];
    if (w) s.push(S('pink', `
      ${kicker('El partido del año')}
      <div class="wr-match">
        <div class="wr-team">${shield()}<span>Santa Bárbara</span></div>
        <div class="wr-score">${w.csb}-${w.riv}</div>
        <div class="wr-team">${crestBox(w.rival)}<span>${esc(teamShort(w.rival))}</span></div>
      </div>
      <div class="wr-sub">${esc(w.badge)} · Fecha ${esc(w.fecha)}</div>
      <div class="wr-foot">La goleada más grande del año. Ese día salió todo.</div>`));
    const fav = D.favorito, bes = D.bestia;
    if (fav || bes) s.push(S('dark', `
      ${kicker('Rivales')}
      ${fav ? `<div class="wr-rv">
        ${crestBox(fav.rival)}
        <div><i>Rival favorito</i><b>${esc(teamShort(fav.rival))}</b><small>${fav.w}G ${fav.d}E ${fav.l}P · ${fav.gf}-${fav.gc} en goles</small></div></div>` : ''}
      ${bes ? `<div class="wr-rv bad">
        ${crestBox(bes.rival)}
        <div><i>Bestia negra</i><b>${esc(teamShort(bes.rival))}</b><small>${bes.l} derrota${bes.l === 1 ? '' : 's'} · ${bes.gf}-${bes.gc} en goles</small></div></div>` : ''}`));
    const stA = D.streak('A'), stB = D.streak('B');
    const st = stA.n >= stB.n ? { ...stA, sq: 'A' } : { ...stB, sq: 'B' };
    if (st.n >= 3) s.push(S('lime', `
      ${kicker('La racha del año')}
      ${big(st.n)}
      <div class="wr-sub">partidos seguidos sin perder · Primera ${st.sq}</div>
      <div class="wr-foot">De la fecha ${esc(st.from.fecha)} del ${esc(st.from.torneo)} a la fecha ${esc(st.to.fecha)} del ${esc(st.to.torneo)}</div>`));
    const L = D.condStats('L'), V = D.condStats('V');
    s.push(S('purple', `
      ${kicker('¿Local o visitante?')}
      <div class="wr-vs">
        <div><b>${L.ef}%</b><span>de efectividad<br>de local</span><small>${L.w} triunfos en ${L.pj}</small></div>
        <div><b>${V.ef}%</b><span>de efectividad<br>de visitante</span><small>${V.w} triunfos en ${V.pj}</small></div>
      </div>
      <div class="wr-foot">${L.ef >= V.ef ? 'En casa somos otra cosa.' : 'Afuera nos hacemos fuertes.'}</div>`));
    const g1 = top(D.players, 'g', 1)[0];
    s.push(S('dark', `
      ${shield()}
      <div class="wr-k">Santa Bárbara · ${YEAR}</div>
      <div class="wr-card">
        <div><b>${T.pj}</b><span>partidos</span></div>
        <div><b>${T.gf}</b><span>goles</span></div>
        <div><b>${T.w}</b><span>victorias</span></div>
        <div><b>🏆 1</b><span>título</span></div>
      </div>
      ${g1 ? `<div class="wr-sub">Goleador: <b>${esc(g1.name)}</b> (${g1.g})</div>` : ''}
      <div class="wr-search">
        <div class="wr-k">Ahora, tu Wrapped</div>
        <input type="search" placeholder="Buscá tu nombre…" oninput="window.csbWrapped._search(this.value)" onclick="event.stopPropagation()">
        <div class="wr-results" id="wr-results"></div>
      </div>`, { cls: 'wr-final', noAuto: true }));
    return s;
  }

  function playerSlides(p) {
    const D = build();
    const first = p.name.split(' ')[0];
    const torneosJugados = Object.keys(p.torneos);
    const teamPj = D.matches.filter(m => torneosJugados.includes(m.src)).length;
    const pers = personality(p, teamPj);
    const s = [];
    s.push(S('dark', `
      ${shield()}
      <div class="wr-k">Wrapped ${YEAR}</div>
      <div class="wr-title">${esc(p.name)}</div>
      <p class="wr-p">Tu año en Santa Bárbara.<br>Tocá para avanzar.</p>`, { cls: 'wr-intro' }));
    s.push(S('green', `
      ${kicker(`${esc(first)}, este año jugaste`)}
      ${big(p.pj)}
      <div class="wr-sub">partidos · ${pct(p.pj, teamPj)}% de los partidos del equipo</div>
      <div class="wr-row3"><span><b>${p.tit}</b>de titular</span><span><b>${p.sup}</b>desde el banco</span><span><b>${torneosJugados.length}</b>torneo${torneosJugados.length === 1 ? '' : 's'}</span></div>`));
    if (p.isArq) {
      s.push(S('blue', `
        ${kicker('Con los guantes puestos')}
        ${big(p.vi)}
        <div class="wr-sub">vallas invictas en ${p.arq} partidos al arco</div>
        ${rankTxt(D, p, 'vi', 'en vallas invictas') ? `<div class="wr-foot">${rankTxt(D, p, 'vi', 'en vallas invictas')}</div>` : ''}`));
    }
    if (!p.isArq || p.ga > 0) {
      s.push(S('orange', `
        ${kicker('Tu aporte en ataque')}
        <div class="wr-duo"><div><b data-count="${p.g}">${p.g}</b><span>gol${p.g === 1 ? '' : 'es'}</span></div><div><b data-count="${p.a}">${p.a}</b><span>asistencia${p.a === 1 ? '' : 's'}</span></div></div>
        <div class="wr-sub">${p.ga} participaciones de gol${p.pj ? ` · ${(p.ga / p.pj).toFixed(2).replace('.', ',')} por partido` : ''}</div>
        ${(() => { const t = [p.g > 0 ? rankTxt(D, p, 'g', 'goleador') : '', p.a > 0 ? rankTxt(D, p, 'a', 'en asistencias') : ''].filter(Boolean); return t.length ? `<div class="wr-foot">${t.join(' · ')}</div>` : ''; })()}`));
    }
    if (p.mainPos) {
      let pc = '#34d17b'; try { pc = _plantelPosColor(p.mainPos) || pc; } catch (e) {}
      s.push(S('purple', `
        ${kicker('Tu lugar en la cancha')}
        <div class="wr-pos" style="--pc:${pc}">${esc(p.mainPos)}</div>
        <div class="wr-title sm">${esc(POS_NAME[p.mainPos] || p.mainPos)}</div>
        <div class="wr-sub">${p.pos[p.mainPos]} partido${p.pos[p.mainPos] === 1 ? '' : 's'} en esa posición</div>
        ${p.otherPos.length ? `<div class="wr-foot">También jugaste de ${p.otherPos.slice(0, 4).map(x => `<b>${esc(x)}</b>`).join(', ')}</div>` : '<div class="wr-foot">Un especialista: siempre en el mismo puesto.</div>'}`));
    }
    // Rival favorito: más G+A; si no tiene, contra el que más ganó
    const vsR = {};
    p.ms.forEach(x => { const r = vsR[x.m.rival] || (vsR[x.m.rival] = { rival: x.m.rival, ga: 0, g: 0, a: 0, w: 0, pj: 0 }); r.ga += x.g + x.a; r.g += x.g; r.a += x.a; r.pj++; if (x.m.res === 'w') r.w++; });
    const rvs = Object.values(vsR);
    const rf = rvs.filter(r => r.ga > 0).sort((a, b) => b.ga - a.ga || b.g - a.g)[0] || rvs.sort((a, b) => b.w - a.w || b.pj - a.pj)[0];
    if (rf) s.push(S('pink', `
      ${kicker('Tu rival favorito')}
      ${crestBox(rf.rival).replace('wr-crest', 'wr-crest xl')}
      <div class="wr-title sm">${esc(teamShort(rf.rival))}</div>
      <div class="wr-sub">${rf.ga > 0 ? `${rf.g ? `${rf.g} gol${rf.g === 1 ? '' : 'es'}` : ''}${rf.g && rf.a ? ' y ' : ''}${rf.a ? `${rf.a} asistencia${rf.a === 1 ? '' : 's'}` : ''} contra ellos` : `${rf.w} victoria${rf.w === 1 ? '' : 's'} en ${rf.pj} partido${rf.pj === 1 ? '' : 's'}`}</div>`));
    // Mejor partido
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
        <div class="wr-sub">${esc(best.m.badge)} · Fecha ${esc(best.m.fecha)}</div>
        ${why ? `<div class="wr-foot">Ese día: <b>${esc(why)}</b></div>` : ''}`));
    }
    // Dupla del año
    const together = {};
    p.ms.forEach(x => x.played.forEach(k => { if (k !== p.key) together[k] = (together[k] || 0) + 1; }));
    const duoK = Object.entries(together).sort((a, b) => b[1] - a[1])[0];
    const duo = duoK && D.byKey[duoK[0]];
    if (duo) s.push(S('lime', `
      ${kicker('Tu dupla del año')}
      <div class="wr-duo-names"><span>${esc(first)}</span><i>+</i><span>${esc(duo.name.split(' ')[0])}</span></div>
      <div class="wr-title sm">${esc(duo.name)}</div>
      <div class="wr-sub">Compartieron cancha en ${duoK[1]} partidos</div>`));
    // Títulos
    if (p.torneos.clA) s.push(S('gold', `
      ${kicker('Y lo más importante')}
      <div class="wr-trophy">🏆</div>
      <div class="wr-title sm">Campeón del<br>Clausura AIFA A ${YEAR}</div>
      <div class="wr-sub">${p.torneos.clA.pj} partido${p.torneos.clA.pj === 1 ? '' : 's'} en el torneo${p.torneos.clA.g ? ` · ${p.torneos.clA.g} gol${p.torneos.clA.g === 1 ? '' : 'es'}` : ''}</div>`));
    // Personalidad
    s.push(S('dark', `
      ${kicker('Tu personalidad en la cancha')}
      <div class="wr-emoji xl">${pers.e}</div>
      <div class="wr-title">${esc(pers.t)}</div>
      <p class="wr-p">${esc(pers.d)}</p>`));
    // Historia en el club (El Nido)
    let nido = null; try { nido = typeof _nidoFindPlayer === 'function' ? _nidoFindPlayer(p.name) : null; } catch (e) {}
    // Cierre
    s.push(S('dark', `
      ${shield()}
      <div class="wr-k">${esc(p.name)} · Wrapped ${YEAR}</div>
      <div class="wr-card">
        <div><b>${p.pj}</b><span>partidos</span></div>
        ${p.isArq ? `<div><b>${p.vi}</b><span>vallas</span></div>` : `<div><b>${p.g}</b><span>goles</span></div>`}
        <div><b>${p.a}</b><span>asist.</span></div>
        <div><b>${esc(p.mainPos || '—')}</b><span>posición</span></div>
      </div>
      <div class="wr-sub"><b>${esc(pers.e)} ${esc(pers.t)}</b>${p.torneos.clA ? ' · 🏆 Campeón' : ''}</div>
      ${nido && nido.pj ? `<div class="wr-foot">En toda tu historia en el club: ${nido.pj} partidos${nido.goles ? `, ${nido.goles} goles` : ''}${nido.vallas && p.isArq ? `, ${nido.vallas} vallas` : ''}</div>` : ''}
      <div class="wr-actions">
        <button onclick="event.stopPropagation();window.csbWrapped.share()">Compartir</button>
        <button class="alt" onclick="event.stopPropagation();window.csbWrapped.open()">Wrapped del club</button>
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
    stage.addEventListener('touchstart', e => { sx = e.touches[0].clientX; }, { passive: true });
    stage.addEventListener('touchend', e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 60) { e.preventDefault(); go(st.i + (dx < 0 ? 1 : -1)); } });
    document.addEventListener('keydown', e => {
      if (!document.body.classList.contains('wr-open')) return;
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
    const target = parseInt(node.dataset.count, 10);
    if (!(target > 1) || target > 9999) return;
    const t0 = performance.now(), dur = 900;
    const step = now => { const k = Math.min(1, (now - t0) / dur); node.textContent = Math.round(target * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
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

  function open(playerSlug) {
    const el = root();
    document.body.classList.add('wr-open');
    el.classList.add('on');
    if (!dataReady()) {
      el.querySelector('.wr-frame').style.background = BG.dark;
      el.querySelector('.wr-stage').innerHTML = `<div class="wr-slide wr-intro">${shield()}<div class="wr-k">Preparando tu Wrapped…</div></div>`;
      let n = 0;
      const wait = setInterval(() => { if (dataReady() || ++n > 40) { clearInterval(wait); if (dataReady()) open(playerSlug); } }, 500);
      return;
    }
    // El Nido (historia completa en el club) se carga aparte: se espera un
    // poco para poder mostrarlo en el cierre del Wrapped de un jugador.
    if (playerSlug && typeof window._nidoEnsureLoaded === 'function' && !open._nido) {
      open._nido = true;
      Promise.race([Promise.resolve(window._nidoEnsureLoaded()).catch(() => {}), new Promise(r => setTimeout(r, 2500))]).then(() => open(playerSlug));
      return;
    }
    const D = build();
    let p = null;
    if (playerSlug) p = D.players.find(x => slug(x.name) === playerSlug) || null;
    st.who = p ? p.name : null;
    st.slides = p ? playerSlides(p) : clubSlides();
    st.paused = false;
    setHash(p ? '#wrapped/' + slug(p.name) : '#wrapped');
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
  async function share() {
    const url = location.origin + '/' + (st.who ? '#wrapped/' + slug(st.who) : '#wrapped');
    const text = st.who ? `Mi Wrapped ${YEAR} en Santa Bárbara ⚽💚` : `Santa Bárbara Wrapped ${YEAR} ⚽💚`;
    try {
      if (navigator.share) { await navigator.share({ title: `Santa Bárbara Wrapped ${YEAR}`, text, url }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(`${text} ${url}`); toast('Link copiado'); } catch (e) { toast(url); }
  }
  function _search(q) {
    const box = document.getElementById('wr-results');
    if (!box) return;
    const D = build();
    const nq = norm(q);
    const res = D.players.filter(p => !nq || norm(p.name).includes(nq)).sort((a, b) => b.pj - a.pj).slice(0, nq ? 8 : 6);
    box.innerHTML = res.map(p => `<button onclick="event.stopPropagation();window.csbWrapped.open('${esc(slug(p.name))}')"><span>${esc(p.name)}</span><small>Primera ${p.mainSq} · ${p.pj} PJ</small></button>`).join('') || '<div class="wr-none">No encontramos ese nombre en 2026</div>';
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
  function injectBanner() {
    const home = document.querySelector('.v3-home');
    if (home && !home.querySelector('.wr-banner')) {
      const champ = home.querySelector('#v3-champ');
      if (champ) champ.insertAdjacentElement('afterend', makeBanner()); else home.prepend(makeBanner());
    }
    const mh = document.getElementById('v3-mhome');
    if (mh && !mh.querySelector('.wr-banner')) {
      const champ = mh.querySelector('.mh-champ');
      const b = makeBanner(); b.classList.add('m');
      if (champ) champ.insertAdjacentElement('afterend', b); else mh.prepend(b);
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

  window.csbWrapped = { open, close, share, _search, _data: () => build() };
})();
