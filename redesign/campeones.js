/* Campeones de AIFA — palmarés de todas las divisiones y copas.
 *
 * Fuente: Anuario de AIFA (aifa.ar/anuario/torneos-antiguos, 2009–2024),
 * placa oficial de la Copa Challenger y tablas finales 2025–2026.
 * Para sumar un campeón nuevo, agregá una fila en LIGA o COPAS.
 *
 * API (window.csbCampeones):
 *   famKey(nombre)        → clave del club (agrupa "SITAS A/B/C", "Regatas
 *                           Avellaneda/Regatas A", "Univ. de La Plata", etc.)
 *   titulosDe(rival)      → títulos del club de ese rival
 *   resumenHtml(rival)    → tarjeta para el Historial vs Clubes
 *   chipHtml(rival)       → chip "🏆 N títulos en AIFA"
 *   open()                → abre la sección "Campeones AIFA" (#campeones)
 */
(function () {
  'use strict';

  // y: año · t: torneo · d: división · c: campeón · s: subcampeón
  const LIGA = [
    // 2009–2011: Primera "A" y "B"
    { y: 2009, t: 'Apertura', d: 'A', c: 'Savio', s: 'Macabi' },
    { y: 2009, t: 'Apertura', d: 'B', c: "Harrod's", s: 'Centro Asturiano' },
    { y: 2009, t: 'Clausura', d: 'A', c: 'Regatas Avellaneda', s: 'Náutico Hacoaj' },
    { y: 2009, t: 'Clausura', d: 'B', c: 'GEBA', s: 'El Retiro' },
    { y: 2010, t: 'Apertura', d: 'A', c: 'Savio', s: 'Náutico Hacoaj' },
    { y: 2010, t: 'Apertura', d: 'B', c: 'UBA', s: 'Polonia F.C.' },
    { y: 2010, t: 'Clausura', d: 'A', c: 'Náutico Hacoaj', s: 'Regatas Avellaneda' },
    { y: 2010, t: 'Clausura', d: 'B', c: 'Centro Asturiano', s: 'Siamec' },
    { y: 2011, t: 'Apertura', d: 'A', c: 'GEBA', s: 'Macabi' },
    { y: 2011, t: 'Apertura', d: 'B', c: 'Vicente López', s: 'Hebraica' },
    { y: 2011, t: 'Clausura', d: 'A', c: 'SITAS', s: 'Macabi' },
    { y: 2011, t: 'Clausura', d: 'B', c: 'Nueva Unión', s: 'Banco Ciudad' },
    { y: 2012, t: 'Apertura', d: 'A', c: 'Nueva Unión', s: 'GEBA' },
    { y: 2012, t: 'Apertura', d: 'B', c: 'Italiano', s: 'CUBA' },
    { y: 2012, t: 'Anual', d: 'A', c: 'SITAS', s: 'Nueva Unión', nota: 'Zona Campeonato' },
    { y: 2012, t: 'Anual', d: 'B', c: 'Mitre "A"', s: 'Trovador', nota: 'Zona Campeonato' },
    { y: 2013, t: 'Apertura', d: 'A', c: 'SITAS', s: 'Macabi' },
    { y: 2013, t: 'Apertura', d: 'B', c: 'UNLAM', s: 'SITAS "C"' },
    { y: 2013, t: 'Clausura', d: 'A', c: 'SITAS', s: 'GEBA' },
    { y: 2013, t: 'Clausura', d: 'B', c: 'Def. de Hurlingham', s: "Harrod's" },
    { y: 2013, t: 'Anual', d: 'B', c: 'Centro Asturiano', s: 'AFALP', nota: 'Zona Campeonato' },
    { y: 2014, t: 'Apertura', d: 'A', c: 'GEBA', s: 'Regatas Avellaneda' },
    { y: 2014, t: 'Apertura', d: 'B', c: 'San Fernando', s: null },
    { y: 2014, t: 'Apertura', d: 'C', c: 'Club Irlandés', s: null },
    { y: 2014, t: 'Clausura', d: 'A', c: 'SITAS', s: 'Regatas Avellaneda' },
    { y: 2014, t: 'Clausura', d: 'B', c: 'AFALP', s: 'Club Irlandés' },
    { y: 2014, t: 'Clausura', d: 'C', c: 'Banco Ciudad "B"', s: null },
    { y: 2015, t: 'Apertura', d: 'A', c: 'GEBA', s: 'UBA' },
    { y: 2015, t: 'Apertura', d: 'B', c: 'Roma', s: 'Italiano' },
    { y: 2015, t: 'Apertura', d: 'C', c: 'Univ. de La Plata', s: 'Once Corazones' },
    { y: 2015, t: 'Clausura', d: 'A', c: 'SITAS', s: 'Banco Ciudad' },
    { y: 2015, t: 'Clausura', d: 'B', c: 'Libertador "A"', s: 'AFALP' },
    { y: 2015, t: 'Clausura', d: 'C', c: 'Mitre "B"', s: 'CISSAB' },
    { y: 2016, t: 'Apertura', d: 'A', c: 'UBA', s: 'Macabi' },
    { y: 2016, t: 'Apertura', d: 'B', c: 'Univ. de La Plata', s: 'Savio' },
    { y: 2016, t: 'Apertura', d: 'C', c: 'Libertador "B"', s: 'Centro Galicia' },
    { y: 2016, t: 'Clausura', d: 'A', c: 'UBA', s: 'SITAS "A"' },
    { y: 2016, t: 'Clausura', d: 'B', c: 'Univ. de La Plata', s: 'Libertador "B"' },
    { y: 2016, t: 'Clausura', d: 'C', c: 'Mitre "A"', s: 'CISSAB' },
    { y: 2017, t: 'Apertura', d: 'A', c: 'UBA', s: 'SITAS "A"' },
    { y: 2017, t: 'Apertura', d: 'B', c: 'VILO', s: 'Galicia Blanco' },
    { y: 2017, t: 'Apertura', d: 'C', c: 'Trovador', s: 'Santa Bárbara' },
    { y: 2017, t: 'Apertura', d: 'D', c: 'Santa Alicia', s: 'Melmac' },
    { y: 2017, t: 'Clausura', d: 'A', c: 'SITAS', s: 'Macabi' },
    { y: 2017, t: 'Clausura', d: 'B', c: "Harrod's", s: 'Univ. de La Plata' },
    { y: 2017, t: 'Clausura', d: 'C', c: 'Melmac', s: 'Santa Alicia' },
    { y: 2017, t: 'Clausura', d: 'D', c: 'San Fernando', s: 'Ingeniería' },
    { y: 2018, t: 'Apertura', d: 'A', c: 'GEBA', s: 'Regatas Avellaneda' },
    { y: 2018, t: 'Apertura', d: 'B', c: 'UNLAM', s: 'Santa Alicia' },
    { y: 2018, t: 'Apertura', d: 'C', c: 'Nordelta', s: 'Mitre "B"' },
    { y: 2018, t: 'Apertura', d: 'D', c: 'Sholem', s: 'Nordelta Sub 21' },
    { y: 2018, t: 'Clausura', d: 'A', c: 'SITAS', s: 'GEBA' },
    { y: 2018, t: 'Clausura', d: 'B', c: 'Trovador', s: 'Def. de Hurlingham' },
    { y: 2018, t: 'Clausura', d: 'C', c: 'Sholem', s: 'Arquitectura "A"' },
    { y: 2018, t: 'Clausura', d: 'D', c: 'El Chasqui', s: 'Banco Nación' },
    { y: 2019, t: 'Apertura', d: 'A', c: 'SITAS', s: 'Macabi' },
    { y: 2019, t: 'Apertura', d: 'B', c: 'Santa Bárbara', s: 'AFALP' },
    { y: 2019, t: 'Apertura', d: 'C', c: 'El Chasqui', s: 'Italiano "C"' },
    { y: 2019, t: 'Apertura', d: 'D', c: 'La Negra', s: 'Porteño A.C.' },
    { y: 2019, t: 'Clausura', d: 'A', c: 'SITAS', s: 'GEBA' },
    { y: 2019, t: 'Clausura', d: 'B', c: 'Melmac', s: 'CISSAB' },
    { y: 2019, t: 'Clausura', d: 'C', c: 'La Negra', s: 'Italiano "B"' },
    { y: 2019, t: 'Clausura', d: 'D', c: 'Acassuso', s: 'Viajantes' },
    // 2020: sin actividad (pandemia). 2021: torneo anual.
    { y: 2021, t: 'Anual', d: 'A', c: 'UBA', s: 'AFALP "A"' },
    { y: 2021, t: 'Anual', d: 'B', c: "Harrod's", s: 'Nordelta' },
    { y: 2021, t: 'Anual', d: 'C', c: 'El Porteño', s: 'Galicia Celeste' },
    { y: 2021, t: 'Anual', d: 'D', c: 'Zafados', s: 'Benavídez Ranch Sport' },
    { y: 2021, t: 'Anual', d: 'E', c: 'VILO', s: 'Nordelta' },
    { y: 2022, t: 'Apertura', d: 'A', c: 'GEBA', s: 'UBA' },
    { y: 2022, t: 'Apertura', d: 'B', c: 'Italiano "A"', s: 'Galicia Blanco' },
    { y: 2022, t: 'Apertura', d: 'C', c: 'Benavídez Ranch Sport', s: 'Ingeniería' },
    { y: 2022, t: 'Apertura', d: 'D', c: 'Los Molinos', s: 'Banco Provincia' },
    { y: 2022, t: 'Apertura', d: 'E', c: 'CPCECABA', s: 'VILO' },
    { y: 2022, t: 'Clausura', d: 'A', c: 'Macabi', s: 'AFALP "A"' },
    { y: 2022, t: 'Clausura', d: 'B', c: 'SITAS "B"', s: 'UNLAM' },
    { y: 2022, t: 'Clausura', d: 'C', c: 'Los Molinos', s: 'Zafados' },
    { y: 2022, t: 'Clausura', d: 'D', c: 'Náutico Hacoaj', s: 'Escobar F.C.' },
    { y: 2022, t: 'Clausura', d: 'E', c: 'Ingeniería', s: 'VILO' },
    { y: 2023, t: 'Apertura', d: 'A', c: 'Macabi', s: 'VILO' },
    { y: 2023, t: 'Apertura', d: 'B', c: 'Nordelta', s: 'La Negra' },
    { y: 2023, t: 'Apertura', d: 'C', c: 'Escobar F.C.', s: 'Academia Tocalli' },
    { y: 2023, t: 'Apertura', d: 'D', c: 'Regatas "B"', s: 'Playfútbol' },
    { y: 2023, t: 'Apertura', d: 'E', c: 'VILO', s: 'Nordelta' },
    { y: 2023, t: 'Clausura', d: 'A', c: 'UBA', s: 'VILO' },
    { y: 2023, t: 'Clausura', d: 'B', c: 'Los Molinos', s: 'PAC' },
    { y: 2023, t: 'Clausura', d: 'C', c: 'Sholem Rojo', s: 'SITAS "C"' },
    { y: 2023, t: 'Clausura', d: 'D', c: 'Roma', s: 'Hebraica' },
    { y: 2023, t: 'Clausura', d: 'E', c: 'SITAS', s: 'VILO' },
    { y: 2024, t: 'Apertura', d: 'A', c: 'Regatas "A"', s: 'La Negra' },
    { y: 2024, t: 'Apertura', d: 'B', c: 'Nordelta "A"', s: 'Italiano "A"' },
    { y: 2024, t: 'Apertura', d: 'C', c: 'Roma', s: 'La Salle' },
    { y: 2024, t: 'Apertura', d: 'D', c: 'Santa Bárbara', s: 'Liniers F.C.' },
    { y: 2024, t: 'Apertura', d: 'E', c: 'A.C. Ruta 28', s: 'Piquense F.C.' },
    { y: 2024, t: 'Apertura', d: 'F', c: 'SITAS', s: 'Escobar F.C.' },
    { y: 2024, t: 'Apertura', d: 'G', c: 'Trovador', s: 'Once Corazones' },
    { y: 2024, t: 'Clausura', d: 'A', c: 'La Negra', s: 'UBA' },
    { y: 2024, t: 'Clausura', d: 'B', c: 'Univ. de La Plata', s: 'Arquitectura "A"' },
    { y: 2024, t: 'Clausura', d: 'C', c: 'Hebraica', s: 'Regatas "B"' },
    { y: 2024, t: 'Clausura', d: 'D', c: 'Sholem Blanco', s: 'Cataluña' },
    { y: 2024, t: 'Clausura', d: 'E', c: 'Sportivo Avellaneda "A"', s: 'La Negra "B"' },
    { y: 2024, t: 'Clausura', d: 'F', c: 'SITAS', s: null },
    { y: 2024, t: 'Clausura', d: 'G', c: 'Macabi', s: 'Caza y Pesca' },
    // 2025: el anuario solo registra la Primera A (Regatas ganó los dos).
    { y: 2025, t: 'Apertura', d: 'A', c: 'Regatas "A"', s: null },
    { y: 2025, t: 'Clausura', d: 'A', c: 'Regatas "A"', s: null },
    // 2026: tablas finales.
    { y: 2026, t: 'Apertura', d: 'A', c: 'Regatas "A"', s: 'Santa Bárbara' },
    { y: 2026, t: 'Apertura', d: 'B', c: 'GEBA Azul', s: 'UNLAM' },
    { y: 2026, t: 'Clausura', d: 'A', c: 'Santa Bárbara', s: 'UBA' },
    { y: 2026, t: 'Clausura', d: 'B', c: 'PAC', s: 'CISSAB' },
    { y: 2026, t: 'Clausura', d: 'C', c: 'Hurlingham Azul', s: 'Sholem' },
    { y: 2026, t: 'Clausura', d: 'D', c: 'SB5 Sports', s: 'Roma' },
  ];

  // Copas. f: la final / cómo se definió.
  const COPAS = [
    { y: 2019, t: 'Supercopa', c: 'Santa Alicia', f: 'Santa Alicia vs SITAS "A"' },
    { y: 2021, t: 'Supercopa', c: 'GEBA', f: 'GEBA vs CISSAB' },
    { y: 2022, t: 'Supercopa', c: 'AFALP "A"', f: 'Santa Alicia vs AFALP "A"' },
    { y: 2023, t: 'Supercopa', c: 'UBA', f: 'UBA vs AFALP "A"' },
    { y: 2024, t: 'Supercopa', c: 'Regatas "A"', f: 'Regatas "A" vs La Negra' },
    { y: 2025, t: 'Supercopa', c: 'La Negra', f: 'Regatas "A" vs La Negra' },
    { y: 2022, t: 'Recopa', c: 'SITAS "A"', f: 'GEBA vs SITAS "A"' },
    { y: 2023, t: 'Recopa', c: 'Regatas "A"', f: 'Regatas "A" vs Trovador' },
    { y: 2024, t: 'Recopa', c: "Harrod's", f: "Santa Bárbara vs Harrod's" },
    { y: 2022, t: 'Copa Eduardo Ravano', c: 'AFALP "A"', f: 'AFALP vs SITAS' },
    { y: 2023, t: 'Copa Eduardo Ravano', c: 'Regatas "A"', f: 'UBA vs Regatas "A"' },
    { y: 2024, t: 'Copa Eduardo Ravano', c: 'Regatas "A"', f: "Regatas \"A\" vs Harrod's" },
  ];

  // La Challenger vive en index.html (CHALLENGER_CAMPEONES) — se toma de ahí
  // para no tener dos listas.
  function challenger() {
    let base = [];
    try { base = new Function('return typeof CHALLENGER_CAMPEONES !== "undefined" ? CHALLENGER_CAMPEONES : []')(); } catch (e) {}
    return base.filter(x => x.club).map(x => ({ y: x.anio, t: 'Copa Challenger', c: x.club, f: x.via }));
  }

  const norm = v => String(v || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  // Club "madre" de cada equipo, para juntar todos sus títulos.
  const ALIAS = [
    [/^REGATAS/, 'REGATAS'], [/LA PLATA/, 'LA PLATA'], [/^(UNLAM|U\.?N\.?L\.?A\.?M|ULAM)|LA MATANZA/, 'LA MATANZA'],
    [/TROVADOR/, 'TROVADOR'], [/ASTURIANO/, 'ASTURIANO'], [/^SHOLEM/, 'SHOLEM'], [/HURLING/, 'DEF. HURLINGHAM'],
    [/^GEBA/, 'GEBA'], [/^S\.?I\.?T\.?A\.?S/, 'SITAS'], [/^BANCO CIUDAD|^BCO\.? CIUDAD/, 'BANCO CIUDAD'],
    [/^MITRE/, 'MITRE'], [/^LIBERTADOR/, 'LIBERTADOR'], [/^ITALIANO/, 'ITALIANO'], [/^NORDELTA/, 'NORDELTA'],
    [/^LA ?NEGRA/, 'LA NEGRA'], [/TOCALLI/, 'TOCALLI'], [/^LA ?SALLE/, 'LASALLE'], [/(ONCE|11) CORAZONES/, 'ONCE CORAZONES'],
    [/^ARQUITECTURA/, 'ARQUITECTURA'], [/^AFALP/, 'AFALP'], [/^MACABI/, 'MACABI'], [/^MELMAC/, 'MELMAC'],
    [/HARROD/, 'HARRODS'], [/^SANTA BARBARA/, 'SANTA BARBARA'], [/^(F\.?C\.? )?ROMA/, 'ROMA'], [/^NAUTICO HACOAJ/, 'NAUTICO HACOAJ'],
    [/^P\.?A\.?C\.?$/, 'PAC'], [/^ESCOBAR/, 'ESCOBAR'], [/^LOS MOLINOS/, 'LOS MOLINOS'], [/^SANTA ALICIA/, 'SANTA ALICIA'],
    [/^EL CHASQUI/, 'EL CHASQUI'], [/^SAVIO/, 'SAVIO'], [/^NUEVA UNION/, 'NUEVA UNION'], [/^HEBRAICA/, 'HEBRAICA'],
    [/^INGENIERIA|^F\.? ?INGENIERIA/, 'INGENIERIA'], [/^BENAVIDEZ/, 'BENAVIDEZ RANCH SPORT'], [/^ZAFADOS/, 'ZAFADOS'],
    [/^VILO/, 'VILO'], [/^UBA$/, 'UBA'], [/^CISSAB/, 'CISSAB'], [/^SAN FERNANDO/, 'SAN FERNANDO'],
  ];
  // Nombre para mostrar de cada club (sin "A"/"B" ni colores de equipo)
  const NOMBRE = { GEBA: 'GEBA', SHOLEM: 'Sholem', REGATAS: 'Regatas', 'LA PLATA': 'Univ. de La Plata', 'LA MATANZA': 'UNLAM',
    'DEF. HURLINGHAM': 'Def. de Hurlingham', 'SANTA BARBARA': 'Santa Bárbara', SITAS: 'SITAS', ITALIANO: 'Italiano', NORDELTA: 'Nordelta',
    'LA NEGRA': 'La Negra', ASTURIANO: 'Centro Asturiano', TROVADOR: 'Trovador', MITRE: 'Mitre', LIBERTADOR: 'Libertador',
    'BANCO CIUDAD': 'Banco Ciudad', AFALP: 'AFALP', ARQUITECTURA: 'Arquitectura', HARRODS: "Harrod's", ROMA: 'Roma', ESCOBAR: 'Escobar F.C.' };
  function famKey(n) {
    const s = norm(n).replace(/["'“”¨Ä]/g, '').replace(/\s+/g, ' ').trim();
    for (const [re, k] of ALIAS) if (re.test(s)) return k;
    return s.replace(/\s+(A|B|C|D)$/, '');
  }
  // Nombre tal como lo usa la página (Historial vs Clubes): "HARRODS" y no
  // "Harrod's", "REGATAS" y no "Regatas Avellaneda", "SITAS B", etc. Si el
  // club no está en la página, queda el nombre del anuario.
  let _pageNames = null, _pageAt = 0;
  function pageNames() {
    if (!_pageNames || Date.now() - _pageAt > 30000) {
      let list = [];
      try { list = (window._csbRivales && window._csbRivales()) || []; } catch (e) {}
      const m = new Map();
      for (const r of list) {
        const n = String(r.rival || '').trim(); if (!n) continue;
        const k = famKey(n);
        if (!m.has(k)) m.set(k, new Set());
        m.get(k).add(n);
      }
      if (m.size) { _pageNames = m; _pageAt = Date.now(); } else return new Map();
    }
    return _pageNames;
  }
  const plain = v => norm(v).replace(/[“”"¨Ä]/g, '').replace(/'/g, '').replace(/\s+/g, ' ').trim();
  function nombre(c) {
    const k = famKey(c);
    if (k === 'SANTA BARBARA') return 'SANTA BÁRBARA';
    const set = pageNames().get(k);
    if (!set || !set.size) return NOMBRE[k] ? NOMBRE[k].toUpperCase() : plain(c);
    const names = [...set];
    const p = plain(c);
    const exact = names.find(n => plain(n) === p);
    if (exact) return exact;
    const base = names.find(n => famKey(n) === plain(n)) || names.sort((a, b) => a.length - b.length)[0];
    const letra = (p.match(/\s([B-D])$/) || [])[1];
    if (letra) return names.find(n => plain(n) === plain(base) + ' ' + letra) || base + ' ' + letra;
    return base;
  }
  const esc = v => String(v ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const DIV_ORD = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const COPA_ORD = ['Supercopa', 'Copa Challenger', 'Recopa', 'Copa Eduardo Ravano'];
  // Importancia de cada título (para ordenar clubes y categorías)
  const JERARQUIA = ['Primera A', 'Supercopa', 'Copa Challenger', 'Recopa', 'Copa Eduardo Ravano',
    'Primera B', 'Primera C', 'Primera D', 'Primera E', 'Primera F', 'Primera G'];
  const rankCat = c => { const i = JERARQUIA.indexOf(c); return i < 0 ? 99 : i; };

  function todos() {
    return [
      ...LIGA.map(x => ({ ...x, tipo: 'liga', cat: 'Primera ' + x.d })),
      ...challenger().map(x => ({ ...x, tipo: 'copa', cat: x.t })),
      ...COPAS.map(x => ({ ...x, tipo: 'copa', cat: x.t })),
    ];
  }
  function titulosDe(rival) {
    const k = famKey(rival);
    return todos().filter(x => famKey(x.c) === k).sort((a, b) => b.y - a.y);
  }
  function porClub() {
    const m = new Map();
    // del más reciente al más viejo: el club se muestra con su nombre actual
    for (const x of todos().sort((a, b) => b.y - a.y)) {
      const k = famKey(x.c);
      if (!m.has(k)) m.set(k, { k, nombre: nombre(k), tot: 0, liga: 0, copa: 0, cats: {} });
      const r = m.get(k);
      r.tot++; r[x.tipo]++; r.cats[x.cat] = (r.cats[x.cat] || 0) + 1;
    }
    // Primero el total de títulos; entre clubes con el mismo total, desempata
    // la jerarquía (criterio del club): Primera A, Supercopa, Challenger,
    // Recopa, Copa Eduardo Ravano y recién ahí Primera B, C, D…
    return [...m.values()].sort((a, b) => {
      if (b.tot !== a.tot) return b.tot - a.tot;
      for (const c of JERARQUIA) { const d = (b.cats[c] || 0) - (a.cats[c] || 0); if (d) return d; }
      return a.nombre.localeCompare(b.nombre);
    });
  }
  const catsTxt = cats => Object.entries(cats).sort((a, b) => rankCat(a[0]) - rankCat(b[0])).map(([c, n]) => `${c}${n > 1 ? ' ×' + n : ''}`).join(' · ');

  // ── Historial vs Clubes ──
  function chipHtml(rival) {
    const t = titulosDe(rival);
    if (!t.length) return '';
    return `<button class="cmp-chip" onclick="csbCampeones.ficha('${esc(rival).replace(/'/g, "\\'")}')">🏆 ${t.length} título${t.length === 1 ? '' : 's'} en AIFA</button>`;
  }
  function resumenHtml(rival) {
    const t = titulosDe(rival);
    const k = famKey(rival);
    if (!t.length) return `<div class="v3-card cmp-card"><div class="hdx-card-h">Títulos en AIFA</div><div class="cmp-none">Sin títulos registrados en AIFA desde 2009.</div></div>`;
    const cats = {};
    t.forEach(x => { (cats[x.cat] = cats[x.cat] || []).push(x); });
    const order = Object.keys(cats).sort((a, b) => rankCat(a) - rankCat(b));
    return `<div class="v3-card cmp-card"><div class="hdx-card-h">Títulos en AIFA <small>${t.length} desde 2009</small></div>
      ${order.map(c => `<div class="cmp-cat"><span>${esc(c)}</span><b>${cats[c].length}</b>
        <small>${cats[c].map(x => (x.t === 'Anual' || x.tipo === 'copa' ? '' : x.t.slice(0, 3) + '. ') + x.y).join(' · ')}</small></div>`).join('')}
      <button class="cmp-more" onclick="csbCampeones.ficha('${esc(rival).replace(/'/g, "\\'")}')">Ver ficha de títulos →</button></div>`;
  }

  // ── Ficha de títulos de un club (ventanita) ──
  const catOrder = (a, b) => rankCat(a) - rankCat(b);
  function ficha(rival) {
    const k = famKey(rival);
    const t = titulosDe(rival);
    const cats = {};
    t.forEach(x => { (cats[x.cat] = cats[x.cat] || []).push(x); });
    const liga = t.filter(x => x.tipo === 'liga').length;
    const subs = LIGA.filter(x => x.s && famKey(x.s) === k).length;
    let crest = '';
    try { crest = window._rivalAvatarHtml ? window._rivalAvatarHtml(nombre(rival)) : ''; } catch (e) {}
    closeFicha();
    const ov = document.createElement('div');
    ov.className = 'cmp-ficha-ov'; ov.id = 'cmp-ficha';
    ov.innerHTML = `<div class="cmp-ficha" role="dialog" aria-label="Títulos de ${esc(nombre(rival))}">
      <button class="cmp-ficha-x" data-fx aria-label="Cerrar">×</button>
      <div class="cmp-ficha-h">${crest ? `<span class="cmp-ficha-crest">${crest}</span>` : ''}<div><span>Títulos en AIFA</span><h3>${esc(nombre(rival))}</h3></div></div>
      <div class="cmp-ficha-k"><div><b>${t.length}</b><span>Títulos</span></div><div><b>${liga}</b><span>De liga</span></div><div><b>${t.length - liga}</b><span>Copas</span></div><div><b>${subs}</b><span>Subcampeón</span></div></div>
      <div class="cmp-ficha-list">${t.length ? Object.keys(cats).sort(catOrder).map(c => `<div class="cmp-ficha-cat"><div><b>${esc(c)}</b><i>${cats[c].length}</i></div>
        <p>${cats[c].map(x => `<span>${x.tipo === 'liga' && x.t !== 'Anual' ? esc(x.t) + ' ' : ''}${x.y}${nombre(x.c) !== nombre(rival) ? ` <em>${esc(nombre(x.c))}</em>` : ''}</span>`).join('')}</p></div>`).join('') : '<div class="cmp-none">Sin títulos registrados en AIFA desde 2009.</div>'}</div>
      <button class="cmp-ficha-go" data-fgo>Ver la lista de todos los campeones →</button></div>`;
    ov.addEventListener('click', e => {
      if (e.target === ov || e.target.closest('[data-fx]')) return closeFicha();
      if (e.target.closest('[data-fgo]')) { closeFicha(); open(rival); }
    });
    document.body.appendChild(ov);
  }
  function closeFicha() { document.getElementById('cmp-ficha')?.remove(); }

  // ── Sección "Campeones AIFA" ──
  const st = { tab: 'cat', div: 'A', q: '' };
  function root() {
    let el = document.getElementById('cmp');
    if (!el) { el = document.createElement('div'); el.id = 'cmp'; el.className = 'cmp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Campeones AIFA'); document.body.appendChild(el); }
    return el;
  }
  function tabCat() {
    const divs = DIV_ORD.filter(d => LIGA.some(x => x.d === d));
    const rows = LIGA.filter(x => x.d === st.div).sort((a, b) => b.y - a.y || (a.t < b.t ? 1 : -1));
    const years = [...new Set(rows.map(r => r.y))];
    return `<div class="cmp-seg">${divs.map(d => `<button class="${d === st.div ? 'on' : ''}" data-div="${d}">Primera ${d}</button>`).join('')}</div>
      <div class="cmp-years">${years.map(y => `<div class="cmp-year"><span class="cmp-y">${y}</span><div>${rows.filter(r => r.y === y).map(r => `
        <div class="cmp-row${famKey(r.c) === 'SANTA BARBARA' ? ' csb' : ''}"><span class="cmp-t">${esc(r.t)}${r.nota ? ` <em>${esc(r.nota)}</em>` : ''}</span>
          <b>🏆 ${esc(nombre(r.c))}</b>${r.s ? `<small>Sub: ${esc(nombre(r.s))}</small>` : ''}</div>`).join('')}</div></div>`).join('')}</div>`;
  }
  function tabCopas() {
    const all = [...challenger(), ...COPAS];
    return COPA_ORD.map(c => {
      const rows = all.filter(x => x.t === c).sort((a, b) => b.y - a.y);
      if (!rows.length) return '';
      return `<section class="cmp-copa"><h3>${esc(c)}</h3>${rows.map(r => `<div class="cmp-row${famKey(r.c) === 'SANTA BARBARA' ? ' csb' : ''}"><span class="cmp-t">${r.y}</span><b>🏆 ${esc(nombre(r.c))}</b>${r.f ? `<small>${esc(r.f)}</small>` : ''}</div>`).join('')}</section>`;
    }).join('');
  }
  function tabClubes() {
    const q = norm(st.q);
    const list = porClub().filter(r => !q || norm(r.nombre).includes(q) || r.k.includes(q));
    return `<label class="cmp-search"><input type="search" placeholder="Buscar club…" value="${esc(st.q)}" data-q></label>
      <div class="cmp-rank">${list.map((r, i) => `<details class="cmp-club${r.k === 'SANTA BARBARA' ? ' csb' : ''}"${st.open === r.k ? ' open' : ''} data-k="${esc(r.k)}">
        <summary><span class="cmp-pos">${i + 1}</span><span class="cmp-cn"><b>${esc(r.nombre)}</b><small>${esc(catsTxt(r.cats))}</small></span>
          <span class="cmp-n"><b>${r.tot}</b><small>${r.liga} liga · ${r.copa} copas</small></span></summary>
        <div class="cmp-club-list">${titulosDe(r.k).map(x => `<span><b>${x.y}</b> ${esc(x.tipo === 'liga' ? x.t + ' · ' + x.cat : x.t)}${nombre(x.c) !== r.nombre ? ` <em>(${esc(nombre(x.c))})</em>` : ''}</span>`).join('')}</div>
      </details>`).join('') || '<div class="cmp-none">No hay campeones con ese nombre.</div>'}</div>`;
  }
  function render() {
    const el = root();
    const y0 = el.querySelector('.cmp-body')?.scrollTop || 0;
    el.innerHTML = `<div class="cmp-top"><button class="cmp-x" aria-label="Volver" data-close>←</button>
        <div><span>AIFA · desde 2009</span><h2>Campeones</h2></div></div>
      <div class="cmp-tabs">${[['cat', 'Por categoría'], ['clubes', 'Títulos por club'], ['copas', 'Copas']].map(([k, l]) => `<button class="${st.tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
      <div class="cmp-body">${st.tab === 'cat' ? tabCat() : st.tab === 'copas' ? tabCopas() : tabClubes()}
        <p class="cmp-src">Fuente: Anuario de AIFA, placa de la Copa Challenger y tablas finales. 2020: sin actividad.</p></div>`;
    const b = el.querySelector('.cmp-body'); if (b && y0) b.scrollTop = y0;
  }
  let pushed = false;
  function open(club) {
    if (club) { st.tab = 'clubes'; st.q = ''; st.open = famKey(club); }
    const el = root();
    render();
    el.classList.add('open');
    document.documentElement.classList.add('cmp-lock');
    if (location.hash !== '#campeones') { history.pushState({ cmp: 1 }, '', '#campeones'); pushed = true; }
    if (club) setTimeout(() => el.querySelector(`.cmp-club[data-k="${CSS.escape(famKey(club))}"]`)?.scrollIntoView({ block: 'center' }), 50);
  }
  function close(fromPop) {
    const el = document.getElementById('cmp');
    if (!el || !el.classList.contains('open')) return;
    el.classList.remove('open');
    document.documentElement.classList.remove('cmp-lock');
    if (!fromPop && pushed && location.hash === '#campeones') history.back();
    pushed = false;
  }
  // Desktop: el menú lateral queda a la vista; tocar una sección cierra Campeones.
  document.addEventListener('click', e => {
    if (e.target.closest('#v3-sidebar') && document.querySelector('#cmp.open')) { try { close(true); } catch (er) {} }
  }, true);
  document.addEventListener('click', e => {
    const el = e.target.closest('#cmp'); if (!el) return;
    if (e.target.closest('[data-close]')) return close();
    const t = e.target.closest('[data-tab]'); if (t) { st.tab = t.dataset.tab; render(); el.querySelector('.cmp-body').scrollTop = 0; return; }
    const d = e.target.closest('[data-div]'); if (d) { st.div = d.dataset.div; render(); return; }
  });
  document.addEventListener('input', e => {
    if (!e.target.matches('#cmp [data-q]')) return;
    st.q = e.target.value; const pos = e.target.selectionStart;
    render(); const i = document.querySelector('#cmp [data-q]'); if (i) { i.focus(); try { i.setSelectionRange(pos, pos); } catch (x) {} }
  });
  document.addEventListener('toggle', e => { if (e.target.matches && e.target.matches('#cmp .cmp-club') && e.target.open) st.open = e.target.dataset.k; }, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') { if (document.getElementById('cmp-ficha')) closeFicha(); else close(); } });
  window.addEventListener('popstate', () => { if (location.hash !== '#campeones') close(true); else if (!document.getElementById('cmp')?.classList.contains('open')) open(); });
  if (location.hash === '#campeones') setTimeout(() => open(), 400);

  window.csbCampeones = { famKey, nombre, titulosDe, porClub, resumenHtml, chipHtml, ficha, open, close, LIGA, COPAS };
})();
