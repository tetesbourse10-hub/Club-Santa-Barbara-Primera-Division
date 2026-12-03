// Registro de jugadas del partido en seguimiento en vivo (goles, cambios,
// rojas, entretiempo…), en orden y con el minuto en que se detectaron — lo
// arma push-scheduler-vivo.js en Netlify Blobs (ver logEv en
// scripts/_pushSchedulerCore.js) y lo lee la pantalla "Partido en vivo" del
// sitio (redesign/vivo.js). GET /.netlify/functions/vivo-eventos?t=a|b|ch
const { getStore } = require('@netlify/blobs');
const { _blobsStoreOptions } = require('../../scripts/_pushSchedulerCore');

const TORNEOS = ['a', 'b', 'ch'];

exports.handler = async (event) => {
  const t = String((event.queryStringParameters || {}).t || '').toLowerCase();
  if (!TORNEOS.includes(t)) return { statusCode: 400, body: JSON.stringify({ error: 'torneo inválido' }) };
  try {
    const store = getStore(_blobsStoreOptions());
    const st = (await store.get(`estado-vivo-${t}`, { type: 'json' })) || null;
    return {
      statusCode: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
      body: JSON.stringify(st ? { fecha: st.fecha, estadoVivo: st.estadoVivo, eventos: st.eventos || [] } : { eventos: [] }),
    };
  } catch (e) {
    return { statusCode: 200, headers: { 'content-type': 'application/json' }, body: JSON.stringify({ eventos: [], error: String(e.message || e) }) };
  }
};
