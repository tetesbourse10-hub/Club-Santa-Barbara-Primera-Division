// Fichas para compartir (og:image) con el diseño actual del sitio (v3,
// dic 2026): fondo verde muy oscuro, verde #34d17b y dorado #f3c24f,
// títulos en Barlow Condensed y texto en Inter.
//
// Formato horizontal 1200×630 — el que usan WhatsApp/Facebook/X para la
// vista previa grande de un link. Las versiones anteriores eran verticales
// (1080×1600+) y en la vista previa se veía solo un pedazo del medio.
//
// Se dibujan como SVG a mano y las rasteriza resvg (ver generate-og.js,
// generate-partido-og.js y netlify/functions/partido-og.js), igual que antes:
// resvg necesita las fuentes como archivos (ver scripts/fetch-font.js).
const { escapeXml } = require('./og-card-tree');

const W = 1200, H = 630;
const C = {
  bg: '#050c08', card: '#0c1a12', card2: '#11241a', line: 'rgba(186,240,210,0.14)',
  text: '#eef6f1', muted: '#a3bbad', dim: '#6f8a7c',
  green: '#34d17b', gold: '#f3c24f', win: '#8fe03a', draw: '#ffc83d', loss: '#ff5f5f',
  goals: '#ff9a1f', assists: '#8fe03a', ga: '#c084fc', vallas: '#7cc0ff',
};
const DISPLAY = 'Barlow Condensed';
const SANS = 'Inter';

const x = escapeXml;
function t(xp, yp, str, { size = 20, weight = 700, fill = C.text, family = SANS, anchor = 'start', ls = 0, upper = false } = {}) {
  const s = upper ? String(str).toUpperCase() : String(str);
  return `<text x="${xp}" y="${yp}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="${anchor}"${ls ? ` letter-spacing="${ls}"` : ''}>${x(s)}</text>`;
}
// Ancho aproximado (sin medir la fuente): alcanza para decidir cortes/tamaños
function approxW(str, size, family = SANS, weight = 700) {
  const k = family === DISPLAY ? (weight >= 800 ? 0.47 : 0.44) : (weight >= 800 ? 0.6 : 0.56);
  return String(str).length * size * k;
}
function fitSize(str, maxW, size, min, family, weight) {
  let s = size;
  while (s > min && approxW(str, s, family, weight) > maxW) s -= 2;
  return s;
}
function ellipsize(str, maxW, size, family, weight) {
  let s = String(str);
  if (approxW(s, size, family, weight) <= maxW) return s;
  while (s.length > 3 && approxW(s + '…', size, family, weight) > maxW) s = s.slice(0, -1);
  return s.trimEnd() + '…';
}
const rect = (xp, yp, w, h, rx, fill, stroke) => `<rect x="${xp}" y="${yp}" width="${w}" height="${h}" rx="${rx}" fill="${fill}"${stroke ? ` stroke="${stroke}" stroke-width="1.5"` : ''}/>`;
const pill = (xp, yp, label, { fill, color, size = 15, padX = 14, h = 32 } = {}) => {
  const w = Math.round(approxW(label, size, SANS, 800) + padX * 2);
  return { w, svg: rect(xp, yp, w, h, h / 2, fill) + t(xp + w / 2, yp + h / 2 + size * 0.36, label, { size, weight: 800, fill: color, anchor: 'middle', ls: 1, upper: true }) };
};

function background(id) {
  return `<defs>
    <radialGradient id="${id}g1" cx="0.12" cy="0" r="0.9"><stop offset="0" stop-color="#173022"/><stop offset="1" stop-color="${C.bg}"/></radialGradient>
    <radialGradient id="${id}g2" cx="1" cy="1" r="0.7"><stop offset="0" stop-color="#0f2a1b" stop-opacity="0.9"/><stop offset="1" stop-color="${C.bg}" stop-opacity="0"/></radialGradient>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#${id}g1)"/>
  <rect width="${W}" height="${H}" fill="url(#${id}g2)"/>
  <g stroke="#c8ffe0" stroke-opacity="0.05" stroke-width="2" fill="none">
    <circle cx="${W - 150}" cy="${H / 2}" r="120"/><line x1="${W - 150}" y1="0" x2="${W - 150}" y2="${H}"/>
  </g>`;
}
function brand(logoDataUri, sub) {
  return `${logoDataUri ? `<image href="${logoDataUri}" x="48" y="38" width="44" height="44" preserveAspectRatio="xMidYMid meet"/>` : ''}
    ${t(104, 60, 'Club Santa Bárbara', { size: 24, weight: 800, family: DISPLAY, upper: true, ls: 0.5 })}
    ${t(104, 80, sub, { size: 14, weight: 700, fill: C.muted, upper: true, ls: 1.2 })}`;
}
function footer() {
  return t(W - 48, H - 30, 'club-santa-barbara.netlify.app', { size: 15, weight: 700, fill: C.dim, anchor: 'end' });
}
function circleImage(id, cx, cy, r, dataUri) {
  return `<defs><clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath></defs>
    <image href="${dataUri}" x="${cx - r}" y="${cy - r}" width="${r * 2}" height="${r * 2}" clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice"/>`;
}
const initialsOf = n => String(n || '').replace(/\(c\)/i, '').trim().split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase();

