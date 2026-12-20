// Motor de notificaciones push automáticas — la lógica real vive acá,
// compartida por 2 Netlify Scheduled Functions con distinta frecuencia (ver
// netlify/functions/push-scheduler-sabado.js y -semana.js): la mayoría de
// los cambios en el sheet (cargar el horario de un partido, corregir un
// dato) pasan entre semana y no son urgentes, pero el día del partido
// (sábado) sí conviene revisar seguido para que Recordatorio/Comienzo/Final
// del partido lleguen con sentido. Un solo cron no puede tener 2
// frecuencias distintas, así que son 2 archivos de función separados que
// llaman a este mismo `runOnce`.
//
// Cómo detecta "algo pasó": guarda en Netlify Blobs una foto del estado de
// cada torneo (qué partidos tienen resultado, hora, plantel citado) en cada
// corrida, y la compara contra la foto de la corrida anterior. Un campo que
// pasó de vacío a con dato = dispara el push correspondiente. Así cada regla
// nueva que se agregue después es, en el fondo, "¿qué campo cambió", no una
// arquitectura aparte por regla.
//
// Las 9 reglas acordadas, todas implementadas:
//   1. Horario de partido confirmado
//   2. Citación y 11 probable (plantel cargado)
//   3. Recordatorio (2h antes) + Comienzo del partido — únicas 2 que
//      disparan por RELOJ contra la hora ya cargada, no por diff de
//      snapshot entre corridas
//   4. Final del partido (resultado cargado)
//   5. Tabla de posiciones + Próximo rival (combinados, mismo trigger que 4)
//   6. Logros — Debut, Primer gol, Hat-trick, Cifra redonda de goles en el
//      club (mismo trigger que 4, salvo Cifra redonda que vive en
//      checkElNido junto al resto de El Nido)
//   7. Racha en juego del equipo (invicto) + racha de vallas invictas de un
//      arquero puntual — ambas al cruzar un hito redondo, no partido a
//      partido
//   8. Entró al Top 10 de El Nido — General/Primera A/Primera B, por
//      categoría (ver checkElNido más abajo)
const { getStore } = require('@netlify/blobs');
const { getAllMatches, getTabla, getElNidoRankings, getControlVivo, SITE_URL, TORNEO_CFG, VIVO_EXTRA_CFG } = require('./_matchPartidoData');

const ONESIGNAL_APP_ID = '313bdf7f-d8ce-4ef4-868d-bfbe78d0ccee';
// Secreta — nunca hardcodeada. Se configura como variable de entorno en
// Netlify (Site settings → Environment variables → ONESIGNAL_REST_API_KEY),
// nunca commiteada al repo.
const ONESIGNAL_REST_API_KEY = process.env.ONESIGNAL_REST_API_KEY;

const STORE_NAME = 'push-state';
// BUG REAL encontrado (MissingBlobsEnvironmentError en producción): a
// diferencia de una Function normal (invocada por request), acá Netlify NO
// inyecta automáticamente el siteID/token que Blobs necesita para las
// Scheduled Functions — problema conocido de Netlify, no algo de este
// código. Hay que pasárselos a mano: SITE_ID (así, sin el prefijo
// "NETLIFY_" — ese nombre no existe) ya viene solo en cualquier Function;
// BLOBS_ACCESS_TOKEN es un Personal Access Token que hay que crear a mano
// (User settings → Applications → New access token en Netlify) y cargar
// como variable de entorno del sitio, igual que ONESIGNAL_REST_API_KEY.
// OJO: probamos primero con el nombre "NETLIFY_BLOBS_TOKEN" para el token y
// Netlify lo ignoraba en silencio — el prefijo "NETLIFY_" está reservado
// para variables propias de la plataforma, así que un nombre de usuario
// con ese prefijo puede no llegar nunca a process.env. Por eso ningún
// nombre acá empieza con "NETLIFY_".
function _blobsStoreOptions() {
  const opts = { name: STORE_NAME };
  if (process.env.SITE_ID) opts.siteID = process.env.SITE_ID;
  if (process.env.BLOBS_ACCESS_TOKEN) opts.token = process.env.BLOBS_ACCESS_TOKEN;
  return opts;
}

async function sendPush(title, message, url, imageUrl) {
  if (!ONESIGNAL_REST_API_KEY) {
    console.error('push-scheduler: falta ONESIGNAL_REST_API_KEY — no se puede enviar el push:', title);
    return;
  }
  try {
    // BUG REAL encontrado (401 "Access denied" en todas las corridas desde
    // que se generó la API Key): OneSignal migró del endpoint legacy
    // (onesignal.com/api/v1, claves "REST API Key" + `Authorization: Basic`)
    // a uno nuevo (api.onesignal.com, claves con prefijo os_v2_app_ +
    // `Authorization: Key`) — la clave que se generó desde Settings → Keys
    // & IDs → API Keys → "Add key" (el flujo que usamos) es de este tipo
    // nuevo, así que pegarle al endpoint/header viejo la rechazaba siempre,
    // aunque la clave en sí fuera correcta.
    const r = await fetch('https://api.onesignal.com/notifications', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Authorization': `Key ${ONESIGNAL_REST_API_KEY}`,
      },
      body: JSON.stringify({
        app_id: ONESIGNAL_APP_ID,
        // BUG REAL encontrado ("All included players are not subscribed",
        // con status 200 — por eso nunca saltaba como error): "Subscribed
        // Users" es el nombre del segmento por defecto de la API/dashboard
        // VIEJOS de OneSignal. Esta app (creada con el dashboard nuevo) no
        // tiene ningún segmento con ese nombre — el segmento por defecto que
        // agrupa a todos los suscriptos ahora se llama "Total Subscriptions"
        // (confirmado en Audience → Segments, marcado "Default").
        included_segments: ['Total Subscriptions'],
        headings: { en: title },
        contents: { en: message },
        url,
        // Imagen grande opcional (ej. la ficha del partido con el 11
        // titular) — `chrome_web_image` es el campo real que usa la API de
        // Web Push de OneSignal para esto (cubre Chrome desktop/Android,
        // la gran mayoría de los suscriptos reales; Safari/iOS todavía no
        // soporta imagen grande en push web, con o sin este campo).
        ...(imageUrl ? { chrome_web_image: imageUrl } : {}),
      }),
    });
    if (!r.ok) {
      console.error('push-scheduler: OneSignal respondió', r.status, await r.text());
    } else {
      const body = await r.text();
      // Un 200 OK de OneSignal no garantiza que haya recipients > 0 — si esto
      // vuelve a mostrar un array de "errors" pese al 200, el segmento sigue
      // sin matchear a nadie.
      console.log('push-scheduler: OneSignal OK ->', title, '| body:', body);
    }
  } catch (e) {
    console.error('push-scheduler: falló el POST a OneSignal:', e);
  }
}

// Snapshot mínimo por partido — solo los campos que estas 3 reglas
// necesitan comparar contra la corrida anterior. Sumar una regla nueva más
// adelante puede significar sumar un campo acá, no rearmar esto.
function snapshotOf(m) {
  return {
    resultado: m.resultado,
    hora: m.hora || '',
    // BUG REAL encontrado (probando a mano: tocar solo la columna Citado
    // de 0 a 1, dejando Titular ya cargado, nunca disparaba "Citación
    // confirmada"): antes esto era `(m.jugadores||[]).length > 0` — pero
    // parseDetailedMatches mete una fila en `jugadores` apenas CUALQUIERA
    // de Citado/Titular/Entró/Posición tiene algo, no solo Citado. Con
    // Titular ya puesto, la lista nunca queda vacía, así que ese flag
    // nunca pasaba de false a true por más que se tocara Citado solo.
    // Ahora mira el flag `citado` real de cada jugador, no la presencia
    // de la fila.
    citado: (m.jugadores || []).some(j => j.citado),
  };
}

