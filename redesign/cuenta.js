/* ════════════════════════════════════════════════════════════════════
   CLUB SANTA BÁRBARA — Cuentas (etapa 2): inicio de sesión, perfil,
   vínculo con la ficha del plantel y panel de administrador.
   Base de datos: Supabase (ver supabase/schema.sql). Archivo aparte por
   la misma razón que csb-v3.js: no tiene que correr dentro del jsdom de
   los scripts de build.
   La pantalla vive dentro de la página Perfil del shell (csb-v3.js llama a
   csbCuenta.mount(el) cada vez que la dibuja).
   ════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (window.csbCuenta) return;
  const CFG = window.CSB_SUPABASE || {};
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const initials = n => String(n || '').trim().split(/\s+/).filter(Boolean).map(w => w[0]).slice(0, 2).join('').toUpperCase() || '?';
  const norm = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

  let sb = null;
  const st = { ready: false, session: null, perfil: null, admin: false, vinculo: null, pendientes: [], ui: {}, error: '' };
  const listeners = new Set();
  let mountEl = null;

  function client() {
    if (sb) return sb;
    if (!CFG.url || !CFG.key || !window.supabase || !window.supabase.createClient) return null;
    sb = window.supabase.createClient(CFG.url, CFG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' } });
    return sb;
  }
  const uid = () => st.session && st.session.user ? st.session.user.id : null;
  // Volver a la página (y a Perfil) después de entrar con Google o con el link del mail
  const vuelta = () => location.origin + location.pathname + '#perfil';

  // ── Datos ──
  async function cargar() {
    const c = client(); if (!c) return;
    const id = uid();
    if (!id) { st.perfil = null; st.admin = false; st.vinculo = null; st.pendientes = []; return; }
    const [p, a, v] = await Promise.all([
      c.from('perfiles').select('*').eq('id', id).maybeSingle(),
      c.from('admins').select('user_id').eq('user_id', id).maybeSingle(),
      c.from('vinculos').select('*').eq('user_id', id).order('creado', { ascending: false }).limit(1),
    ]);
    st.perfil = p.data || null;
    st.admin = !!(a.data);
    st.vinculo = (v.data && v.data[0]) || null;
    if (st.admin) await cargarPendientes();
  }
  async function cargarPendientes() {
    const c = client();
    const r = await c.from('vinculos').select('*').eq('estado', 'pendiente').order('creado');
    const lista = r.data || [];
    const ids = [...new Set(lista.map(x => x.user_id))];
    const perf = ids.length ? (await c.from('perfiles').select('id,nombre,foto_url,jugador').in('id', ids)).data || [] : [];
    const by = Object.fromEntries(perf.map(p => [p.id, p]));
    st.pendientes = lista.map(x => ({ ...x, perfil: by[x.user_id] || null }));
  }
  function avisar() {
    listeners.forEach(fn => { try { fn(api.estado()); } catch (e) {} });
    pintarBarra();
    if (mountEl && mountEl.isConnected) dibujar();
  }

  // Foto del usuario en el botón Perfil de la barra de abajo
  // Foto de una cuenta: la que subió el usuario o, si es jugador verificado
  // y no subió ninguna, la del plantel.
  // Foto subida por el usuario (no la de Google que viene al crear la cuenta)
  const esSubida = u => /\/storage\/v1\/object\/public\/fotos-perfil\//.test(u || '');
  function fotoDe(p) {
    if (!p) return '';
    // Jugador verificado: va la foto del plantel salvo que haya subido una propia
    const club = p.jugador && window._playerPhotoClub ? window._playerPhotoClub(p.jugador) : null;
    if (p.foto_url && (esSubida(p.foto_url) || !club)) return p.foto_url;
    if (club) return new URL(club, location.origin + '/').href;
    if (p.foto_url) return p.foto_url;
    return '';
  }
  function pintarBarra() {
    const b = document.querySelector('#v3-bottomnav [data-nav="perfil"]'); if (!b) return;
    const svg = b.querySelector('svg'); let img = b.querySelector('img.v3-me');
    const foto = fotoDe(st.perfil);
    if (foto) {
      if (!img) { img = document.createElement('img'); img.className = 'v3-me'; img.alt = ''; b.insertBefore(img, b.firstChild); }
      if (img.src !== foto) img.src = foto;
      if (svg) svg.style.display = 'none';
    } else { if (img) img.remove(); if (svg) svg.style.display = ''; }
  }

  // ── Acciones ──
  async function entrarGoogle() {
    const c = client(); if (!c) return;
    const { error } = await c.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: vuelta() } });
    if (error) { st.error = 'No se pudo abrir Google: ' + error.message; dibujar(); }
  }
  async function entrarMail(mail) {
    const c = client(); if (!c) return;
    mail = String(mail || '').trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { st.error = 'Revisá el mail.'; dibujar(); return; }
    st.ui.enviando = true; st.error = ''; dibujar();
    const { error } = await c.auth.signInWithOtp({ email: mail, options: { emailRedirectTo: vuelta() } });
    st.ui.enviando = false;
    if (error) st.error = /rate|seconds/i.test(error.message) ? 'Esperá un minuto antes de pedir otro link.' : 'No se pudo mandar el link: ' + error.message;
    else st.ui.enviado = mail;
    dibujar();
  }
  async function salir() { const c = client(); if (c) await c.auth.signOut(); st.ui = {}; }
  // Fotos de los jugadores verificados que subieron una propia: reemplazan
  // la del plantel en toda la página (ver _playerPhotoUrl en index.html).
  const normK = n => String(n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\(c\)/g, '').replace(/\s+/g, ' ').trim();
  try { window.CSB_FOTOS_CUENTA = JSON.parse(localStorage.getItem('csb-fotos-cuenta') || '{}') || {}; } catch (e) { window.CSB_FOTOS_CUENTA = {}; }
  try { window.CSB_FICHAS = JSON.parse(localStorage.getItem('csb-fichas') || '{}') || {}; } catch (e) { window.CSB_FICHAS = {}; }
  async function cargarFotosJugadores() {
    const c = client(); if (!c) return;
    let res = await c.from('perfiles').select('jugador,foto_url,apodo,camiseta,frase').not('jugador', 'is', null);
    if (res.error) res = await c.from('perfiles').select('jugador,foto_url').not('jugador', 'is', null);
    const { data, error } = res;
    if (error) return;
    const m = {}; const fichas = {};
    (data || []).forEach(r => {
      if (esSubida(r.foto_url)) m[normK(r.jugador)] = r.foto_url;
      if (r.apodo || r.camiseta != null || r.frase) fichas[normK(r.jugador)] = { apodo: r.apodo, camiseta: r.camiseta, frase: r.frase };
    });
    const antes = JSON.stringify([window.CSB_FOTOS_CUENTA || {}, window.CSB_FICHAS || {}]);
    window.CSB_FICHAS = fichas; try { localStorage.setItem('csb-fichas', JSON.stringify(fichas)); } catch (e) {}
    window.CSB_FOTOS_CUENTA = m;
    try { localStorage.setItem('csb-fotos-cuenta', JSON.stringify(m)); } catch (e) {}
    // Si cambió algo (otro jugador completó su ficha o subió foto), se vuelve a
    // dibujar el perfil abierto, sin esperar a que recargues la página.
    if (JSON.stringify([m, fichas]) !== antes) {
      try {
        const ov = document.getElementById('player-profile-overlay');
        if (ov && ov.style.display === 'block' && window._ppCurrentNombre && typeof window.renderPlayerProfile === 'function') {
          const y = ov.scrollTop; window.renderPlayerProfile(window._ppCurrentNombre); ov.scrollTop = y;
        }
        if (typeof window.refreshCurrentView === 'function') window.refreshCurrentView();
      } catch (e) {}
    }
  }
  async function guardar(cambios) {
    const c = client(); if (!c || !uid()) return false;
    const { data, error } = await c.from('perfiles').update(cambios).eq('id', uid()).select().maybeSingle();
    if (error) { st.error = 'No se pudo guardar: ' + error.message; dibujar(); return false; }
    if (data) st.perfil = data;
    if ('foto_url' in cambios) cargarFotosJugadores().catch(() => {});
    return true;
  }
  // Recorta la foto al cuadrado del centro y la achica a 480 px antes de subirla
  function recortar(file) {
    return new Promise((res, rej) => {
      const url = URL.createObjectURL(file); const im = new Image();
      im.onload = () => {
        const s = Math.min(im.naturalWidth, im.naturalHeight), out = Math.min(480, s);
        const cv = document.createElement('canvas'); cv.width = cv.height = out;
        cv.getContext('2d').drawImage(im, (im.naturalWidth - s) / 2, (im.naturalHeight - s) / 2, s, s, 0, 0, out, out);
        URL.revokeObjectURL(url);
        cv.toBlob(b => b ? res(b) : rej(new Error('No se pudo procesar la imagen')), 'image/jpeg', 0.86);
      };
      im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('No se pudo leer la imagen')); };
      im.src = url;
    });
  }
  async function subirFoto(file) {
    const c = client(); if (!c || !uid() || !file) return;
    st.ui.subiendo = true; st.error = ''; dibujar();
    try {
      const blob = await recortar(file);
      const path = `${uid()}/perfil-${Date.now()}.jpg`;
      const up = await c.storage.from('fotos-perfil').upload(path, blob, { contentType: 'image/jpeg', upsert: true });
      if (up.error) throw up.error;
      const pub = c.storage.from('fotos-perfil').getPublicUrl(path).data.publicUrl;
      await guardar({ foto_url: pub });
    } catch (e) { st.error = 'No se pudo subir la foto: ' + (e.message || e); }
    st.ui.subiendo = false; avisar();
  }
  async function pedirVinculo(jugador) {
    const c = client(); if (!c || !uid() || !jugador) return;
    const { data, error } = await c.from('vinculos').insert({ user_id: uid(), jugador }).select().maybeSingle();
    if (error) { st.error = /duplicate|unique/i.test(error.message) ? 'Ya tenés un pedido esperando aprobación.' : 'No se pudo enviar el pedido: ' + error.message; dibujar(); return; }
    st.vinculo = data; st.ui.buscando = false; avisar();
  }
  async function resolver(id, aprobar) {
    const c = client(); if (!c) return;
    const { error } = await c.rpc('resolver_vinculo', { p_id: id, p_aprobar: aprobar });
    if (error) { st.error = 'No se pudo resolver: ' + error.message; dibujar(); return; }
    await cargarPendientes(); avisar();
  }
  async function borrarCuenta() {
    const c = client(); if (!c) return;
    const { error } = await c.rpc('borrar_mi_cuenta');
    if (error) { st.error = 'No se pudo borrar la cuenta: ' + error.message; dibujar(); return; }
    await c.auth.signOut(); st.ui = { borrada: true }; avisar();
  }

  // ── Pantalla ──
  async function jugadoresDelClub() {
    try { const l = window.v3 && window.v3.ensureNido ? await window.v3.ensureNido() : []; return (l || []).map(p => p.nombre).filter(Boolean).sort((a, b) => a.localeCompare(b, 'es')); } catch (e) { return []; }
  }
  function avatar(p, cls) {
    const f = fotoDe(p);
    return f ? `<img class="${cls}" src="${esc(f)}" alt="">` : `<span class="${cls} ini">${esc(initials(p && p.nombre))}</span>`;
  }
  function vistaEntrar() {
    if (st.ui.enviado) return `<section class="v3p-card cu-card">
        <h2>Revisá tu mail</h2>
        <p>Te mandamos un link a <b>${esc(st.ui.enviado)}</b>. Abrilo desde este mismo celular o compu y vas a entrar directo. Si no lo ves, fijate en spam.</p>
        <button class="cu-btn ghost" data-cu="otro-mail">Usar otro mail</button>
      </section>`;
    return `<section class="v3p-card cu-card">
        ${st.ui.borrada ? '<p class="cu-ok">Tu cuenta se borró.</p>' : ''}
        <h2>Entrá a tu cuenta</h2>
        <p>Con tu cuenta podés poner tu foto, elegir tu equipo, jugar al Prode y al Gran DT, y votar la figura de cada partido.</p>
        <button class="cu-btn google" data-cu="google"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.4h6.5a5.6 5.6 0 0 1-2.4 3.6v3h3.9c2.2-2.1 3.5-5.1 3.5-8.7z"/><path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.1 0-5.8-2.1-6.7-5H1.3v3.1A12 12 0 0 0 12 24z"/><path fill="#FBBC05" d="M5.3 14.3a7.2 7.2 0 0 1 0-4.6V6.6h-4a12 12 0 0 0 0 10.8l4-3.1z"/><path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4A12 12 0 0 0 1.3 6.6l4 3.1c.9-2.9 3.6-4.9 6.7-4.9z"/></svg>Continuar con Google</button>
        <div class="cu-or"><span>o con tu mail</span></div>
        <form class="cu-mail" data-cu-form="mail">
          <label class="cu-sr" for="cu-mail-in">Tu mail</label>
          <input id="cu-mail-in" type="email" inputmode="email" autocomplete="email" placeholder="tu@mail.com" required>
          <button class="cu-btn" type="submit" ${st.ui.enviando ? 'disabled' : ''}>${st.ui.enviando ? 'Mandando…' : 'Mandarme el link'}</button>
        </form>
        <small class="cu-fine">Sin contraseña. Al entrar aceptás la <a href="/privacidad" target="_blank" rel="noopener">política de privacidad</a>.</small>
      </section>`;
  }
  function vistaVinculo() {
    const p = st.perfil || {};
    if (p.jugador) return `<div class="cu-badge"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="m5 12 5 5 9-10"/></svg>Jugador verificado · ${esc(p.jugador)}</div>`;
    if (st.vinculo && st.vinculo.estado === 'pendiente') return `<div class="cu-badge wait">Pedido enviado · ${esc(st.vinculo.jugador)} · esperando aprobación</div>`;
    const rech = st.vinculo && st.vinculo.estado === 'rechazado' ? `<p class="cu-fine">Tu pedido anterior (${esc(st.vinculo.jugador)}) no se aprobó.</p>` : '';
    if (!st.ui.buscando) return `${rech}<button class="cu-btn ghost sm" data-cu="buscar">¿Sos jugador del club? Vinculá tu ficha</button>`;
    const q = norm(st.ui.q || '');
    const lista = (st.ui.jugadores || []).filter(n => !q || norm(n).includes(q)).slice(0, 8);
    return `<div class="cu-search">
        <label class="cu-sr" for="cu-q">Buscá tu nombre</label>
        <input id="cu-q" data-cu-in="q" placeholder="Buscá tu nombre…" value="${esc(st.ui.q || '')}" autocomplete="off">
        <div class="cu-res">${lista.map(n => `<button data-cu="vincular" data-n="${esc(n)}">${esc(n)}</button>`).join('') || '<span class="cu-fine">No encontramos ese nombre.</span>'}</div>
        <button class="cu-link" data-cu="cancelar-buscar">Cancelar</button>
      </div>`;
  }
  // Ficha del plantel del jugador verificado: foto del club y números de El Nido
  function datosFicha(nombre) {
    const l = (window._nidoGetMerged && window._nidoGetMerged()) || null;
    if (Array.isArray(l) && l.length) return l.find(x => x.nombre === nombre) || false;
    if (!st.ui.cargandoFicha && window.v3 && window.v3.ensureNido) {
      st.ui.cargandoFicha = true;
      window.v3.ensureNido().then(() => { st.ui.cargandoFicha = false; dibujar(); }).catch(() => { st.ui.cargandoFicha = false; });
    }
    return null;
  }
  function vistaFicha() {
    const nombre = st.perfil && st.perfil.jugador; if (!nombre) return '';
    const d = datosFicha(nombre);
    const foto = (window._playerAvatarInner && window._playerAvatarInner(nombre)) || `<span class="ini">${esc(initials(nombre))}</span>`;
    const POS = { ARQ: 'Arquero', DEF: 'Defensor', DC: 'Defensor', LAT: 'Lateral', MC: 'Mediocampista', VOL: 'Volante', DEL: 'Delantero' };
    const num = (v, l) => `<div class="cu-st"><b>${v == null ? '–' : v}</b><span>${l}</span></div>`;
    const cuerpo = d === null ? '<p class="cu-fine">Cargando tus números…</p>'
      : d === false ? '<p class="cu-fine">Todavía no tenemos números cargados con tu nombre.</p>'
      : `<div class="cu-sts">${num(d.pj, 'Partidos')}${num(d.goles, 'Goles')}${num(d.asist, 'Asistencias')}${num(d.gmas, 'G+A')}${num(d.titulos, 'Títulos')}${num(d.vallas, 'Vallas invictas')}</div>`;
    const meta = d ? [d.pos ? (POS[d.pos] || d.pos) : '', ...(d.teams || []).map(t => 'Primera ' + t.toUpperCase())].filter(Boolean).join(' · ') : '';
    return `<h3 class="v3p-h3">Mi ficha en el club</h3>
      <section class="v3p-card cu-card cu-ficha">
        <div class="cu-fhead">
          <span class="cu-fph">${foto}</span>
          <span class="cu-ft"><b>${esc(nombre)}</b>${meta ? `<small>${esc(meta)}</small>` : ''}<small>Datos históricos de El Nido</small></span>
        </div>
        ${cuerpo}
        ${vistaFichaEditable()}
        <button class="cu-btn ghost" data-cu="ver-ficha">Ver mi ficha completa</button>
      </section>`;
  }
  // Apodo, número de camiseta y frase: se ven en tu perfil de jugador
  function vistaFichaEditable() {
    const p = st.perfil || {};
    if (!('apodo' in p) && !('frase' in p)) return '';
    if (!st.ui.editFicha) {
      const hay = p.apodo || p.camiseta != null || p.frase;
      if (!hay) return `<div class="cu-fed-cta">
          <span class="cu-fed-new">Nuevo</span>
          <span class="cu-fed-num">#</span>
          <div class="cu-fed-tx"><b>Completá tu ficha de jugador</b><p>Poné tu número de camiseta, tu apodo y una frase. Se ven en tu perfil, al lado de tu nombre, para todos los que lo visiten.</p></div>
          <button class="cu-btn" data-cu="editar-ficha">Completar mi ficha</button>
        </div>`;
      return `<div class="cu-fed"><p>${p.camiseta != null ? `<b>#${esc(p.camiseta)}</b> ` : ''}${p.apodo ? `"${esc(p.apodo)}" ` : ''}${p.frase ? `· ${esc(p.frase)}` : ''}</p>
        <button class="cu-link" data-cu="editar-ficha">Editar</button></div>`;
    }
    return `<form class="cu-fed-f" data-cu-form="ficha">
        <label>Apodo<input name="apodo" maxlength="30" value="${esc(p.apodo || '')}" placeholder="Opcional"></label>
        <label>Número<input name="camiseta" type="number" min="0" max="99" inputmode="numeric" value="${p.camiseta == null ? '' : esc(p.camiseta)}" placeholder="10"></label>
        <label class="w">Frase<input name="frase" maxlength="120" value="${esc(p.frase || '')}" placeholder="Algo que te represente"></label>
        <div class="w"><button class="cu-btn sm" type="submit">Guardar</button> <button class="cu-link" type="button" data-cu="cancelar-ficha">Cancelar</button></div>
      </form>`;
  }
  // Wrapped de la temporada: el del jugador verificado o, si no, el del club
  function vistaWrapped() {
    const w = window.csbWrapped; if (!w || (w.vigente && !w.vigente())) return '';
    const n = st.perfil && st.perfil.jugador;
    return `<button class="wr-banner cu-wr" type="button" data-cu="wrapped"><span class="wr-banner-art"><i></i><i></i><i></i></span>
      <span class="wr-banner-txt"><small>Temporada ${w.year}</small><b>${n ? 'Ver mi Wrapped' : 'Ver el Wrapped del club'}</b><span>${n ? 'Tu año en la cancha, en historias' : 'El año de Santa Bárbara, en historias'}</span></span>
      <span class="wr-banner-go">Ver ›</span></button>`;
  }
  function vistaPerfil() {
    const p = st.perfil || {};
    const mail = st.session.user.email || '';
    return `<section class="v3p-card cu-card cu-me">
        <div class="cu-ph">
          ${avatar(p, 'cu-avatar')}
          <label class="cu-cam" title="Cambiar foto" aria-label="Cambiar foto"><input type="file" accept="image/*" data-cu-file hidden><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg></label>
        </div>
        ${st.ui.subiendo ? '<span class="cu-fine">Subiendo foto…</span>' : (esSubida(p.foto_url) && p.jugador && fotoDe({ jugador: p.jugador }) ? '<button class="cu-link" data-cu="foto-club">Usar mi foto del plantel</button>' : '')}
        ${st.ui.editNombre
          ? `<form class="cu-name" data-cu-form="nombre"><label class="cu-sr" for="cu-nombre">Tu nombre</label><input id="cu-nombre" maxlength="60" value="${esc(p.nombre || '')}" required><button class="cu-btn sm" type="submit">Guardar</button></form>`
          : `<h2>${esc(p.nombre || 'Sin nombre')}</h2><button class="cu-link" data-cu="editar-nombre">Editar nombre</button>`}
        <span class="cu-fine">${esc(mail)}</span>
        ${vistaVinculo()}
      </section>
      ${vistaFicha()}
      ${vistaWrapped()}
      <h3 class="v3p-h3">Mi equipo</h3>
      <section class="v3p-list">
        <div class="v3p-item"><span>Equipo favorito</span>
          <div class="v3p-seg" role="group" aria-label="Equipo favorito">
            <button data-cu="equipo" data-v="a" class="${p.equipo !== 'b' ? 'on' : ''}">Primera A</button><button data-cu="equipo" data-v="b" class="${p.equipo === 'b' ? 'on' : ''}">Primera B</button>
          </div></div>
      </section>
      ${st.admin ? vistaAdmin() : ''}
      <h3 class="v3p-h3">Cuenta</h3>
      <section class="v3p-list">
        <button class="v3p-item" data-cu="salir"><span>Cerrar sesión</span></button>
        ${st.ui.confirmarBorrar
          ? `<div class="v3p-item cu-danger"><span>¿Seguro? Se borra tu perfil y tu foto, y no se puede deshacer.</span><span class="cu-row"><button class="cu-btn sm ghost" data-cu="no-borrar">No</button><button class="cu-btn sm red" data-cu="si-borrar">Sí, borrar</button></span></div>`
          : `<button class="v3p-item" data-cu="borrar"><span class="cu-red">Borrar mi cuenta</span></button>`}
      </section>`;
  }
  function vistaAdmin() {
    return `<h3 class="v3p-h3">Administrador · Pedidos de jugadores</h3>
      <section class="v3p-list">
        ${st.pendientes.length ? st.pendientes.map(x => `<div class="v3p-item cu-req">
            ${avatar(x.perfil, 'cu-mini')}
            <span class="cu-req-t"><b>${esc((x.perfil && x.perfil.nombre) || 'Sin nombre')}</b><small>quiere vincularse con <b>${esc(x.jugador)}</b></small></span>
            <span class="cu-row"><button class="cu-btn sm ghost" data-cu="rechazar" data-id="${x.id}">Rechazar</button><button class="cu-btn sm" data-cu="aprobar" data-id="${x.id}">Aprobar</button></span>
          </div>`).join('') : '<div class="v3p-item"><span class="cu-fine">No hay pedidos pendientes.</span></div>'}
      </section>`;
  }
  function dibujar() {
    if (!mountEl || !mountEl.isConnected) return;
    let html;
    if (!client()) html = `<section class="v3p-card cu-card"><h2>Cuentas</h2><p>No se pudo conectar con el servidor de cuentas. Probá recargar la página.</p></section>`;
    else if (!st.ready) html = `<section class="v3p-card cu-card"><div class="v3-skel"></div></section>`;
    else html = st.session ? vistaPerfil() : vistaEntrar();
    if (st.error) html = `<div class="cu-err" role="alert">${esc(st.error)}</div>` + html;
    const foco = document.activeElement && mountEl.contains(document.activeElement) ? document.activeElement.id : null;
    mountEl.innerHTML = html;
    if (foco) { const f = document.getElementById(foco); if (f) { f.focus(); if (f.setSelectionRange && f.value) f.setSelectionRange(f.value.length, f.value.length); } }
  }
  function onClick(e) {
    const b = e.target.closest('[data-cu]'); if (!b || !mountEl.contains(b)) return;
    const a = b.dataset.cu; st.error = '';
    if (a === 'google') entrarGoogle();
    else if (a === 'otro-mail') { st.ui.enviado = null; dibujar(); }
    else if (a === 'salir') salir();
    else if (a === 'editar-ficha') { st.ui.editFicha = true; dibujar(); }
    else if (a === 'cancelar-ficha') { st.ui.editFicha = false; dibujar(); }
    else if (a === 'editar-nombre') { st.ui.editNombre = true; dibujar(); const i = document.getElementById('cu-nombre'); if (i) i.focus(); }
    else if (a === 'equipo') guardar({ equipo: b.dataset.v }).then(ok => { if (ok) { try { localStorage.setItem('v3-sq', b.dataset.v); } catch (er) {} avisar(); } });
    else if (a === 'buscar') { st.ui.buscando = true; st.ui.q = ''; dibujar(); jugadoresDelClub().then(l => { st.ui.jugadores = l; dibujar(); const i = document.getElementById('cu-q'); if (i) i.focus(); }); }
    else if (a === 'cancelar-buscar') { st.ui.buscando = false; dibujar(); }
    else if (a === 'vincular') pedirVinculo(b.dataset.n);
    else if (a === 'aprobar' || a === 'rechazar') resolver(Number(b.dataset.id), a === 'aprobar');
    else if (a === 'foto-club') guardar({ foto_url: null }).then(ok => { if (ok) avisar(); });
    else if (a === 'wrapped') { const n = st.perfil && st.perfil.jugador; const w = window.csbWrapped; if (w) w.open(n ? w.slug(n) : null); }
    else if (a === 'ver-ficha') { const n = st.perfil && st.perfil.jugador; if (n && window.goToPlayer) window.goToPlayer(n); }
    else if (a === 'borrar') { st.ui.confirmarBorrar = true; dibujar(); }
    else if (a === 'no-borrar') { st.ui.confirmarBorrar = false; dibujar(); }
    else if (a === 'si-borrar') borrarCuenta();
  }
  function onSubmit(e) {
    const f = e.target.closest('[data-cu-form]'); if (!f || !mountEl.contains(f)) return;
    e.preventDefault(); st.error = '';
    if (f.dataset.cuForm === 'mail') entrarMail(f.querySelector('input').value);
    else if (f.dataset.cuForm === 'ficha') {
      const v = n => (f.querySelector(`[name="${n}"]`).value || '').trim();
      const num = v('camiseta'); const cam = num === '' ? null : Math.max(0, Math.min(99, parseInt(num, 10) || 0));
      guardar({ apodo: v('apodo').slice(0, 30) || null, camiseta: cam, frase: v('frase').slice(0, 120) || null })
        .then(ok => { if (ok) { st.ui.editFicha = false; avisar(); cargarFotosJugadores().catch(() => {}); } });
    }
    else if (f.dataset.cuForm === 'nombre') { const v = f.querySelector('input').value.trim(); if (v) guardar({ nombre: v.slice(0, 60) }).then(ok => { if (ok) { st.ui.editNombre = false; avisar(); } }); }
  }
  function onInput(e) {
    const i = e.target.closest('[data-cu-in="q"]'); if (i && mountEl.contains(i)) { st.ui.q = i.value; dibujar(); }
  }
  function onChange(e) {
    const f = e.target.closest('[data-cu-file]'); if (f && mountEl.contains(f) && f.files && f.files[0]) subirFoto(f.files[0]);
  }

  // ── API para el shell ──
  const api = {
    foto: fotoDe,
    mount(el) {
      if (!el) return;
      if (mountEl !== el) {
        mountEl = el;
        el.addEventListener('click', onClick); el.addEventListener('submit', onSubmit);
        el.addEventListener('input', onInput); el.addEventListener('change', onChange);
      }
      dibujar();
    },
    estado() { return { listo: st.ready, conectado: !!st.session, uid: st.session ? st.session.user.id : null, perfil: st.perfil, admin: st.admin }; },
    onChange(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    client,
  };
  window.csbCuenta = api;

  async function iniciar() {
    const c = client();
    if (!c) { st.ready = true; avisar(); return; }
    c.auth.onAuthStateChange((ev, session) => {
      st.session = session;
      // Fuera del callback (recomendación de Supabase: no esperar consultas adentro)
      setTimeout(() => { cargar().catch(() => {}).then(() => { st.ready = true; avisar(); }); }, 0);
    });
    const { data } = await c.auth.getSession();
    st.session = data.session;
    await cargar().catch(() => {});
    st.ready = true; avisar();
    cargarFotosJugadores().catch(() => {});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', iniciar); else iniciar();
})();