// ── Ficha de jugador ──────────────────────────────────────────────────────
function posGroup(pos) {
  const p = String(pos || '').toUpperCase();
  if (p === 'ARQ' || /arquero/i.test(pos)) return 'arq';
  if (/^(DF|LI|LD|DEF)/.test(p) || /defensor/i.test(pos)) return 'def';
  if (/^(DC|DEL|ED|EI)$/.test(p) || /delantero/i.test(pos)) return 'del';
  return 'med';
}
const POS_LABEL = { arq: 'Arquero', def: 'Defensor', med: 'Mediocampista', del: 'Delantero' };

function buildPlayerCardV3({ nombre, pos, posColor, goles, asist, pj, gmas, titulos, vallas, pg, pe, pp, hasA, hasB, logros, logoDataUri, photoDataUri }) {
  const g = posGroup(pos);
  const ring = posColor || C.green;
  const parts = [background('p'), brand(logoDataUri, 'Ficha de jugador')];

  // Categorías (arriba a la derecha)
  let px = W - 48;
  for (const [on, label] of [[hasB, 'Primera B'], [hasA, 'Primera A']]) {
    if (!on) continue;
    const p = pill(0, 44, label, { fill: 'rgba(52,209,123,0.14)', color: C.green, size: 14, h: 30 });
    px -= p.w;
    parts.push(pill(px, 44, label, { fill: 'rgba(52,209,123,0.14)', color: C.green, size: 14, h: 30 }).svg);
    px -= 10;
  }

  // Avatar
  const acx = 210, acy = 330, ar = 150;
  parts.push(`<circle cx="${acx}" cy="${acy}" r="${ar + 10}" fill="none" stroke="${ring}" stroke-opacity="0.35" stroke-width="2"/>`);
  if (photoDataUri) {
    parts.push(circleImage('pav', acx, acy, ar, photoDataUri));
    parts.push(`<circle cx="${acx}" cy="${acy}" r="${ar}" fill="none" stroke="${ring}" stroke-width="6"/>`);
  } else {
    parts.push(`<defs><radialGradient id="pavg" cx="0.3" cy="0.25" r="0.9"><stop offset="0" stop-color="${ring}" stop-opacity="0.45"/><stop offset="1" stop-color="#0b1a12"/></radialGradient></defs>`);
    parts.push(`<circle cx="${acx}" cy="${acy}" r="${ar}" fill="url(#pavg)" stroke="${ring}" stroke-width="6"/>`);
    parts.push(t(acx, acy + 38, initialsOf(nombre), { size: 112, weight: 800, family: DISPLAY, anchor: 'middle' }));
  }

  // Identidad
  const X = 420, RW = W - 48 - X;
  let y = 150;
  parts.push(t(X, y, POS_LABEL[g], { size: 24, weight: 800, family: DISPLAY, fill: C.gold, upper: true, ls: 2 }));
  const name = String(nombre || '').toUpperCase();
  let ns = fitSize(name, RW, 84, 52, DISPLAY, 800);
  const nameLines = [];
  if (approxW(name, ns, DISPLAY, 800) > RW && name.includes(' ')) {
    const w = name.split(' ');
    const half = Math.ceil(w.length / 2);
    nameLines.push(w.slice(0, half).join(' '), w.slice(half).join(' '));
    ns = Math.min(84, fitSize(nameLines.reduce((a, b) => a.length > b.length ? a : b), RW, 84, 52, DISPLAY, 800));
  } else nameLines.push(name);
  nameLines.forEach((ln, i) => parts.push(t(X, y + 8 + ns * 0.86 * (i + 1), ln, { size: ns, weight: 800, family: DISPLAY })));
  y += 8 + ns * 0.86 * nameLines.length + 16;

  // Logros (hasta 2) o títulos
  const chips = (logros || []).slice(0, 2).map(l => ({ label: `${l.pos}° ${l.text}`, color: l.color || C.gold }));
  if (titulos) chips.push({ label: `${titulos} título${titulos === 1 ? '' : 's'}`, color: C.gold });
  let cx = X;
  for (const ch of chips.slice(0, 3)) {
    const label = ellipsize(ch.label, 340, 15, SANS, 800);
    const w = Math.round(approxW(label, 15, SANS, 700) + 28);
    if (cx + w > W - 48) break;
    parts.push(rect(cx, y, w, 34, 17, `${ch.color}22`, `${ch.color}55`));
    parts.push(t(cx + 14, y + 23, label, { size: 15, weight: 700, fill: ch.color }));
    cx += w + 8;
  }
  if (chips.length) y += 34;

  // Números
  const four = (g === 'arq' || g === 'def')
    ? { k: 'Vallas inv.', v: vallas || 0, c: C.vallas }
    : { k: 'G + A', v: gmas != null ? gmas : (goles || 0) + (asist || 0), c: C.ga };
  const stats = [{ k: 'Partidos', v: pj || 0, c: C.text }, { k: 'Goles', v: goles || 0, c: C.goals }, { k: 'Asistencias', v: asist || 0, c: C.assists }, four];
  const sy = Math.max(y + 22, 352), gap = 12, bw = (RW - gap * 3) / 4, bh = 118;
  stats.forEach((s, i) => {
    const bx = X + i * (bw + gap);
    parts.push(rect(bx, sy, bw, bh, 18, C.card, C.line));
    parts.push(t(bx + 18, sy + 32, s.k, { size: 14, weight: 800, fill: C.muted, upper: true, ls: 1 }));
    parts.push(t(bx + 18, sy + 96, String(s.v), { size: 64, weight: 800, family: DISPLAY, fill: s.c }));
  });

  // Récord con él en cancha
  const tot = (pg || 0) + (pe || 0) + (pp || 0);
  if (tot > 0) {
    const ry = sy + bh + 24, rw = RW;
    const wG = rw * pg / tot, wE = rw * pe / tot, wP = rw - wG - wE;
    parts.push(`<defs><clipPath id="rbar"><rect x="${X}" y="${ry}" width="${rw}" height="12" rx="6"/></clipPath></defs>`);
    parts.push(`<g clip-path="url(#rbar)"><rect x="${X}" y="${ry}" width="${wG}" height="12" fill="${C.win}"/><rect x="${X + wG}" y="${ry}" width="${wE}" height="12" fill="${C.draw}"/><rect x="${X + wG + wE}" y="${ry}" width="${wP}" height="12" fill="${C.loss}"/></g>`);
    const pct = Math.round(pg / tot * 100);
    parts.push(`<text x="${X}" y="${ry + 44}" font-family="${SANS}" font-size="18" font-weight="700" fill="${C.muted}">Con él en cancha: <tspan fill="${C.win}" font-weight="800">${pg}G</tspan> <tspan fill="${C.draw}" font-weight="800">${pe}E</tspan> <tspan fill="${C.loss}" font-weight="800">${pp}P</tspan> · ${pct}% de victorias</text>`);
  }

  parts.push(footer());
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join('\n')}</svg>`;
}

// ── Ficha de partido ──────────────────────────────────────────────────────
const LADO = { DFI: 0, LI: 0, DFC: 1, DEF: 1, DFD: 2, LD: 2, MI: 0, EI: 0, ATI: 1, MCD: 1, MC: 2, MCO: 3, DC: 2, DEL: 2, ATD: 3, MD: 4, ED: 4 };
function crest(id, cx, cy, r, c) {
  const parts = [`<circle cx="${cx}" cy="${cy}" r="${r}" fill="#ffffff"/>`];
  if (c && c.dataUri) {
    parts.push(`<image href="${c.dataUri}" x="${cx - r * 0.78}" y="${cy - r * 0.78}" width="${r * 1.56}" height="${r * 1.56}" preserveAspectRatio="xMidYMid meet"/>`);
  } else {
    parts.push(`<circle cx="${cx}" cy="${cy}" r="${r}" fill="${(c && c.bg) || C.card2}"/>`);
    parts.push(t(cx, cy + r * 0.28, (c && c.initials) || '?', { size: r * 0.8, weight: 800, family: DISPLAY, fill: (c && c.color) || C.text, anchor: 'middle' }));
  }
  return parts.join('');
}
function shortName(n) {
  const p = String(n || '').replace(/\(c\)/i, '').trim().split(/\s+/);
  return p.length > 1 ? p[p.length - 1] : p[0];
}
function buildMatchCardV3(data) {
  const { torneoBadge, leftName, rightName, leftCrest, rightCrest, played, scoreText, fechaLabel, diaLabel, lugar, formacion, titulares, destacados, csbGoles, rivalGoles, clubLogoDataUri } = data;
  const parts = [background('m'), brand(clubLogoDataUri, torneoBadge || 'Partido')];
  const meta = [fechaLabel, diaLabel, lugar && lugar !== '—' ? lugar : ''].filter(Boolean).join('  ·  ');
  parts.push(t(W - 48, 66, ellipsize(meta, 640, 17, SANS, 700), { size: 17, weight: 700, fill: C.muted, anchor: 'end' }));

  const hasXI = (titulares || []).length >= 7;
  const L = 48, R = hasXI ? 760 : W - 48, mid = (L + R) / 2;
  const hayDestacados = !!((destacados && destacados.goles && destacados.goles.length) || (destacados && destacados.asist && destacados.asist.length));

  // Escudos + marcador (más centrado si abajo no va nada)
  const cy = hayDestacados ? 250 : 290, r = 74;
  const lx = L + 110, rx = R - 110;
  const isL = leftName === 'Santa Bárbara', isR = rightName === 'Santa Bárbara';
  parts.push(`<circle cx="${lx}" cy="${cy}" r="${r + 8}" fill="none" stroke="${isL ? C.green : 'rgba(255,255,255,0.18)'}" stroke-width="4"/>`);
  parts.push(crest('cl', lx, cy, r, leftCrest));
  parts.push(`<circle cx="${rx}" cy="${cy}" r="${r + 8}" fill="none" stroke="${isR ? C.green : 'rgba(255,255,255,0.18)'}" stroke-width="4"/>`);
  parts.push(crest('cr', rx, cy, r, rightCrest));
  const nm = n => ellipsize(String(n).toUpperCase(), 230, 26, DISPLAY, 800);
  parts.push(t(lx, cy + r + 46, nm(leftName), { size: 26, weight: 800, family: DISPLAY, anchor: 'middle', fill: isL ? C.text : '#d4ddd8' }));
  parts.push(t(rx, cy + r + 46, nm(rightName), { size: 26, weight: 800, family: DISPLAY, anchor: 'middle', fill: isR ? C.text : '#d4ddd8' }));

  let res = null;
  if (played && csbGoles != null && rivalGoles != null) res = csbGoles > rivalGoles ? 'G' : csbGoles < rivalGoles ? 'P' : 'E';
  const scoreColor = res === 'G' ? C.win : res === 'P' ? C.loss : res === 'E' ? C.draw : C.text;
  const sc = String(scoreText || 'VS').replace(/\s*\(pen\..*$/, '');
  const ss = fitSize(sc, 250, played ? 130 : 84, 56, DISPLAY, 800);
  parts.push(t(mid, cy + ss * 0.34, sc, { size: ss, weight: 800, family: DISPLAY, fill: scoreColor, anchor: 'middle' }));
  const tag = res === 'G' ? 'Victoria' : res === 'P' ? 'Derrota' : res === 'E' ? 'Empate' : played ? 'Final' : 'Próximo partido';
  const tagC = res === 'G' ? C.win : res === 'P' ? C.loss : res === 'E' ? C.draw : C.gold;
  const pen = /\(pen\.\s*([^)]+)\)/.exec(String(scoreText || ''));
  const tagLabel = pen ? `${tag} · pen. ${pen[1]}` : tag;
  const tp = pill(0, 0, tagLabel, { size: 15, h: 34 });
  parts.push(pill(mid - tp.w / 2, cy + 74, tagLabel, { fill: `${tagC}22`, color: tagC, size: 15, h: 34 }).svg);

  // Goles / asistencias
  const gl = (destacados && destacados.goles) || [], as = (destacados && destacados.asist) || [];
  const fmt = l => l.map(p => `${shortName(p.nombre)}${p.count > 1 ? ` (${p.count})` : ''}`).join(', ');
  let by = 474;
  const rowW = R - L;
  if (gl.length || as.length) {
    parts.push(rect(L, by, rowW, as.length && gl.length ? 104 : 60, 18, C.card, C.line));
    let ly = by + 38;
    if (gl.length) {
      parts.push(t(L + 22, ly, 'Goles', { size: 14, weight: 800, fill: C.goals, upper: true, ls: 1 }));
      parts.push(t(L + 130, ly, ellipsize(fmt(gl), rowW - 160, 19, SANS, 700), { size: 19, weight: 700 }));
      ly += 44;
    }
    if (as.length) {
      parts.push(t(L + 22, ly, 'Asist.', { size: 14, weight: 800, fill: C.assists, upper: true, ls: 1 }));
      parts.push(t(L + 130, ly, ellipsize(fmt(as), rowW - 160, 19, SANS, 700), { size: 19, weight: 700 }));
    }
  }

  // El 11 (si está cargado)
  if (hasXI) {
    const PX = 800, PY = 108, PW = W - 48 - PX, PH = H - 48 - PY - 26;
    parts.push(`<defs><linearGradient id="pitchg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14502f"/><stop offset="1" stop-color="#0f3a22"/></linearGradient></defs>`);
    parts.push(rect(PX, PY, PW, PH, 20, 'url(#pitchg)', 'rgba(186,240,210,0.2)'));
    parts.push(`<g stroke="#e9fff1" stroke-opacity="0.22" stroke-width="2" fill="none"><line x1="${PX}" y1="${PY + PH / 2}" x2="${PX + PW}" y2="${PY + PH / 2}"/><circle cx="${PX + PW / 2}" cy="${PY + PH / 2}" r="40"/><rect x="${PX + PW / 2 - 80}" y="${PY + PH - 64}" width="160" height="64"/><rect x="${PX + PW / 2 - 80}" y="${PY}" width="160" height="64"/></g>`);
    const P = j => String(j.pos || '').toUpperCase().trim();
    const isArq = j => P(j) === 'ARQ', isDef = j => /^(DF|LD|LI|DEF)/.test(P(j)), isAtk = j => /^(DC|DEL|ED|EI|ATI|ATD)$/.test(P(j));
    const lr = a => a.sort((p, q) => (LADO[P(p)] ?? 2) - (LADO[P(q)] ?? 2));
    const xi = titulares.slice(0, 11);
    const lines = [lr(xi.filter(isAtk)), lr(xi.filter(j => !isArq(j) && !isDef(j) && !isAtk(j))), lr(xi.filter(isDef)), xi.filter(isArq)].filter(l => l.length);
    const top = PY + 54, bottom = PY + PH - 46;
    lines.forEach((ln, i) => {
      const yy = lines.length === 1 ? (top + bottom) / 2 : top + (bottom - top) * i / (lines.length - 1);
      ln.forEach((j, k) => {
        const xx = PX + PW * (k + 1) / (ln.length + 1);
        const goals = j.goles || 0;
        parts.push(`<circle cx="${xx}" cy="${yy}" r="20" fill="${isArq(j) ? C.gold : '#ffffff'}"/>`);
        parts.push(t(xx, yy + 6, initialsOf(j.nombre), { size: 15, weight: 800, fill: '#03190c', anchor: 'middle' }));
        const label = ellipsize(shortName(j.nombre), PW / (ln.length + 0.4), 13, SANS, 800);
        parts.push(t(xx, yy + 40, label, { size: 13, weight: 800, anchor: 'middle' }));
        if (goals) parts.push(`<circle cx="${xx + 17}" cy="${yy - 16}" r="9" fill="${C.goals}"/>` + t(xx + 17, yy - 12, String(goals), { size: 12, weight: 800, fill: '#2a1400', anchor: 'middle' }));
      });
    });
    parts.push(t(PX + PW / 2, PY + PH + 22, `${played ? 'Titulares' : 'El 11 probable'}${formacion && formacion !== '?' ? ' · ' + formacion : ''}`, { size: 14, weight: 800, fill: C.muted, anchor: 'middle', upper: true, ls: 1 }));
  } else {
    parts.push(footer());
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${parts.join('\n')}</svg>`;
}

module.exports = { buildPlayerCardV3, buildMatchCardV3, OG_W: W, OG_H: H };