// BUG REAL encontrado (reportado: un capitán con "(C)" en el sheet
// disparaba Debut/Primer gol de nuevo aunque ya tuviera historia en el
// club): parseDetailedMatches (index.html) toma el nombre de la celda tal
// cual viene del sheet, "(C)" incluido cuando el jugador fue capitán en ESE
// partido puntual — el propio index.html ya sabe esto y usa normName()
// (que sí pela el "(c)") para matchear contra el registro de jugadores en
// todo lo que renderiza. Acá, en cambio, `j.nombre` se usaba crudo como
// clave de identidad (vistos, golesCareraPrevios, las rachas por jugador/
// arquero) — un mismo jugador que fue capitán en una fecha y no en otra
// quedaba split en dos claves distintas ("Juan Pérez" / "Juan Pérez (C)"),
// así que la fecha con "(C)" nunca encontraba su propio historial previo y
// disparaba Debut/Primer gol como si fuera la primera vez. Se limpia acá,
// una sola vez, antes de usar el nombre como clave o en el texto del push.
function _cleanNombre(n) {
  return String(n || '').replace(/\s*\(c\)\s*/gi, '').trim();
}

// Primer partido pendiente (sin resultado todavía), ordenado por fecha
// CALENDARIO real (dia/hora) — no por número de fecha de grilla. BUG REAL
// encontrado (reportado: el "próximo rival" del push de Tabla actualizada
// mostraba uno que en realidad se jugaba DESPUÉS de otro con número de
// fecha más alto): un partido reprogramado corre su fecha real para
// adelante o atrás sin cambiar su número de fecha, así que ese número ya
// no sirve para decidir el orden cronológico real — mismo bug (y mismo
// fix, ordenar por `helpers.parseFechaHora(m.dia, m.hora)` en vez del
// número) que _nextPendingPartido ya resuelve en index.html para la
// casilla de "Próximo Partido" de la Home.
// ── Textos de las notificaciones (diseño dic 2026) ─────────────────────────
// Categoría siempre al principio ("Primera A: …"), el rival bien escrito
// (la planilla lo trae en MAYÚSCULAS) y el dato útil en el cuerpo, sin el
// nombre largo del torneo entre paréntesis.
const SQUAD = { a: 'Primera A', b: 'Primera B', ch: 'Primera A' };
const COPA = { ch: 'Copa Challenger' };
function _riv(n) {
  const t = String(n || '').trim();
  if (!t || t !== t.toUpperCase()) return t;
  const keep = new Set(['de', 'del', 'la', 'las', 'los', 'y']);
  return t.toLowerCase().split(/\s+/).map((w, i) => (i && keep.has(w)) ? w
    : /^(cuba|uba|afalp|geba|gyec|cssd)$/.test(w) ? w.toUpperCase()
    : w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}
const _DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
// "Sábado 28/11" a partir del dd/mm[/aaaa] de la planilla
function _diaTxt(dia, helpers) {
  const m = /^(\d{1,2})\/(\d{1,2})/.exec(String(dia || ''));
  if (!m) return String(dia || '');
  let wd = '';
  try { const dt = helpers && helpers.parseFechaHora ? helpers.parseFechaHora(dia, '12:00') : null; if (dt) wd = _DIAS[dt.getDay()] + ' '; } catch (e) {}
  return `${wd}${m[1].padStart(2, '0')}/${m[2].padStart(2, '0')}`;
}
const _hora = h => String(h || '').replace(/\s*hs?$/i, '').trim();
// "Gottlieb y Hermida" / "Gottlieb, Bello y Hermida" — con (2) si hizo más de uno
function _lista(arr) {
  if (arr.length <= 1) return arr.join('');
  return `${arr.slice(0, -1).join(', ')} y ${arr[arr.length - 1]}`;
}
function _goleadores(m) {
  return (m.jugadores || []).filter(j => j.nombre && j.goles > 0)
    .map(j => { const ap = _cleanNombre(j.nombre).split(' ').slice(-1)[0]; return j.goles > 1 ? `${ap} (${j.goles})` : ap; });
}
const _slug = n => String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\(c\)/g, '').trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-+|-+$)/g, '');

function proximoPendiente(matches, helpers) {
  const pendientes = matches.filter(m => m.resultado === null && /^\d+$/.test(String(m.fecha)));
  if (!pendientes.length) return null;
  const candidatos = pendientes.map(m => ({
    m, dt: (helpers && helpers.parseFechaHora && m.dia && m.hora) ? helpers.parseFechaHora(m.dia, m.hora) : null,
  }));
  // Mismo criterio de sort estable que _nextPendingPartido: por fecha real
  // cuando está disponible, los sin fecha/hora confirmada quedan al final.
  candidatos.sort((a, b) => {
    if (a.dt && b.dt) return a.dt.getTime() - b.dt.getTime();
    if (a.dt) return -1;
    if (b.dt) return 1;
    return 0;
  });
  return candidatos[0].m;
}

// El sheet guarda gf/gc en orden Local-Visitante, no CSB-Rival fijo — mismo
// criterio que ya usa buildFechaDetailHTML/_csbGoles en index.html: de
// visitante (o cancha neutral), el gol de CSB es el SEGUNDO número.
function csbGoles(m) {
  if (m.gf == null || m.gc == null) return null;
  const l = String(m.local || '').toUpperCase();
  const esVisitanteONeutral = l === 'VISITANTE' || l === 'NEUTRAL';
  return { csb: esVisitanteONeutral ? m.gc : m.gf, riv: esVisitanteONeutral ? m.gf : m.gc };
}

// Racha invicto actual: partidos jugados consecutivos (de más reciente hacia
// atrás) sin perder — se corta en la primera derrota o en el primer partido
// sin gf/gc cargado.
function calcRachaInvicto(matches) {
  const jugados = matches
    .filter(m => m.resultado !== null && /^\d+$/.test(String(m.fecha)))
    .sort((a, b) => parseInt(a.fecha) - parseInt(b.fecha));
  let streak = 0;
  for (let i = jugados.length - 1; i >= 0; i--) {
    const goles = csbGoles(jugados[i]);
    if (!goles || goles.csb < goles.riv) break;
    streak++;
  }
  return streak;
}
const RACHA_HITOS = [5, 10, 15, 20, 25, 30, 40, 50];
// Racha de vallas invictas de UN arquero puntual (a diferencia de la racha
// invicto del equipo, de arriba) — hitos más bajos porque es una racha
// individual, no la del equipo completo.
const VALLAS_JUGADOR_HITOS = [3, 5, 10, 15, 20];
// Racha goleadora de UN jugador puntual: partidos JUGADOS consecutivos (no
// partidos del equipo — si no jugó uno, no cuenta ni corta la racha)
// convirtiendo al menos 1 gol. Mismos hitos que la racha de vallas
// invictas, mismo criterio de "individual, no del equipo completo".
const RACHA_GOL_JUGADOR_HITOS = [3, 5, 10, 15, 20];

// Racha actual de vallas invictas de cada arquero que arrancó de titular —
// solo cuenta los partidos donde ESE arquero fue titular (no rompe la racha
// que otro haya jugado en el medio), cortando en el primer gol recibido con
// él en el arco. Reusa csbGoles/el mismo `local` para saber cuántos goles
// recibió el equipo en cada partido.
function calcRachasVallasPorArquero(matches) {
  const porArquero = new Map();
  const jugados = matches
    .filter(m => m.resultado !== null && /^\d+$/.test(String(m.fecha)))
    .sort((a, b) => parseInt(a.fecha) - parseInt(b.fecha));
  for (const m of jugados) {
    const arq = (m.jugadores || []).find(j => j.titular && String(j.pos || '').toUpperCase() === 'ARQ');
    const goles = csbGoles(m);
    if (!arq || !arq.nombre || !goles) continue;
    const nombreArq = _cleanNombre(arq.nombre);
    if (!porArquero.has(nombreArq)) porArquero.set(nombreArq, []);
    porArquero.get(nombreArq).push(goles.riv === 0);
  }
  const rachas = {};
  for (const [nombre, vallas] of porArquero) {
    let streak = 0;
    for (let i = vallas.length - 1; i >= 0 && vallas[i]; i--) streak++;
    rachas[nombre] = streak;
  }
  return rachas;
}

// Racha goleadora de cada jugador que jugó (titular o entró) — a
// diferencia de la racha de vallas invictas (solo arqueros TITULARES), acá
// cuenta cualquiera que haya pisado la cancha, sin importar si arrancó o
// entró desde el banco.
function calcRachasGolPorJugador(matches) {
  const porJugador = new Map();
  const jugados = matches
    .filter(m => m.resultado !== null && /^\d+$/.test(String(m.fecha)))
    .sort((a, b) => parseInt(a.fecha) - parseInt(b.fecha));
  for (const m of jugados) {
    for (const j of (m.jugadores || [])) {
      if (!j.nombre || !(j.titular || j.entro)) continue;
      const nombreJ = _cleanNombre(j.nombre);
      if (!porJugador.has(nombreJ)) porJugador.set(nombreJ, []);
      porJugador.get(nombreJ).push(j.goles > 0);
    }
  }
  const rachas = {};
  for (const [nombre, marco] of porJugador) {
    let streak = 0;
    for (let i = marco.length - 1; i >= 0 && marco[i]; i--) streak++;
    rachas[nombre] = streak;
  }
  return rachas;
}

// Recordatorio (X horas antes) + Comienzo del partido — el único par de
// reglas que dispara por RELOJ contra la hora ya cargada, no por un cambio
// de dato entre corridas. Cada uno se manda una sola vez por fecha (flag
// persistido en el propio snapshot de esa fecha).
const RECORDATORIO_MS = 2 * 60 * 60 * 1000; // 2 horas antes del partido
// Más que el intervalo del cron más lento (push-scheduler-semana, cada 2h):
// si una corrida se atrasa o se saltea, esta ventana sigue cubriendo el
// "recién arrancó" en la próxima.
const COMIENZO_GRACE_MS = 2 * 60 * 60 * 1000 + 10 * 60 * 1000;

// "Local"/"Visitante"/"Cancha neutral" para el texto del Recordatorio/
// Comienzo — m.local ya viene en mayúsculas (LOCAL/VISITANTE/NEUTRAL,
// ver parseMatches en index.html), acá solo se pasa a texto legible.
function _condicionLabel(local) {
  const l = String(local || '').toUpperCase();
  if (l === 'VISITANTE') return 'Visitante';
  if (l === 'NEUTRAL') return 'Cancha neutral';
  return 'Local';
}

// Redondeado a un número entero, sin decimales — la regla dispara en
// cualquier momento dentro de la ventana de 2hs (no siempre justo a las
// 2hs, sobre todo entre semana con el cron cada 2h), así que un decimal
// fijo tipo "2.0h" sugiere más precisión de la real. Debajo de 1h muestra
// minutos en vez de "0 horas".
function _formatTiempoFalta(ms) {
  // El corte de unidad se decide con el valor SIN redondear (ms >= 1h
  // real) — si se decidiera con el valor ya redondeado, algo como "30
  // minutos" (0.5h) redondeaba hacia arriba a "1 hora", que es engañoso.
  if (ms >= 3600000) {
    const horas = Math.round(ms / 3600000);
    return horas === 1 ? '1 hora' : `${horas} horas`;
  }
  const minutos = Math.max(1, Math.round(ms / 60000));
  return minutos === 1 ? '1 minuto' : `${minutos} minutos`;
}

async function checkTorneo(store, torneo) {
  const data = _AGENDA[torneo] || await getAllMatches(torneo);
  if (!data) return;
  const { matches, helpers } = data;
  const cfg = TORNEO_CFG[torneo] || VIVO_EXTRA_CFG[torneo];
  const badge = cfg.badge;
  const esCopa = !!COPA[torneo];
  const sq = SQUAD[torneo] || '';
  const stateKey = `estado-${torneo}`;
  const prev = (await store.get(stateKey, { type: 'json' })) || { matches: {}, tablaPos: null, racha: 0 };
  const nextMatches = {};
  let huboFinal = false;
  // "Lo que dejó el partido": logros y rachas de esta corrida, en un aviso
  const logros = [];
  let logrosUrl = `${SITE_URL}/`;

  // BUG REAL encontrado (reportado: "los goles que se convierten por
  // primera vez en el torneo no son primer gol en el club"): "Primer gol"
  // comparaba contra `conGol`, un set armado SOLO a partir de los
  // partidos de ESTE torneo en vivo (Clausura 2026 A/B) — un jugador con
  // años de historia en el club que todavía no había convertido en ESTA
  // temporada puntual disparaba "Primer gol" igual. El total de carrera
  // real vive en El Nido (checkElNido, más abajo en este archivo), no acá
  // — se lee el último estado guardado (`estado-elnido`, la misma foto
  // que ya usa "Cifra redonda") para saber si el jugador tenía 0 goles de
  // carrera ANTES de este partido.
  const nidoState = (await store.get('estado-elnido', { type: 'json' })) || { goles: {}, pj: {} };
  const golesCareraPrevios = nidoState.goles || {};
  // Si El Nido todavía nunca guardó un estado propio (checkElNido no corrió
  // ni una vez con éxito todavía), golesCareraPrevios estaría vacío para
  // TODOS — eso haría que cualquier gol de cualquier jugador dispare
  // "Primer gol" por error. Mismo criterio conservador que esSeedInicial:
  // sin base real con qué comparar, no se avisa nada.
  const nidoListo = Object.keys(golesCareraPrevios).length > 0;
  // BUG REAL encontrado (reportado: "Debut" se disparó para dos jugadores
  // que en realidad ya tenían historia en el club — uno porque era su
  // primera vez jugando en ESTE torneo puntual (Clausura 2026), habiendo
  // jugado antes en el Apertura/otra temporada; otro con el mismo problema
  // cruzado entre categorías): la versión anterior guardaba "vistos" en el
  // propio estado de este torneo (`estado-${torneo}`), así que solo conocía
  // la historia DENTRO de esta categoría/temporada puntual, no la carrera
  // real del jugador en el club. El total de partidos jugados (pj) de El
  // Nido ya es career-wide (suma Primera A + B de todas las temporadas,
  // vía mergeAB) — mismo criterio que ya usa "Primer gol" con los goles de
  // carrera (golesCareraPrevios), reusado acá para que "Debut" sea de
  // verdad la primera vez que el jugador juega en Primera, nunca "la
  // primera vez en este torneo puntual".
  const pjCareraPrevios = nidoState.pj || {};

  for (const m of matches) {
    const fecha = String(m.fecha);
    // BUG REAL encontrado ("Horario corregido" de un partido de Copa
    // repitiéndose en TODAS las corridas, siempre con el mismo horario en
    // el texto): partidos de Copa sin número de fecha propio en el sheet
    // caen al fallback `String(seq)` en parseDetailedMatches — un contador
    // secuencial que puede coincidir con el número de una fecha de LIGA
    // real (ambos guardándose bajo la misma clave "fecha" acá). Cada
    // corrida, el partido de liga y el de Copa se pisaban el snapshot
    // guardado uno al otro bajo esa clave compartida, así que el de Copa
    // nunca lograba "asentar" su propio horario como base de comparación —
    // parecía "cambiar" en cada corrida aunque en el sheet no se tocó más.
    // La clave de guardado/comparación sumaba el rival siempre — pero eso
    // rompió un caso real distinto (reportado: corregir el rival de una
    // fecha mal cargada, agregarle el horario, y no se mandó ningún aviso):
    // corregir el rival cambia la clave, así que el partido parece "nunca
    // visto" y el horario nuevo se absorbe en silencio como si fuera la
    // primera carga. Un `fecha` REAL (no el `seq` sintético de una Copa sin
    // número propio — ver fechaReal en parseDetailedMatches) ya es único
    // de por sí dentro del torneo, así que ahí alcanza con la fecha sola,
    // inmune a que el rival se corrija después. Solo cuando `fecha` es el
    // seq sintético (el caso real que colisionaba) se suma el rival.
    // `fecha` a secas sigue siendo la que arma la URL de la ficha
    // compartible (/#partido/:torneo/:fecha), sin cambios ahí.
    const matchKey = m.fechaReal ? fecha : `${fecha}|${m.rival || ''}`;
    const prevM = prev.matches[matchKey] || null;
    const curr = snapshotOf(m);
    const url = esCopa ? `${SITE_URL}/#vivo` : `${SITE_URL}/#partido/${torneo}/${encodeURIComponent(fecha)}`;
    const urlVivo = `${SITE_URL}/#vivo`;
    const rv = _riv(m.rival);
    const etiqueta = esCopa ? `${COPA[torneo]}${m.posCSB ? ' · ' + m.posCSB : ''}` : `Fecha ${fecha}`;
    const lugar = m.lugar ? ` · ${m.lugar}` : '';

    // Recordatorio/Comienzo — a propósito ANTES del "if (!prevM) continue"
    // de acá abajo: a diferencia del resto de las reglas (que solo importan
    // si YA había una corrida anterior con qué comparar), estas dos tienen
    // que poder dispararse incluso la primera vez que se ve una fecha, si
    // esa fecha ya viene con hora cargada y cae dentro de la ventana.
    curr.recordatorioEnviado = !!(prevM && prevM.recordatorioEnviado);
    curr.comienzoEnviado = !!(prevM && prevM.comienzoEnviado);
    // Si la hora cambió (se reprograma el partido), los flags de "ya
    // avisé" quedan obsoletos — corresponden al horario viejo. Sin este
    // reset, reprogramar un partido que ya había tenido su Recordatorio
    // dejaba a ESE partido sin nuevo Recordatorio/Comienzo para siempre.
    if (prevM && prevM.hora && m.hora && prevM.hora !== m.hora) {
      curr.recordatorioEnviado = false;
      curr.comienzoEnviado = false;
    }
    if (m.resultado === null && m.dia && m.hora) {
      try {
        const kickoff = helpers.parseFechaHora(m.dia, m.hora);
        if (kickoff) {
          const msFalta = kickoff.getTime() - Date.now();
          if (!curr.recordatorioEnviado && msFalta > 0 && msFalta <= RECORDATORIO_MS) {
            await sendPush(
              `⏳ En ${_formatTiempoFalta(msFalta)}: Santa Bárbara vs ${rv}`,
              `${sq} · ${_hora(m.hora)}${lugar} · Seguilo en vivo desde la app`,
              urlVivo
            );
            curr.recordatorioEnviado = true;
          }
          if (!curr.comienzoEnviado && msFalta <= 0 && -msFalta <= COMIENZO_GRACE_MS) {
            await sendPush(
              `🟢 ¡Arrancó! Santa Bárbara vs ${rv}`,
              `${sq} · ${etiqueta} · Tocá para seguirlo en vivo`,
              urlVivo
            );
            curr.comienzoEnviado = true;
          }
        }
      } catch (e) {
        console.error(`push-scheduler: no se pudo calcular kickoff (${torneo} Fecha ${fecha}):`, e);
      }
    }
    nextMatches[matchKey] = curr;

    // Primera corrida de un partido nunca visto antes: no hay "antes" con
    // qué comparar — se guarda tal cual está ahora, sin disparar nada. Si
    // no hiciéramos esto, el primer partido cargado en el sheet dispararía
    // sus 3 avisos de golpe en la primera corrida después del deploy.
    if (!prevM) continue;

    // Partido suspendido: se interpreta así cuando el horario pasa de tener
    // dato a quedar vacío (el club borra día/hora/citados en el sheet sin
    // saber todavía cuándo se va a jugar) — no se exige que día/citados
    // también se hayan borrado porque la edición del sheet no siempre es
    // atómica, y el horario solo ya es una señal inequívoca. Se resetean acá
    // mismo los flags de Recordatorio/Comienzo (no alcanza con el reset de
    // más arriba, que solo dispara si HAY un horario nuevo distinto del
    // viejo): si no se resetean en este momento, cuando después carguen la
    // fecha reprogramada el "horario anterior" ya va a estar vacío y ese
    // reset de arriba no va a correr, dejando el partido reprogramado sin
    // Recordatorio/Comienzo propios.
    if (m.resultado === null && !curr.hora && prevM.hora) {
      await sendPush(
        `⚠️ ${sq}: se suspendió vs ${rv}`,
        `${etiqueta} · Te avisamos apenas haya nueva fecha`,
        url
      );
      curr.recordatorioEnviado = false;
      curr.comienzoEnviado = false;
    }

    if (curr.hora && curr.hora !== prevM.hora) {
      // Antes solo avisaba si pasaba de vacío a con dato — una corrección
      // real (cambiar 15:30 por 16:00) no disparaba nada porque "antes"
      // también tenía hora. Ahora distingue el mensaje: primera carga vs.
      // corrección de un horario ya confirmado.
      const esCorreccion = !!prevM.hora;
      const cuando = _diaTxt(m.dia, helpers);
      await sendPush(
        esCorreccion ? `🔄 ${sq}: cambió el horario vs ${rv}` : `📅 ${sq}: ya hay horario vs ${rv}`,
        esCorreccion
          ? `Ahora a las ${_hora(m.hora)} (antes ${_hora(prevM.hora)})${cuando ? ' · ' + cuando : ''}`
          : `${cuando ? cuando + ' a las ' : ''}${_hora(m.hora)} · ${_condicionLabel(m.local)}${lugar}`,
        url
      );
    }
    if (curr.citado && !prevM.citado) {
      // BUG REAL encontrado (reportado: "me pareció mucho texto con todos
      // los nombres de los jugadores"): listar los 11 nombres en el cuerpo
      // del mensaje lo hacía larguísimo. En vez de texto, se reusa la
      // MISMA ficha de partido (imagen con cancha + 11 titular) que ya usa
      // "Compartir" — pegándole directo a la función `partido-og` (no al
      // archivo estático /og/partido/<torneo>-<fecha>.png, que recién
      // existe después del próximo build/deploy) para que la imagen esté
      // disponible YA, sin depender de que el sitio se haya redesplegado
      // desde que se cargó la citación. `partido-og` genera la imagen al
      // vuelo y la cachea 5 min en el borde — es el mismo camino que ya usa
      // el link compartible como fallback en vivo (ver netlify/functions/
      // partido.js), probado en producción.
      const probables = (m.jugadores || []).filter(j => j.titular && j.nombre).map(j => _cleanNombre(j.nombre));
      const imageUrl = probables.length
        ? `${SITE_URL}/.netlify/functions/partido-og?torneo=${torneo}&fecha=${encodeURIComponent(fecha)}`
        : null;
      // Llamado a la acción explícito: en Chrome/Android ya se ve la ficha
      // como imagen grande, pero en iPhone (sin soporte de imagen en push,
      // ver el comentario de arriba) el toque para ver el 11 probable no
      // era obvio sin este texto — la notificación entera sigue siendo
      // clickeable (usa `url`, el link al partido) en todas las plataformas.
      const nombres = probables.map(n => n.split(' ').slice(-1)[0]);
      await sendPush(
        probables.length ? `📋 ${sq}: el 11 vs ${rv}` : `📋 ${sq}: ya están los citados vs ${rv}`,
        probables.length
          ? `${nombres.slice(0, 5).join(', ')}${nombres.length > 5 ? ` y ${nombres.length - 5} más` : ''} · Tocá para ver la formación`
          : `${etiqueta} · Tocá para ver la lista`,
        url,
        imageUrl
      );
    }
    if (curr.resultado && !prevM.resultado) {
      // Marcador siempre CSB-Rival (ver csbGoles: de visitante o neutral el
      // de Santa Bárbara es el segundo número de la planilla).
      const goles = csbGoles(m);
      const gol = _goleadores(m);
      const golesTxt = gol.length ? `Goles de ${_lista(gol)}` : 'Sin goles nuestros';
      let res = goles ? (goles.csb > goles.riv ? 'G' : goles.csb < goles.riv ? 'P' : 'E') : null;
      // Empate con penales: lo define la tanda (penales también en orden CSB-Rival)
      const pen = m.penales ? /(\d+)\s*-\s*(\d+)/.exec(String(m.penales)) : null;
      let penTxt = '';
      if (res === 'E' && pen) {
        const vis = /^(VISITANTE|NEUTRAL)$/i.test(String(m.local || ''));
        const pc = vis ? +pen[2] : +pen[1], pr = vis ? +pen[1] : +pen[2];
        res = pc > pr ? 'G' : 'P';
        penTxt = ` (penales ${pc}-${pr})`;
      }
      const marc = goles ? `${goles.csb}-${goles.riv}` : curr.resultado;
      const contexto = esCopa ? COPA[torneo] : `${sq}, ${etiqueta}`;
      if (esCopa && res === 'G' && /final/i.test(String(m.posCSB || 'Final'))) {
        await sendPush(`🏆 ¡CAMPEONES de la ${COPA[torneo]}!`, `Santa Bárbara ${marc} ${rv}${penTxt} · ${golesTxt} · Tocá para festejar`, url);
      } else {
        const titulo = res === 'G' ? `✅ Ganamos ${marc} a ${rv}` : res === 'P' ? `❌ Perdimos ${marc} con ${rv}` : res === 'E' ? `🤝 Empatamos ${marc} con ${rv}` : `🔚 Final: Santa Bárbara ${marc} ${rv}`;
        await sendPush(`${titulo}${penTxt}`, `Final · ${golesTxt} · ${contexto}${_otraPrimeraTxt(torneo, m, helpers)}`, url);
      }
      if (!esCopa) huboFinal = true;

      // Logros de este partido — van juntos en "Lo que dejó el partido"
      // (antes llegaba un aviso por cada uno, más uno por cada racha). Debut
      // y Primer gol dependen del total de carrera de El Nido
      // (pjCareraPrevios/golesCareraPrevios — career-wide, A + B, todas las
      // temporadas), no de este torneo puntual.
      for (const j of (m.jugadores || [])) {
        if (!j.nombre) continue;
        const nombreJ = _cleanNombre(j.nombre);
        const jugo = j.titular || j.entro;
        if (nidoListo && jugo && (pjCareraPrevios[nombreJ] || 0) === 0) logros.push(`Debut de ${nombreJ}`);
        if (nidoListo && j.goles > 0 && (golesCareraPrevios[nombreJ] || 0) === 0) logros.push(`Primer gol de ${nombreJ}`);
        if (j.goles >= 3) logros.push(`${j.goles === 3 ? 'Hat-trick' : j.goles + ' goles'} de ${nombreJ}`);
      }
      logrosUrl = url;
    }
  }

  // Tabla de posiciones + Próximo rival — combinados en un solo push (mismo
  // trigger: se cerró una fecha), en vez de 2 avisos separados por lo mismo.
  let nextTablaPos = prev.tablaPos;
  let nextRacha = prev.racha || 0;
  let nextVallasRachaJugador = prev.vallasRachaJugador || {};
  let nextRachaGolJugador = prev.rachaGolJugador || {};
  if (huboFinal) {
    try {
      const tabla = await getTabla(torneo);
      const fila = (tabla || []).find(t => t.csb);
      nextTablaPos = fila ? parseInt(fila.pos) : prev.tablaPos;
      const proximo = proximoPendiente(matches, helpers);
      if (fila) {
        const pos = parseInt(fila.pos);
        const antes = prev.tablaPos;
        const titulo = antes && pos < antes ? `📈 ${sq}: subimos al ${pos}°`
          : antes && pos > antes ? `📉 ${sq}: bajamos al ${pos}°`
          : `📊 ${sq}: seguimos ${pos}°`;
        const orden = [...(tabla || [])].sort((x, y) => (parseInt(x.pos) || 99) - (parseInt(y.pos) || 99));
        const pts = Number(fila.pts) || 0;
        let dif = '';
        if (pos === 1 && orden[1]) { const d = pts - (Number(orden[1].pts) || 0); dif = d > 0 ? `, ${d} más que el 2°` : ', igualado con el 2°'; }
        else if (pos > 1 && orden[0]) { const d = (Number(orden[0].pts) || 0) - pts; dif = d > 0 ? `, a ${d} del 1°` : ''; }
        const proxTxt = proximo ? ` · Próximo: vs ${_riv(proximo.rival)} (Fecha ${proximo.fecha})` : '';
        await sendPush(titulo, `${pts} pts${dif}${proxTxt}`, `${SITE_URL}/#${torneo}/tab/posiciones`);
      }
    } catch (e) {
      console.error(`push-scheduler: falló tabla/próximo rival (${torneo}):`, e);
    }

    // Racha en juego — solo avisa al CRUZAR un hito redondo (5/10/15...),
    // no en cada partido dentro de la racha (eso sí sería spam).
    nextRacha = calcRachaInvicto(matches);
    const hito = RACHA_HITOS.find(h => nextRacha >= h && (prev.racha || 0) < h);
    if (hito) logros.push(`${nextRacha} partidos invicto`);

    // Racha de vallas invictas de UN arquero puntual — mismo criterio de
    // "solo avisa al cruzar un hito", pero por jugador en vez de por
    // equipo. Se recalcula desde matches completo (no incrementalmente),
    // así que queda al día incluso para arqueros que no jugaron esta fecha.
    nextVallasRachaJugador = calcRachasVallasPorArquero(matches);
    const prevRachasArq = prev.vallasRachaJugador || {};
    for (const [nombre, racha] of Object.entries(nextVallasRachaJugador)) {
      const hitoArq = VALLAS_JUGADOR_HITOS.find(h => racha >= h && (prevRachasArq[nombre] || 0) < h);
      if (hitoArq) logros.push(`${nombre}, ${racha} partidos seguidos sin recibir goles`);
    }

    // Racha goleadora de UN jugador puntual — mismo criterio que la de
    // vallas invictas, pero contando partidos JUGADOS (titular o entró)
    // con al menos 1 gol convertido.
    nextRachaGolJugador = calcRachasGolPorJugador(matches);
    const prevRachasGol = prev.rachaGolJugador || {};
    for (const [nombre, racha] of Object.entries(nextRachaGolJugador)) {
      const hitoGol = RACHA_GOL_JUGADOR_HITOS.find(h => racha >= h && (prevRachasGol[nombre] || 0) < h);
      if (hitoGol) logros.push(`${nombre}, ${racha} partidos seguidos con gol`);
    }
  }

  if (logros.length) {
    await sendPush('⭐ Lo que dejó el partido', logros.join(' · '), logrosUrl);
  }

  await store.setJSON(stateKey, {
    matches: nextMatches, tablaPos: nextTablaPos, racha: nextRacha,
    vallasRachaJugador: nextVallasRachaJugador,
    rachaGolJugador: nextRachaGolJugador,
  });
}

// Categorías de El Nido con pill de ranking propio — mismas keys que
// RANK_METRICS en index.html (ver el comentario de getElNidoRankings en
// _matchPartidoData.js). Se filtran los valores en 0 antes de armar el
// Top 10: sin esto, una categoría donde casi nadie tiene nada (ej. Títulos
// para la mayoría del plantel) "avisaría" de entradas al Top 10 con 0,
// que no es un hito real.
// Las 4 categorías de "promedio" (promGol/promAsist/promGmas/vallasProm)
// se sacaron a pedido — mueven de posición muy seguido con cualquier
// cambio menor (un solo partido puede reordenar un promedio entero) y no
// se las considera lo bastante importantes como para justificar un aviso
// cada vez. Siguen existiendo en El Nido del sitio en vivo — esto solo
// afecta qué categorías generan notificación de Top 10.
const EL_NIDO_CATEGORIAS = [
  { key: 'pj', label: 'Partidos Jugados', frase: 'partidos jugados' },
  { key: 'goles', label: 'Goleadores', frase: 'goleadores' },
  { key: 'asist', label: 'Asistidores', frase: 'asistidores' },
  { key: 'gmas', label: 'G+A', frase: 'goles + asistencias' },
  { key: 'titulos', label: 'Títulos', frase: 'títulos' },
  { key: 'vallas', label: 'Vallas Invictas', frase: 'vallas invictas' },
];
const EL_NIDO_SCOPES = [
  { key: 'general', label: 'General' },
  { key: 'a', label: 'Primera A' },
  { key: 'b', label: 'Primera B' },
];

function top10Nombres(list, key) {
  return [...list]
    .filter(p => (p[key] || 0) > 0)
    .sort((a, b) => (b[key] || 0) - (a[key] || 0))
    .slice(0, 10)
    .map(p => p.nombre);
}

// Cifra redonda de goles en el club — usa el TOTAL acumulado que ya trae
// rankings.general (career-wide, mismo campo "goles" que muestra El Nido),
// no un contador aparte: alcanza con comparar ese total contra el de la
// corrida anterior.
const GOLES_CLUB_HITOS = [10, 25, 50, 75, 100, 150, 200, 250];

// Top 10 / Top 3 de El Nido — General, Primera A y Primera B, por cada
// categoría. Corre independiente de checkTorneo (no depende de que se haya
// cerrado una fecha: los rankings pueden cambiar por una corrección de
// stats sin un partido nuevo de por medio).
async function checkElNido(store) {
  const rankings = await getElNidoRankings();
  const stateKey = 'estado-elnido';
  const prev = (await store.get(stateKey, { type: 'json' })) || { top10: {}, goles: {}, pj: {} };
  const nextTop10 = {};
  const nextGoles = {};
  // pj (partidos jugados career-wide, Primera A + B todas las temporadas)
  // — usado por checkTorneo para "Debut" (ver pjCareraPrevios ahí), mismo
  // patrón que ya usa `goles` para "Primer gol".
  const nextPJ = {};
  const nidoEntradas = [], nidoSubidas = [];

  for (const scope of EL_NIDO_SCOPES) {
    const list = rankings[scope.key] || [];
    for (const cat of EL_NIDO_CATEGORIAS) {
      const stateId = `${scope.key}-${cat.key}`;
      const top10 = top10Nombres(list, cat.key);
      nextTop10[stateId] = top10;

      // Primera corrida de esta combinación scope+categoría: no hay "antes"
      // con qué comparar — se guarda tal cual, sin avisar (si no, TODO el
      // Top 10 ya existente "entraría" de golpe la primera vez que corre).
      const prevTop10 = prev.top10[stateId];
      if (!prevTop10) continue;

      // Posición anterior de cada jugador (índice 0 = 1er puesto) — permite
      // distinguir "entró al Top 10" de "ya estaba, pero subió de puesto".
      const prevIdx = new Map(prevTop10.map((n, i) => [n, i]));
      for (let i = 0; i < top10.length; i++) {
        const nombre = top10[i];
        if (!prevIdx.has(nombre)) {
          nidoEntradas.push(`${nombre} entró en ${cat.frase}${scope.key === 'general' ? '' : ' de ' + scope.label}`);
        } else if (prevIdx.get(nombre) > i) {
          // Índice menor = mejor puesto (0 = 1°) — solo cuenta si de verdad
          // mejoró, no si bajó o se mantuvo igual.
          nidoSubidas.push(`${nombre} subió al ${i + 1}° en ${cat.frase}${scope.key === 'general' ? '' : ' de ' + scope.label}`);
        }
      }
    }
  }

  // Un solo aviso por corrida (antes salía uno por jugador y por categoría:
  // 7 pushes en el mismo segundo un viernes — puro ruido, y en el celular
  // eso empuja a silenciar o a que el sistema dé de baja la suscripción).
  const _resumen = (arr, n) => arr.length <= n ? arr.join(' · ') : `${arr.slice(0, n).join(' · ')} · y ${arr.length - n} más`;
  // Entradas y subidas juntas, en un solo aviso escrito como noticia.
  const movidas = [...nidoEntradas, ...nidoSubidas];
  if (movidas.length) {
    await sendPush(
      nidoEntradas.length && !nidoSubidas.length && nidoEntradas.length === 1 ? '🔝 Nuevo en el Top 10 de El Nido' : '🔝 Se movió el Top 10 de El Nido',
      _resumen(movidas, 2),
      `${SITE_URL}/#nido`
    );
  }

  for (const p of rankings.general) {
    if (!p.nombre) continue;
    nextGoles[p.nombre] = p.goles;
    nextPJ[p.nombre] = p.pj;
    // Primera vez que se ve a este jugador: sin base para comparar, no avisar.
    const prevGoles = prev.goles[p.nombre];
    if (prevGoles == null) continue;
    const hito = GOLES_CLUB_HITOS.find(h => p.goles >= h && prevGoles < h);
    if (hito) {
      const rank = [...rankings.general].filter(x => (x.goles || 0) > p.goles).length + 1;
      const rankTxt = rank <= 10 ? `Es el ${rank}° goleador de la historia del club · ` : '';
      await sendPush(`🎖️ ${p.nombre}: ${p.goles} goles en el club`, `${rankTxt}Tocá para ver su perfil`, `${SITE_URL}/#jugador/${_slug(p.nombre)}`);
    }
  }

  await store.setJSON(stateKey, { top10: nextTop10, goles: nextGoles, pj: nextPJ });
}

// ── Seguimiento en vivo minuto a minuto (push-scheduler-vivo.js) ───────────
// A diferencia de runOnce()/checkTorneo (corre cada 5 min solo sábados, o
// cada 2h el resto de la semana, y compara snapshots de TODOS los partidos
// del torneo), esto corre cada 1-2 min TODOS los días pero de entrada
// chequea `getControlVivo()` — un fetch chico y propio, separado del fetch
// grande de Fecha a Fecha — y no hace nada más si nadie activó el
// seguimiento a mano (ver el comentario de _loadControlVivo en index.html).
// Snapshot propio (`estado-vivo-${torneo}`, clave separada de
// `estado-${torneo}` que ya usa checkTorneo) para no interferir con esas
// otras reglas ni heredar su lógica de "primera corrida, no avisar nada" —
// acá si hay seguimiento activo, SIEMPRE queremos reaccionar a cualquier
// cambio real, no solo después de una corrida base.
function _parseMarcador(txt) {
  const m = String(txt || '').match(/(\d+)\s*-\s*(\d+)/);
  if (!m) return null;
  return { local: parseInt(m[1], 10), visita: parseInt(m[2], 10) };
}
// Mismo criterio que csbGoles de arriba, pero a partir del texto de
// Marcador en Vivo (local-visitante) en vez de gf/gc (que recién se llenan
// con el resultado FINAL, no sirven mientras el partido está en curso).
function _csbGolesVivo(marcador, local) {
  if (!marcador) return null;
  const esVisitanteONeutral = String(local || '').toUpperCase() !== 'LOCAL';
  return esVisitanteONeutral
    ? { csb: marcador.visita, riv: marcador.local }
    : { csb: marcador.local, riv: marcador.visita };
}
function _snapshotVivoJugador(j) {
  return { goles: j.goles || 0, asist: j.asist || 0, entro: !!j.entro, rojas: j.rojas || 0 };
}
async function _checkTorneoVivo(store, torneo) {
  const data = await getAllMatches(torneo);
  if (!data) return;
  const { matches, helpers } = data;
  // El partido "en seguimiento" es el único con estadoVivo no vacío (lo
  // marca a mano quien está en la cancha) — si por error quedó más de uno
  // así (alguien se olvidó de limpiarlo en el anterior), se toma el primero
  // y listo; no vale la pena una regla más estricta para un caso de carga
  // manual que ya es responsabilidad de quien la carga.
  const m = matches.find(mm => mm.estadoVivo);
  const stateKey = `estado-vivo-${torneo}`;
  if (!m) {
    // Nadie en seguimiento en este torneo — se limpia el estado guardado
    // (si había uno de un partido anterior) para que, cuando se active de
    // nuevo más adelante, no arrastre jugadores/marcador de ESE partido
    // viejo como si fueran el "antes" del nuevo.
    await store.delete(stateKey);
    return;
  }
  const fecha = String(m.fecha);
  const extra = VIVO_EXTRA_CFG[torneo];
  // Todos los avisos en vivo abren la pantalla "Partido en vivo" del sitio.
  const url = `${SITE_URL}/#vivo`;
  const marcador = _parseMarcador(m.marcadorVivo);
  const goles = _csbGolesVivo(marcador, m.local);
  const marcadorTxt = goles != null ? `${goles.csb}-${goles.riv}` : (m.marcadorVivo || '');

  const prev = (await store.get(stateKey, { type: 'json' })) || null;
  // Primera corrida de ESTE partido en seguimiento (prev es de otro partido,
  // o no había ninguno): se guarda la foto tal cual, sin avisar nada — recién
  // activado, cualquier Entró/Gol/Roja ya cargado antes de prenderlo no es
  // un evento nuevo que haya que avisar ahora.
  const esPrimeraVezEstePartido = !prev || prev.fecha !== fecha;
  const prevJugadores = esPrimeraVezEstePartido ? {} : (prev.jugadores || {});
  const prevEstado = esPrimeraVezEstePartido ? m.estadoVivo : (prev.estadoVivo || '');
  const prevRivalTotal = esPrimeraVezEstePartido ? (goles ? goles.riv : 0) : (prev.rivalGolesTotal ?? (goles ? goles.riv : 0));
  // Registro de jugadas ("Lo que pasó" en la pantalla Partido en vivo del
  // sitio, vía netlify/functions/vivo-eventos.js): cada cambio que esta
  // corrida detecta se guarda con el minuto y el marcador del momento, en
  // orden. La planilla solo tiene el estado actual (quién hizo cuántos
  // goles), no el orden ni el minuto — esto es lo único que lo conserva.
  const eventos = esPrimeraVezEstePartido ? [] : (prev.eventos || []).slice();
  const logEv = ev => eventos.push({ ts: Date.now(), ...ev });
  // BUG REAL encontrado (reportado en un partido real: el reloj marcaba 51'
  // recién arrancado el 2T en vez de ~46') — ver el mismo comentario en
  // _vivoClockLabel (index.html): "Inicio 2T" es un marcador SI/NO, no una
  // hora real, así que asumir un entretiempo de 10' fijos desde el kickoff
  // se adelanta si el descanso real duró más. Acá se guarda el momento REAL
  // (Date.now()) en que ESTA corrida detecta por primera vez el cambio a
  // '2T', persistido en el propio estado de Blobs — mucho más preciso que
  // la aproximación, y consistente corrida tras corrida (a diferencia del
  // cliente, acá no hay sessionStorage: el único lugar donde este dato
  // puede sobrevivir entre corridas es este mismo store).
  const segundoTiempoInicioTs = m.estadoVivo === '2T'
    ? (prev && prev.segundoTiempoInicioTs && prevEstado === '2T' ? prev.segundoTiempoInicioTs : Date.now())
    : null;
  // Minuto en vivo ("23'", "Entretiempo", "46'"...) — mismo reloj sintético
  // que ya pinta la ficha de Fecha a Fecha del lado del cliente (ver
  // _vivoClockLabel en index.html), reusado acá vía helpers para que el
  // texto del push sea corto y vaya al grano (estilo 365Scores: minuto +
  // marcador, no una oración completa describiendo el evento).
  const minuto = helpers.vivoClockLabel ? (helpers.vivoClockLabel(m.dia, m.hora, m.estadoVivo, segundoTiempoInicioTs) || '') : '';

  if (!esPrimeraVezEstePartido) {
    const rv = _riv(m.rival);
    const min = minuto ? `${minuto} · ` : '';
    // Primero se junta todo lo que cambió en esta corrida (así un gol y su
    // asistencia, cargados juntos, salen en un solo aviso), después se avisa.
    const nuevosGoles = [], asistencias = [], rojas = [];
    for (const j of (m.jugadores || [])) {
      if (!j.nombre) continue;
      const nombre = _cleanNombre(j.nombre);
      const curr = _snapshotVivoJugador(j);
      const prevJ = prevJugadores[nombre];
      if (!prevJ) continue;
      // Cambios: quedan en "Lo que pasó" de la pantalla en vivo, sin aviso
      // (en el diseño de dic 2026 se sacaron de las notificaciones).
      if (j.entro && !prevJ.entro) logEv({ t: 'cambio', nombre, porQuien: j.porQuien ? _cleanNombre(j.porQuien) : '', minuto });
      if (curr.rojas > prevJ.rojas) { logEv({ t: 'roja', nombre, minuto }); rojas.push(nombre); }
      for (let k = prevJ.goles; k < curr.goles; k++) { logEv({ t: 'gol', nombre, minuto, marcador: marcadorTxt }); nuevosGoles.push(nombre); }
      for (let k = (prevJ.asist || 0); k < curr.asist; k++) asistencias.push(nombre);
    }
    // La asistencia se nombra solo si la cuenta cierra (1 gol y 1 asistencia
    // nuevos en la misma corrida); si no, no se adivina quién asistió a quién.
    const asistDe = nuevosGoles.length === 1 && asistencias.length === 1 && asistencias[0] !== nuevosGoles[0] ? asistencias[0] : null;
    for (const nombre of nuevosGoles) {
      await sendPush(`⚽ ¡GOL! Santa Bárbara ${marcadorTxt} ${rv}`, `${min}${nombre}${asistDe ? `, asistencia de ${asistDe}` : ''}`, url);
    }
    if (rojas.length) {
      const expulsadosTot = (m.jugadores || []).reduce((t, j) => t + ((j.rojas || 0) > 0 ? 1 : 0), 0);
      for (const nombre of rojas) {
        await sendPush(`🟥 Roja para ${nombre}`, `${min}Santa Bárbara ${marcadorTxt} ${rv} · quedamos con ${Math.max(7, 11 - expulsadosTot)}`, url);
      }
    }
    // Gol del rival: su cantidad de goles (goles.riv) subió de verdad
    // respecto a la foto anterior (no el texto del marcador: cargar el
    // "0-0" inicial no es un gol). Sin pelota ni festejo: es el de ellos.
    if (goles != null && goles.riv > prevRivalTotal) {
      logEv({ t: 'golRival', minuto, marcador: marcadorTxt });
      await sendPush(`Gol de ${rv} · ${marcadorTxt}`, `${min}Santa Bárbara ${marcadorTxt} ${rv}`, url);
    }
    // Entretiempo / arranca el complemento — por transición de estadoVivo.
    // La transición blank→'1T' no se avisa: "¡Arrancó!" (regla de reloj en
    // checkTorneo) ya cubre el arranque del partido.
    if (m.estadoVivo === 'ET' && prevEstado !== 'ET') {
      logEv({ t: 'et', marcador: marcadorTxt });
      const gol = _goleadores(m);
      await sendPush(`⏸️ Entretiempo: Santa Bárbara ${marcadorTxt} ${rv}`, `${gol.length ? `${gol.length === 1 && !/\(/.test(gol[0]) ? 'Gol' : 'Goles'} de ${_lista(gol)} · ` : ''}Tocá para ver cómo va`, url);
    }
    if (m.estadoVivo === '2T' && prevEstado !== '2T') {
      logEv({ t: '2t', minuto, marcador: marcadorTxt });
      await sendPush('▶️ Arrancó el segundo tiempo', `Santa Bárbara ${marcadorTxt} ${rv}`, url);
    }
  }

  const nextJugadores = {};
  for (const j of (m.jugadores || [])) {
    if (!j.nombre) continue;
    nextJugadores[_cleanNombre(j.nombre)] = _snapshotVivoJugador(j);
  }
  await store.setJSON(stateKey, {
    fecha, estadoVivo: m.estadoVivo, marcadorTxt, segundoTiempoInicioTs,
    golesTotal: goles ? goles.csb : 0, rivalGolesTotal: goles ? goles.riv : 0, jugadores: nextJugadores,
    eventos: eventos.slice(-60),
  });
}
// ── Agenda de la corrida: los partidos de todos los torneos se traen una
// vez al principio de runOnce, así un aviso de un torneo puede mirar al
// otro (ej. "Primera B juega más tarde" en el final de Primera A).
let _AGENDA = {};
function _otraPrimeraTxt(torneo, m, helpers) {
  const otro = torneo === 'b' ? 'a' : 'b';
  const d = _AGENDA[otro];
  if (!d || !m.dia) return '';
  const dia = String(m.dia).slice(0, 5);
  const o = (d.matches || []).find(x => x.resultado === null && x.hora && String(x.dia || '').slice(0, 5) === dia);
  return o ? ` · ${SQUAD[otro]} juega a las ${_hora(o.hora)} vs ${_riv(o.rival)}` : '';
}
// Fecha (día/mes/año) "de reloj" en Argentina, sea cual sea el huso del servidor
function _hoyART(offsetDias = 0) {
  const d = new Date(Date.now() - 3 * 3600000 + offsetDias * 86400000);
  return { d: d.getUTCDate(), m: d.getUTCMonth() + 1, y: d.getUTCFullYear(), h: d.getUTCHours() };
}
function _esDia(m, f) {
  const x = /^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/.exec(String(m.dia || ''));
  return !!x && +x[1] === f.d && +x[2] === f.m;
}
// "Mañana juega Santa Bárbara": la noche anterior (19 a 23 h), un solo
// aviso con los partidos de las dos Primeras (solo los que juegan).
async function checkManana(store) {
  const ahora = _hoyART();
  if (ahora.h < 19) return;
  const man = _hoyART(1);
  const key = `aviso-manana-${man.y}-${man.m}-${man.d}`;
  if (await store.get(key)) return;
  const partes = [];
  for (const t of ['a', 'ch', 'b']) {
    const d = _AGENDA[t];
    if (!d) continue;
    for (const m of d.matches || []) {
      if (m.resultado !== null || !_esDia(m, man)) continue;
      partes.push(`${SQUAD[t]}${COPA[t] ? ` (${COPA[t]})` : ''} vs ${_riv(m.rival)}${m.hora ? ' · ' + _hora(m.hora) : ''}${m.lugar ? ' · ' + m.lugar : ''}`);
    }
  }
  if (!partes.length) return;
  await sendPush('📅 Mañana juega Santa Bárbara', partes.join(' — '), `${SITE_URL}/`);
  await store.set(key, '1');
}
// "Vuelve Santa Bárbara": la semana antes de la primera fecha de un torneo
// de liga nuevo (ninguna fecha jugada todavía). Una vez por torneo.
async function checkVuelve(store) {
  for (const t of Object.keys(TORNEO_CFG)) {
    const d = _AGENDA[t];
    if (!d || !(d.matches || []).length) continue;
    if (d.matches.some(m => m.resultado !== null)) continue;
    const prox = proximoPendiente(d.matches, d.helpers);
    const dt = prox && prox.dia && prox.hora && d.helpers.parseFechaHora ? d.helpers.parseFechaHora(prox.dia, prox.hora) : null;
    if (!dt) continue;
    const falta = dt.getTime() - (Date.now() - 3 * 3600000);
    if (falta < 0 || falta > 7 * 86400000) continue;
    const key = `aviso-vuelve-${t}-${TORNEO_CFG[t].badge}`;
    if (await store.get(key)) continue;
    await sendPush('📅 Vuelve Santa Bárbara', `${SQUAD[t]}: arranca el ${TORNEO_CFG[t].badge} · Primera fecha: ${_diaTxt(prox.dia, d.helpers)} vs ${_riv(prox.rival)}`, `${SITE_URL}/#${t}/tab/posiciones`);
    await store.set(key, '1');
  }
}
// Avisos de una sola vez, con fecha. Wrapped 2026: el domingo después de la
// final de la Challenger (así ya la incluye).
const AVISOS_UNICOS = [
  { key: 'wrapped-2026', desde: '2026-12-06T15:00:00Z', hasta: '2026-12-31T23:59:00Z',
    titulo: '🎁 Salió el Santa Bárbara Wrapped 2026', texto: 'Tu año en la cancha en historias · Buscá tu nombre y compartilo', path: '/#wrapped' },
];
async function checkAvisosUnicos(store) {
  const now = Date.now();
  for (const a of AVISOS_UNICOS) {
    if (now < Date.parse(a.desde) || now > Date.parse(a.hasta)) continue;
    const key = `aviso-unico-${a.key}`;
    if (await store.get(key)) continue;
    await sendPush(a.titulo, a.texto, `${SITE_URL}${a.path}`);
    await store.set(key, '1');
  }
}

async function runOnceVivo() {
  const activo = await getControlVivo();
  if (!activo.a && !activo.b) return { statusCode: 200, body: 'sin seguimiento activo' };
  const store = getStore(_blobsStoreOptions());
  const torneosVivo = [...Object.keys(TORNEO_CFG), ...Object.keys(VIVO_EXTRA_CFG)];
  for (const torneo of torneosVivo) {
    const control = VIVO_EXTRA_CFG[torneo] ? VIVO_EXTRA_CFG[torneo].control : torneo;
    if (!activo[control]) continue;
    try {
      await _checkTorneoVivo(store, torneo);
    } catch (e) {
      console.error(`push-scheduler-vivo: falló el chequeo de ${torneo}:`, e);
    }
  }
  return { statusCode: 200, body: 'ok' };
}

async function runOnce() {
  if (!process.env.BLOBS_ACCESS_TOKEN) {
    console.error('push-scheduler: falta BLOBS_ACCESS_TOKEN — Netlify Blobs va a tirar MissingBlobsEnvironmentError y no se va a poder guardar/comparar estado.');
  }
  if (!process.env.SITE_ID) {
    console.error('push-scheduler: process.env.SITE_ID no está disponible en esta Function — Netlify Blobs va a tirar MissingBlobsEnvironmentError igual.');
  }
  const store = getStore(_blobsStoreOptions());
  // Liga + copas en juego (la Copa Challenger: recordatorio, arranque,
  // citación y final/campeones — sin tabla ni rachas, que son de liga).
  const torneos = [...Object.keys(TORNEO_CFG), ...Object.keys(VIVO_EXTRA_CFG)];
  _AGENDA = {};
  for (const torneo of torneos) {
    try { _AGENDA[torneo] = await getAllMatches(torneo); } catch (e) { console.error(`push-scheduler: no se pudo leer ${torneo}:`, e); }
  }
  for (const torneo of torneos) {
    try {
      await checkTorneo(store, torneo);
    } catch (e) {
      console.error(`push-scheduler: falló el chequeo de ${torneo}:`, e);
    }
  }
  for (const [nombre, fn] of [['mañana', checkManana], ['vuelve', checkVuelve], ['únicos', checkAvisosUnicos]]) {
    try { await fn(store); } catch (e) { console.error(`push-scheduler: falló el aviso ${nombre}:`, e); }
  }
  try {
    await checkElNido(store);
  } catch (e) {
    console.error('push-scheduler: falló el chequeo de El Nido:', e);
  }
  return { statusCode: 200, body: 'ok' };
}

module.exports = { runOnce, runOnceVivo, _blobsStoreOptions };
