/* =========================================================
   KIKI'S PIZZA — Panel del local
   Cola de pedidos, aceptación con tiempo sugerido según la carga,
   flujo Recibido → Preparando → Terminado (ticket) → Entregado,
   registro de ventas / gastos y exportaciones.
   ========================================================= */

(function () {
    const CFG = window.KIKIS_CONFIG;
    const MENU = window.KIKIS_MENU;
    const S = window.KStore;
    const T = window.KTicket;
    const $ = (s, el = document) => el.querySelector(s);
    const $$ = (s, el = document) => Array.from(el.querySelectorAll(s));
    const esc = S.escapar;
    const money = S.dinero;

    const SESION = 'kikis.sesionPanel';
    const MOTIVOS = ['Se acabó un ingrediente', 'Fuera de zona de entrega', 'Cocina saturada', 'Estamos por cerrar'];

    let aj = S.ajustes();
    let vista = 'cola';
    let selId = null;
    let conocidos = null;           // ids ya vistos (para avisar de nuevos)
    let estadosPrev = {};
    let fechaRegistro = S.fechaClave();

    /* =====================================================
       ACCESO CON PIN
       ===================================================== */

    function pinHash() { return S.leer(S.K.PIN, null); }

    function sesionValida() {
        try {
            const s = JSON.parse(sessionStorage.getItem(SESION) || 'null');
            return Boolean(pinHash() && s && s.exp > Date.now() && s.h === pinHash().slice(0, 16));
        } catch (e) { return false; }
    }

    function iniciarGate() {
        if (!S.demoLocal()) {
            $('#gateForm').querySelectorAll('input, button').forEach(el => el.disabled = true);
            $('#gateMsg').textContent = 'Panel de demostración deshabilitado fuera de localhost. Se requiere autenticación en servidor.';
            $('#gateForm').addEventListener('submit', e => e.preventDefault());
            return;
        }
        if (sesionValida()) { entrar(); return; }
        const input = $('#pinInput');
        const msg = $('#gateMsg');
        if (!pinHash()) msg.textContent = 'Primer uso local: crea un PIN de 6 a 8 dígitos para la demostración. No uses una contraseña real.';
        $('#pinPad').addEventListener('click', e => {
            const b = e.target.closest('button');
            if (!b || b.type === 'submit') return;
            if (b.dataset.k === 'del') input.value = input.value.slice(0, -1);
            else if (input.value.length < 8) input.value += b.textContent;
            input.focus();
        });
        $('#gateForm').addEventListener('submit', e => {
            e.preventDefault();
            if (!pinHash()) {
                if (!/^\d{6,8}$/.test(input.value)) { msg.textContent = 'Elige un PIN de 6 a 8 dígitos.'; return; }
                if (!S.escribir(S.K.PIN, S.sha256('kikis:' + input.value))) { msg.textContent = 'No se pudo guardar el PIN de demostración.'; return; }
            }
            const bloqueo = Number(sessionStorage.getItem('kikis.bloqueoPin') || 0);
            if (bloqueo > Date.now()) {
                msg.textContent = `Demasiados intentos. Espera ${Math.ceil((bloqueo - Date.now()) / 1000)} s.`;
                return;
            }
            if (S.sha256('kikis:' + input.value) === pinHash()) {
                sessionStorage.removeItem('kikis.intentosPin');
                sessionStorage.setItem(SESION, JSON.stringify({ exp: Date.now() + 12 * 3600e3, h: pinHash().slice(0, 16) }));
                entrar();
            } else {
                const n = Number(sessionStorage.getItem('kikis.intentosPin') || 0) + 1;
                sessionStorage.setItem('kikis.intentosPin', n);
                if (n >= 5) {
                    sessionStorage.setItem('kikis.bloqueoPin', Date.now() + 60000);
                    sessionStorage.setItem('kikis.intentosPin', 0);
                    msg.textContent = 'PIN incorrecto. Bloqueado por 1 minuto.';
                } else {
                    msg.textContent = `PIN incorrecto (${n}/5)`;
                }
                input.value = '';
                $('.gate-box').classList.remove('shake'); void $('.gate-box').offsetWidth; $('.gate-box').classList.add('shake');
            }
        });
    }

    function bloquear() {
        sessionStorage.removeItem(SESION);
        location.reload();
    }

    let iniciado = false;
    function entrar() {
        $('#gate').remove();
        $('#app').hidden = false;
        if (iniciado) return;
        iniciado = true;
        conocidos = new Set(S.pedidos().map(p => p.id));
        S.pedidos().forEach(p => { estadosPrev[p.id] = p.estado; });
        eventos();
        renderTodo();
        S.alCambiar(alCambiarDatos);
        setInterval(tic, 1000);
        setInterval(recordatorio, 30000);
        setInterval(() => { if (vista === 'cola') renderCola(); }, 30000);
    }

    /* =====================================================
       CÁLCULOS
       ===================================================== */

    function piezas(p) { return p.items.reduce((s, i) => s + i.cantidad, 0); }

    function enCocina() { return S.pedidos().filter(p => ['aceptada', 'preparando'].includes(p.estado)); }

    function cargaMin() {
        const ahora = Date.now();
        return enCocina().reduce((s, p) => s + Math.max(0, ((p.eta ? p.eta.listo : ahora) - ahora) / 60000), 0);
    }

    function sugerencia(p) {
        const tc = aj.tiemposCategoria;
        const base = Math.max(...p.items.map(i => tc[i.cat] || 10));
        const prep = base + Math.max(0, piezas(p) - 1) * aj.minutosPorPiezaExtra;
        const espera = cargaMin() / Math.max(1, aj.capacidad);
        const min = Math.max(10, Math.ceil((prep + espera) / 5) * 5);
        return { min, prep: Math.round(prep), espera: Math.round(espera) };
    }

    function minutosDesde(ts) { return Math.floor((Date.now() - ts) / 60000); }

    function hace(ts) {
        const m = minutosDesde(ts);
        if (m < 1) return 'ahora';
        if (m < 60) return `hace ${esc(m)} min`;
        return `hace ${Math.floor(m / 60)} h ${m % 60} min`;
    }

    function restante(p) {
        if (!p.eta) return null;
        return Math.round((p.eta.listo - Date.now()) / 60000);
    }

    function tsEstado(p, estado) {
        const h = (p.historial || []).filter(x => x.estado === estado).pop();
        return h ? h.ts : null;
    }

    function mapsUrl(d) {
        if (!d) return '';
        if (d.lat != null && d.lng != null && Number.isFinite(Number(d.lat)) && Number.isFinite(Number(d.lng))) return `https://www.google.com/maps?q=${Number(d.lat)},${Number(d.lng)}`;
        return 'https://www.google.com/maps/search/' + encodeURIComponent(`${d.calle}, ${d.colonia}, Moroleón, Guanajuato`);
    }

    function telFmt(t) {
        const d = String(t).replace(/\D/g, '');
        return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : t;
    }

    /* =====================================================
       COLA
       ===================================================== */

    function columnas() {
        const todos = S.pedidos();
        return {
            nuevos: todos.filter(p => p.estado === 'pendiente').sort((a, b) => a.creado - b.creado),
            cocina: todos.filter(p => ['aceptada', 'preparando'].includes(p.estado)).sort((a, b) => (a.eta ? a.eta.listo : 0) - (b.eta ? b.eta.listo : 0)),
            listos: todos.filter(p => p.estado === 'terminada').sort((a, b) => (tsEstado(a, 'terminada') || 0) - (tsEstado(b, 'terminada') || 0))
        };
    }

    function htmlItems(p) {
        return `<ul class="items">${p.items.map(i => `
            <li><span class="qty">${esc(i.cantidad)}×</span><div><b>${esc(i.nombre)}</b>${(i.resumen || []).length ? `<small>${i.resumen.map(r => {
                const cls = r.startsWith('Sin:') ? 'mod-sin' : r.startsWith('Extra:') || r.startsWith('Con:') ? 'mod-extra' : r.startsWith('Nota:') ? 'mod-nota' : '';
                return `<span class="${cls}">${esc(r)}</span>`;
            }).join('')}</small>` : ''}</div><span class="li-price">${money(i.unit * i.cantidad)}</span></li>`).join('')}</ul>`;
    }

    function htmlEntrega(p) {
        if (p.entrega.tipo !== 'domicilio') {
            return `<div class="entrega recoger"><b>🏪 Recoge en tienda</b></div>`;
        }
        const d = p.entrega.direccion || {};
        return `<div class="entrega domicilio">
            <div><b>📍 ${esc(d.calle)}</b><span>${esc(d.colonia)}</span>${d.referencias ? `<em>Ref: ${esc(d.referencias)}</em>` : ''}</div>
            <a class="mini-btn" href="${mapsUrl(d)}" target="_blank" rel="noopener" title="Abrir en Google Maps">🗺️ Mapa${d.lat ? ' GPS' : ''}</a>
        </div>`;
    }

    function htmlPago(p) {
        return `<div class="pago">💵 <b>${money(p.total)}</b>${p.entrega.tipo === 'domicilio' && !p.envio ? ' <small>+ envío</small>' : ''}
            ${p.pago && p.pago.cambio ? `<span class="cambio">paga con ${money(p.pago.pagaCon)} → <b>cambio ${money(p.pago.cambio)}</b></span>` : '<span class="cambio">pago exacto</span>'}</div>`;
    }

    function tarjeta(p) {
        const dom = p.entrega.tipo === 'domicilio';
        const cab = `
            <header class="oc-head">
                <span class="oc-folio">#${esc(p.folio)}</span>
                <span class="oc-tipo ${dom ? 'is-dom' : 'is-rec'}">${dom ? '🛵 Domicilio' : '🏪 Recoger'}</span>
                <span class="oc-time" data-desde="${esc(p.creado)}">${hace(p.creado)}</span>
            </header>
            <div class="oc-cliente"><b>${esc(p.cliente.nombre)}</b><a href="tel:${esc(p.cliente.telefono)}">📞 ${esc(telFmt(p.cliente.telefono))}</a></div>`;
        const cuerpo = `${htmlItems(p)}${p.notas ? `<p class="oc-notas">💬 ${esc(p.notas)}</p>` : ''}${htmlEntrega(p)}${htmlPago(p)}`;
        let acciones = '';

        if (p.estado === 'pendiente') {
            const sg = sugerencia(p);
            const presets = aj.presets.slice(0, 6);
            acciones = `
                <div class="oc-accept">
                    <button type="button" class="act act-main" data-act="aceptar" data-min="${esc(sg.min)}" title="Enter">
                        ✓ Aceptar · ${esc(sg.min)} min <small>sugerido (prep ${sg.prep} + cola ${sg.espera})</small>
                    </button>
                    <div class="presets">${presets.map((m, i) => `<button type="button" class="preset ${m === sg.min ? 'is-sug' : ''}" data-act="aceptar" data-min="${esc(m)}" title="Tecla ${i + 1}"><kbd>${i + 1}</kbd>${esc(m)}′</button>`).join('')}</div>
                    <button type="button" class="act act-reject" data-act="rechazar" title="X">✕ Rechazar <kbd>X</kbd></button>
                </div>`;
        } else if (p.estado === 'aceptada' || p.estado === 'preparando') {
            const r = restante(p);
            const total = p.eta ? p.eta.minutos : 15;
            const pct = p.eta ? Math.min(100, Math.max(0, 100 - (r / total) * 100)) : 0;
            acciones = `
                <div class="oc-timer ${r < 0 ? 'is-late' : r <= 3 ? 'is-soon' : ''}" data-eta="${esc(p.eta ? p.eta.listo : '')}" data-total="${esc(total)}">
                    <div class="tm-num"><b>${r < 0 ? '+' + Math.abs(r) : r}</b><small>${r < 0 ? 'min tarde' : 'min restantes'}</small></div>
                    <div class="tm-bar"><span style="width:${esc(pct)}%"></span></div>
                    <div class="tm-adj">
                        <button type="button" class="mini-btn" data-act="menos" title="−">−5</button>
                        <span>listo ${p.eta ? S.hora(p.eta.listo) : ''}</span>
                        <button type="button" class="mini-btn" data-act="mas" title="+">+5</button>
                    </div>
                </div>
                <div class="oc-actions">
                    ${p.estado === 'aceptada'
                        ? `<button type="button" class="act act-cook" data-act="preparar">🔥 Preparar <kbd>P</kbd></button>`
                        : `<span class="badge-cook">🔥 En el horno</span>`}
                    <button type="button" class="act act-main" data-act="terminar">✓ Terminar + ticket <kbd>T</kbd></button>
                </div>`;
        } else if (p.estado === 'terminada') {
            const tt = tsEstado(p, 'terminada');
            acciones = `
                <p class="oc-ready">${dom ? `🛵 Sale a domicilio · reparto ~${esc(aj.tiempoReparto)} min` : '🏪 Esperando al cliente en mostrador'} · listo ${tt ? S.hora(tt) : ''}</p>
                <div class="oc-actions">
                    <button type="button" class="act act-ghost" data-act="ticket">🖨️ Ticket <kbd>I</kbd></button>
                    <button type="button" class="act act-main" data-act="entregar">✓ Entregado <kbd>E</kbd></button>
                </div>`;
        }

        return `<article class="oc estado-${esc(p.estado)} ${p.id === selId ? 'is-sel' : ''} ${p.estado === 'pendiente' && minutosDesde(p.creado) >= 3 ? 'is-waiting' : ''}" data-id="${esc(p.id)}" tabindex="-1">
            ${cab}${cuerpo}${acciones}</article>`;
    }

    function renderCola() {
        const c = columnas();
        const vacio = (txt) => `<p class="col-empty">${txt}</p>`;
        const todosIds = [...c.nuevos, ...c.cocina, ...c.listos].map(p => p.id);
        if (selId && !todosIds.includes(selId)) selId = null;
        if (!selId && todosIds.length) selId = todosIds[0];

        $('#colNuevos').innerHTML = c.nuevos.length ? c.nuevos.map(tarjeta).join('') : vacio('Sin pedidos nuevos. Te avisamos con sonido cuando llegue uno. 🔔');
        $('#colCocina').innerHTML = c.cocina.length ? c.cocina.map(tarjeta).join('') : vacio('Nada en cocina.');
        $('#colListos').innerHTML = c.listos.length ? c.listos.map(tarjeta).join('') : vacio('Nada pendiente de entregar.');
        $('#cntNuevos').textContent = c.nuevos.length;
        $('#cntCocina').textContent = c.cocina.length;
        $('#cntListos').textContent = c.listos.length;
        $('[data-col="nuevos"]').classList.toggle('has-new', c.nuevos.length > 0);
        renderCarga();
        document.title = (c.nuevos.length ? `(${c.nuevos.length}) 🔔 ` : '') + "Panel del local · Kiki's Pizza";
    }

    function renderCarga() {
        const n = enCocina().length;
        const carga = Math.round(cargaMin());
        const espera = Math.round(carga / Math.max(1, aj.capacidad));
        const nivel = espera >= 30 ? 'alta' : espera >= 15 ? 'media' : 'baja';
        $('#cargaTxt').className = 'tb-load carga-' + nivel;
        $('#cargaTxt').innerHTML = `<b>${n}</b> en cocina · <b>${carga}</b> min de trabajo · nuevo pedido espera <b>~${espera}</b> min`;
    }

    function renderTodo() {
        aj = S.ajustes();
        $('#recibiendoChk').checked = !!aj.recibiendo;
        $('#recibiendoTxt').textContent = aj.recibiendo ? 'Recibiendo pedidos' : 'Pedidos en pausa';
        $('.tb-switch').classList.toggle('is-off', !aj.recibiendo);
        $('#sonidoBtn').textContent = aj.sonido ? '🔔' : '🔕';
        if (vista === 'cola') renderCola(); else renderRegistro();
    }

    /* Actualiza cada segundo solo los textos de tiempo (barato) */
    function tic() {
        $('#relojTxt').textContent = new Date().toLocaleString('es-MX', { timeZone: CFG.negocio.zonaHoraria, weekday: 'long', hour: 'numeric', minute: '2-digit', second: '2-digit' });
        if (vista !== 'cola') return;
        $$('[data-desde]').forEach(el => { el.textContent = hace(Number(el.dataset.desde)); });
        $$('.oc-timer[data-eta]').forEach(el => {
            if (!el.dataset.eta) return;
            const r = Math.round((Number(el.dataset.eta) - Date.now()) / 60000);
            const total = Number(el.dataset.total);
            el.querySelector('.tm-num b').textContent = r < 0 ? '+' + Math.abs(r) : r;
            el.querySelector('.tm-num small').textContent = r < 0 ? 'min tarde' : 'min restantes';
            el.querySelector('.tm-bar span').style.width = Math.min(100, Math.max(0, 100 - (r / total) * 100)) + '%';
            el.classList.toggle('is-late', r < 0);
            el.classList.toggle('is-soon', r >= 0 && r <= 3);
        });
    }

    /* =====================================================
       ACCIONES
       ===================================================== */

    function aceptar(id, min) {
        min = Math.max(1, Number(min) || sugerencia(S.pedido(id)).min);
        const p = S.actualizarPedido(id, x => {
            if (x.estado !== 'pendiente') return x;
            const ahora = Date.now();
            x.estado = 'aceptada';
            x.eta = { minutos: min, aceptado: ahora, listo: ahora + min * 60000 };
            return x;
        });
        if (p && p.estado === 'aceptada') toast(`#${esc(p.folio)} aceptado · ${min} min`, 'ok');
        else toast('Ese pedido ya no está pendiente (¿lo canceló el cliente?)', 'err');
        siguienteSeleccion(id);
        renderCola();
    }

    function rechazar(id, motivo) {
        const p = S.actualizarPedido(id, x => { if (x.estado === 'pendiente') { x.estado = 'rechazada'; x.motivoRechazo = motivo; } return x; });
        if (p) toast(`#${esc(p.folio)} rechazado`, 'err');
        siguienteSeleccion(id);
        cerrarDlg();
        renderCola();
    }

    function preparar(id) {
        const p = S.actualizarPedido(id, x => { if (x.estado === 'aceptada') x.estado = 'preparando'; return x; });
        if (p) toast(`#${esc(p.folio)} en preparación`, 'ok');
        renderCola();
    }

    function ajustarTiempo(id, delta) {
        const p = S.actualizarPedido(id, x => {
            if (!x.eta || !['aceptada', 'preparando'].includes(x.estado)) return x;
            x.eta.minutos = Math.max(1, x.eta.minutos + delta);
            x.eta.listo += delta * 60000;
            return x;
        });
        if (p && p.eta) toast(`#${esc(p.folio)}: listo a las ${S.hora(p.eta.listo)}`);
        renderCola();
    }

    async function terminar(id) {
        const p = S.actualizarPedido(id, x => {
            if (x.estado === 'pendiente') {
                const ahora = Date.now();
                x.eta = { minutos: 0, aceptado: ahora, listo: ahora };
            }
            if (['pendiente', 'aceptada', 'preparando'].includes(x.estado)) x.estado = 'terminada';
            return x;
        });
        if (!p) return;
        const texto = T.generarTexto(p, aj.ticket.ancho);
        guardarTicket(p, texto);
        toast(`#${esc(p.folio)} terminado · ticket generado`, 'ok');
        renderCola();
        await salidaTicket(p, texto);
    }

    function guardarTicket(p, texto) {
        const tickets = S.leer(S.K.TICKETS, []).filter(t => t.id !== p.id);
        tickets.push({ id: p.id, folio: p.folio, fecha: p.fecha, ts: Date.now(), total: p.total, tipo: p.entrega.tipo, texto });
        S.escribir(S.K.TICKETS, tickets);
    }

    function nombreTxt(p) { return `ticket-${p.fecha}-${esc(p.folio)}.txt`; }

    async function salidaTicket(p, texto, forzarImprimir = false) {
        const modo = forzarImprimir ? 'imprimir' : aj.ticket.modo;
        if (modo === 'txt' || modo === 'ambos') T.descargar(texto, nombreTxt(p));
        if (modo === 'imprimir' || modo === 'ambos') await T.imprimir(texto, aj.ticket.ancho);
    }

    function reimprimir(id) {
        const p = S.pedido(id);
        if (!p) return;
        const t = S.leer(S.K.TICKETS, []).find(x => x.id === id);
        const texto = t ? t.texto : T.generarTexto(p, aj.ticket.ancho);
        if (!t) guardarTicket(p, texto);
        abrirDlg(`
            <h3>Ticket #${esc(p.folio)}</h3>
            <pre class="ticket-prev">${esc(texto)}</pre>
            <div class="dlg-actions">
                <button type="button" class="act act-ghost" data-dl="txt">⬇️ Guardar .txt</button>
                <button type="button" class="act act-main" data-dl="print">🖨️ Imprimir</button>
            </div>`, box => {
            box.addEventListener('click', e => {
                const b = e.target.closest('[data-dl]');
                if (!b) return;
                if (b.dataset.dl === 'txt') T.descargar(texto, nombreTxt(p));
                else T.imprimir(texto, aj.ticket.ancho);
            });
        });
    }

    function entregar(id) {
        const p = S.actualizarPedido(id, x => { if (x.estado === 'terminada') x.estado = 'entregada'; return x; });
        if (p) toast(`#${esc(p.folio)} entregado ✔`, 'ok');
        siguienteSeleccion(id);
        renderCola();
    }

    function dlgRechazo(id) {
        const p = S.pedido(id);
        if (!p || p.estado !== 'pendiente') return;
        abrirDlg(`
            <h3>Rechazar pedido #${esc(p.folio)}</h3>
            <p class="muted">El cliente verá el motivo en su seguimiento.</p>
            <div class="motivos">${MOTIVOS.map((m, i) => `<button type="button" class="act act-ghost" data-motivo="${esc(m)}"><kbd>${i + 1}</kbd> ${esc(m)}</button>`).join('')}</div>
            <form class="motivo-otro"><input class="inp" name="otro" maxlength="120" placeholder="Otro motivo…"><button class="act act-reject" type="submit">Rechazar</button></form>`,
            box => {
                box.addEventListener('click', e => { const b = e.target.closest('[data-motivo]'); if (b) rechazar(id, b.dataset.motivo); });
                box.querySelector('form').addEventListener('submit', e => { e.preventDefault(); rechazar(id, e.target.otro.value.trim() || 'Sin motivo especificado'); });
                box.dataset.motivos = id;
            });
    }

    function accionPrincipal(id) {
        const p = S.pedido(id);
        if (!p) return;
        if (p.estado === 'pendiente') aceptar(id, sugerencia(p).min);
        else if (p.estado === 'aceptada') preparar(id);
        else if (p.estado === 'preparando') terminar(id);
        else if (p.estado === 'terminada') entregar(id);
    }

    function siguienteSeleccion(id) {
        const orden = Object.values(columnas()).flat().map(p => p.id);
        const i = orden.indexOf(id);
        selId = orden[i + 1] || orden[i - 1] || null;
    }

    /* =====================================================
       REGISTRO: ventas, productos, gastos, exportaciones
       ===================================================== */

    function datosDia(fecha) {
        const todos = S.pedidos().filter(p => p.fecha === fecha);
        const vendidos = todos.filter(p => ['terminada', 'entregada'].includes(p.estado));
        const gastos = S.leer(S.K.GASTOS, []).filter(g => g.fecha === fecha);
        const productos = {};
        vendidos.forEach(p => p.items.forEach(i => {
            const tam = (i.resumen || []).find(r => r.startsWith('Tamaño '));
            const extra = (i.resumen || []).find(r => r.startsWith('Proteína:') || r.startsWith('Salsa:'));
            const clave = i.nombre + (tam ? ' · ' + tam.replace('Tamaño ', '') : '') + (extra ? ' · ' + extra.split(': ')[1] : '');
            productos[clave] = productos[clave] || { nombre: clave, cat: i.cat, cantidad: 0, importe: 0 };
            productos[clave].cantidad += i.cantidad;
            productos[clave].importe += i.unit * i.cantidad;
        }));
        const ingresos = vendidos.reduce((s, p) => s + p.total, 0);
        const egresos = gastos.reduce((s, g) => s + g.monto, 0);
        return {
            todos, vendidos, gastos,
            productos: Object.values(productos).sort((a, b) => b.cantidad - a.cantidad),
            ingresos, egresos,
            rechazados: todos.filter(p => p.estado === 'rechazada').length,
            cancelados: todos.filter(p => p.estado === 'cancelada').length,
            domicilio: vendidos.filter(p => p.entrega.tipo === 'domicilio').length
        };
    }

    const ESTADO_TXT = { pendiente: 'Nuevo', aceptada: 'Recibido', preparando: 'Preparando', terminada: 'Terminado', entregada: 'Entregado', rechazada: 'Rechazado', cancelada: 'Cancelado' };

    function renderRegistro() {
        const d = datosDia(fechaRegistro);
        const prom = d.vendidos.length ? d.ingresos / d.vendidos.length : 0;
        $('#vistaRegistro').innerHTML = `
            <div class="rg-head">
                <h2>Registro del día</h2>
                <input type="date" class="inp" id="rgFecha" value="${fechaRegistro}">
                <div class="rg-exports">
                    <button type="button" class="act act-ghost" data-exp="ventas">⬇️ Ventas CSV</button>
                    <button type="button" class="act act-ghost" data-exp="productos">⬇️ Productos CSV</button>
                    <button type="button" class="act act-ghost" data-exp="gastos">⬇️ Gastos CSV</button>
                    <button type="button" class="act act-ghost" data-exp="tickets">⬇️ Tickets TXT</button>
                    <button type="button" class="act act-ghost" data-exp="respaldo">💾 Respaldo</button>
                    <label class="act act-ghost file-btn">📂 Importar<input type="file" accept=".json" id="importInput" hidden></label>
                </div>
            </div>

            <div class="kpis">
                <div class="kpi kpi-green"><small>Ingresos</small><b>${money(d.ingresos)}</b><span>${d.vendidos.length} pedidos terminados</span></div>
                <div class="kpi kpi-red"><small>Gastos</small><b>${money(d.egresos)}</b><span>${d.gastos.length} movimientos</span></div>
                <div class="kpi"><small>Balance</small><b class="${d.ingresos - d.egresos < 0 ? 'neg' : ''}">${money(d.ingresos - d.egresos)}</b><span>ingresos − gastos</span></div>
                <div class="kpi"><small>Ticket promedio</small><b>${money(Math.round(prom))}</b><span>${d.domicilio} a domicilio · ${d.vendidos.length - d.domicilio} en tienda</span></div>
                <div class="kpi"><small>No concretados</small><b>${d.rechazados + d.cancelados}</b><span>${d.rechazados} rechazados · ${d.cancelados} cancelados</span></div>
            </div>

            <div class="rg-grid">
                <section class="rg-card rg-wide">
                    <h3>Pedidos</h3>
                    ${d.todos.length ? `<div class="tbl-wrap"><table class="tbl">
                        <thead><tr><th>Folio</th><th>Hora</th><th>Cliente</th><th>Tipo</th><th>Estado</th><th class="num">Total</th><th></th></tr></thead>
                        <tbody>${d.todos.slice().reverse().map(p => `
                            <tr class="row-${esc(p.estado)}">
                                <td><b>#${esc(p.folio)}</b></td><td>${S.hora(p.creado)}</td><td>${esc(p.cliente.nombre)}</td>
                                <td>${p.entrega.tipo === 'domicilio' ? '🛵' : '🏪'}</td><td>${ESTADO_TXT[p.estado]}</td>
                                <td class="num">${money(p.total)}</td>
                                <td>${['terminada', 'entregada'].includes(p.estado) ? `<button type="button" class="mini-btn" data-ticket="${esc(p.id)}">🧾</button>` : ''}</td>
                            </tr>`).join('')}</tbody></table></div>` : '<p class="muted">Sin pedidos este día.</p>'}
                </section>

                <section class="rg-card">
                    <h3>Productos vendidos <small>(base para inventario)</small></h3>
                    ${d.productos.length ? `<table class="tbl">
                        <thead><tr><th>Producto</th><th class="num">Cant.</th><th class="num">Importe</th></tr></thead>
                        <tbody>${d.productos.map(x => `<tr><td>${esc(x.nombre)}</td><td class="num"><b>${esc(x.cantidad)}</b></td><td class="num">${money(x.importe)}</td></tr>`).join('')}</tbody>
                    </table>` : '<p class="muted">Aún no hay ventas terminadas.</p>'}
                </section>

                <section class="rg-card">
                    <h3>Gastos</h3>
                    <form class="gasto-form" id="gastoForm">
                        <input class="inp" name="concepto" required placeholder="Concepto (ej. queso, gas)">
                        <select class="inp" name="categoria">
                            <option>Insumos</option><option>Gas / leña</option><option>Sueldos</option><option>Reparto</option><option>Servicios</option><option>Otro</option>
                        </select>
                        <input class="inp" name="monto" type="number" min="0" step="0.01" required placeholder="$ Monto">
                        <button class="act act-main" type="submit">＋ Agregar</button>
                    </form>
                    ${d.gastos.length ? `<table class="tbl">
                        <tbody>${d.gastos.map(g => `<tr><td>${esc(g.concepto)}<small class="muted"> · ${esc(g.categoria)}</small></td><td class="num">${money(g.monto)}</td>
                            <td><button type="button" class="mini-btn" data-borrar-gasto="${esc(g.id)}" title="Borrar">✕</button></td></tr>`).join('')}</tbody>
                    </table>` : '<p class="muted">Sin gastos capturados.</p>'}
                </section>
            </div>
            <p class="rg-foot">Los datos se guardan en este navegador. Descarga un respaldo con frecuencia.
                <button type="button" class="link-btn" id="limpiarBtn">Limpiar días anteriores…</button></p>`;
    }

    function csv(filas) {
        return '﻿' + filas.map(f => f.map(v => {
            const raw = String(v ?? '');
            const s = /^[\s\u0000-\u001f]*[=+@-]|^[\t\r\n]/.test(raw) ? "'" + raw : raw;
            return /[",\r\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
        }).join(',')).join('\n');
    }

    function exportar(tipo) {
        const d = datosDia(fechaRegistro);
        const f = fechaRegistro;
        if (tipo === 'ventas') {
            T.descargar(csv([
                ['fecha', 'folio', 'hora', 'estado', 'tipo', 'cliente', 'telefono', 'direccion', 'productos', 'piezas', 'subtotal', 'envio', 'total', 'paga_con', 'cambio', 'minutos_prometidos'],
                ...d.todos.map(p => [p.fecha, p.folio, S.hora(p.creado), p.estado, p.entrega.tipo, p.cliente.nombre, p.cliente.telefono,
                    p.entrega.direccion ? `${p.entrega.direccion.calle}, ${p.entrega.direccion.colonia}` : '',
                    p.items.map(i => `${esc(i.cantidad)}x ${i.nombre}${i.resumen.length ? ' (' + i.resumen.join('; ') + ')' : ''}`).join(' | '),
                    piezas(p), p.subtotal, p.envio, p.total, p.pago.pagaCon, p.pago.cambio, p.eta ? p.eta.minutos : ''])
            ]), `ventas-${f}.csv`);
        } else if (tipo === 'productos') {
            T.descargar(csv([['fecha', 'producto', 'categoria', 'cantidad', 'importe'], ...d.productos.map(x => [f, x.nombre, x.cat, x.cantidad, x.importe])]), `productos-${f}.csv`);
        } else if (tipo === 'gastos') {
            T.descargar(csv([['fecha', 'hora', 'concepto', 'categoria', 'monto'], ...d.gastos.map(g => [g.fecha, S.hora(g.ts), g.concepto, g.categoria, g.monto])]), `gastos-${f}.csv`);
        } else if (tipo === 'tickets') {
            const tk = S.leer(S.K.TICKETS, []).filter(t => t.fecha === f);
            if (!tk.length) { toast('No hay tickets en esta fecha', 'err'); return; }
            T.descargar(tk.map(t => t.texto).join('\n\n\n'), `tickets-${f}.txt`);
        } else if (tipo === 'respaldo') {
            const data = {};
            [S.K.PEDIDOS, S.K.TICKETS, S.K.GASTOS, S.K.AJUSTES, S.K.FOLIO].forEach(k => { data[k] = S.leer(k, null); });
            T.descargar(JSON.stringify({ app: 'kikis-panel', version: 1, exportado: new Date().toISOString(), data }, null, 1), `respaldo-kikis-${S.fechaClave()}.json`);
        }
    }

    function importar(file) {
        const r = new FileReader();
        r.onload = () => {
            try {
                const j = JSON.parse(r.result);
                if (j.app !== 'kikis-panel') throw new Error('formato');
                if (!confirm('Esto reemplaza los pedidos, tickets y gastos actuales por los del respaldo. ¿Continuar?')) return;
                Object.entries(j.data).forEach(([k, v]) => { if (v !== null) S.escribir(k, v); });
                toast('Respaldo importado', 'ok');
                renderTodo();
            } catch (e) { toast('El archivo no es un respaldo válido', 'err'); }
        };
        r.readAsText(file);
    }

    function limpiarAnteriores() {
        const hoy = S.fechaClave();
        const viejos = S.pedidos().filter(p => p.fecha < hoy && !['pendiente', 'aceptada', 'preparando', 'terminada'].includes(p.estado));
        if (!viejos.length) { toast('No hay datos de días anteriores'); return; }
        if (!confirm(`Se borrarán ${viejos.length} pedidos y sus tickets de días anteriores de este navegador.\n¿Ya descargaste tu respaldo?`)) return;
        const ids = new Set(viejos.map(p => p.id));
        S.guardarPedidos(S.pedidos().filter(p => !ids.has(p.id)));
        S.escribir(S.K.TICKETS, S.leer(S.K.TICKETS, []).filter(t => !ids.has(t.id)));
        toast('Datos anteriores eliminados', 'ok');
        renderRegistro();
    }

    /* =====================================================
       AJUSTES
       ===================================================== */

    function dlgAjustes() {
        const a = S.ajustes();
        const cats = MENU.categorias;
        abrirDlg(`
            <h3>Ajustes del panel</h3>
            <form id="ajForm" class="aj-form">
                <fieldset>
                    <legend>Cocina y tiempos</legend>
                    <label>Órdenes en paralelo <input class="inp" type="number" name="capacidad" min="1" max="10" value="${a.capacidad}"></label>
                    <label>Tiempos rápidos (6, en min) <input class="inp" name="presets" value="${a.presets.join(', ')}"></label>
                    <label>Min. por pieza adicional <input class="inp" type="number" name="minutosPorPiezaExtra" min="0" max="15" value="${a.minutosPorPiezaExtra}"></label>
                    <label>Reparto a domicilio (min) <input class="inp" type="number" name="tiempoReparto" min="0" max="90" value="${a.tiempoReparto}"></label>
                    <div class="aj-cats">${cats.map(c => `<label>${c.icono} ${c.nombre}<input class="inp" type="number" min="1" max="90" name="cat_${c.id}" value="${esc(a.tiemposCategoria[c.id] || 10)}"></label>`).join('')}</div>
                    <p class="muted">Sugerido = tiempo base de la categoría más lenta + piezas extra + (carga en cocina ÷ órdenes en paralelo), redondeado a 5 min.</p>
                </fieldset>
                <fieldset>
                    <legend>Ticket al terminar</legend>
                    <label>Acción
                        <select class="inp" name="modo">
                            <option value="imprimir" ${a.ticket.modo === 'imprimir' ? 'selected' : ''}>Imprimir (impresora predeterminada)</option>
                            <option value="txt" ${a.ticket.modo === 'txt' ? 'selected' : ''}>Sin impresora: guardar .txt</option>
                            <option value="ambos" ${a.ticket.modo === 'ambos' ? 'selected' : ''}>Imprimir y guardar .txt</option>
                            <option value="registrar" ${a.ticket.modo === 'registrar' ? 'selected' : ''}>Solo registrar en el panel</option>
                        </select>
                    </label>
                    <label>Ancho del papel
                        <select class="inp" name="ancho">
                            <option value="80" ${a.ticket.ancho == 80 ? 'selected' : ''}>80 mm</option>
                            <option value="58" ${a.ticket.ancho == 58 ? 'selected' : ''}>58 mm</option>
                        </select>
                    </label>
                    <p class="muted">Todos los tickets quedan siempre guardados en el Registro (exportables a TXT).</p>
                    <button type="button" class="act act-ghost" id="probarImp">🖨️ Imprimir ticket de prueba</button>
                </fieldset>
                <fieldset>
                    <legend>Seguridad</legend>
                    <label>Nuevo PIN (6 a 8 dígitos) <input class="inp" name="pin1" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password"></label>
                    <label>Repite el PIN <input class="inp" name="pin2" type="password" inputmode="numeric" maxlength="8" autocomplete="new-password"></label>
                </fieldset>
                <fieldset>
                    <legend>Pruebas</legend>
                    <button type="button" class="act act-ghost" id="pedidoPrueba">🧪 Crear pedido de prueba</button>
                </fieldset>
                <div class="dlg-actions">
                    <button type="button" class="act act-ghost" data-cerrar>Cancelar</button>
                    <button type="submit" class="act act-main">Guardar</button>
                </div>
            </form>`, box => {
            $('#probarImp', box).addEventListener('click', () => {
                const ancho = $('[name=ancho]', box).value;
                const demo = pedidoDemo();
                demo.folio = 'PRUEBA';
                T.imprimir(T.generarTexto(demo, ancho), ancho);
            });
            $('#pedidoPrueba', box).addEventListener('click', () => {
                const p = S.crearPedido(pedidoDemo());
                if (!p) { toast('No se pudo crear el pedido de prueba. Revisa el horario, la pausa y el almacenamiento.', 'err'); return; }
                toast(`Pedido de prueba #${esc(p.folio)} creado`, 'ok');
                cerrarDlg();
                alCambiarDatos();
            });
            $('#ajForm', box).addEventListener('submit', e => {
                e.preventDefault();
                const f = e.target;
                const presets = f.presets.value.split(/[,\s]+/).map(Number).filter(n => n > 0).slice(0, 6);
                if (f.pin1.value || f.pin2.value) {
                    if (!/^\d{6,8}$/.test(f.pin1.value) || f.pin1.value !== f.pin2.value) { toast('El PIN debe tener 6–8 dígitos y coincidir', 'err'); return; }
                    if (!S.escribir(S.K.PIN, S.sha256('kikis:' + f.pin1.value))) { toast('No se pudo guardar el PIN', 'err'); return; }
                    sessionStorage.setItem(SESION, JSON.stringify({ exp: Date.now() + 12 * 3600e3, h: pinHash().slice(0, 16) }));
                    toast('PIN actualizado', 'ok');
                }
                const tc = {};
                cats.forEach(c => { tc[c.id] = Math.max(1, Number(f['cat_' + c.id].value) || 10); });
                S.guardarAjustes({
                    capacidad: Math.max(1, Number(f.capacidad.value) || 1),
                    presets: presets.length ? presets : CFG.panelPorDefecto.presets,
                    minutosPorPiezaExtra: Math.max(0, Number(f.minutosPorPiezaExtra.value) || 0),
                    tiempoReparto: Math.max(0, Number(f.tiempoReparto.value) || 0),
                    tiemposCategoria: tc,
                    ticket: { modo: f.modo.value, ancho: Number(f.ancho.value) }
                });
                cerrarDlg();
                renderTodo();
                toast('Ajustes guardados', 'ok');
            });
        });
    }

    function pedidoDemo() {
        const nombres = ['María López', 'Juan Pérez', 'Ana García', 'Luis Hernández', 'Sofía Ramírez'];
        const pick = a => a[Math.floor(Math.random() * a.length)];
        const pizzas = MENU.productos.filter(p => p.tipo === 'pizza' && !p.tamanos && !p.armable);
        const simples = MENU.productos.filter(p => p.tipo === 'simple' && p.precio);
        const pz = pick(pizzas), tam = pick(CFG.tamanos.slice(2)), sm = pick(simples);
        const items = [
            { productoId: pz.id, nombre: 'Pizza ' + pz.nombre, cat: 'pizzas', cantidad: 1, unit: tam.precio + (pz.recargo || 0), resumen: ['Tamaño ' + tam.nombre], cfg: { tamano: tam.id } },
            { productoId: sm.id, nombre: sm.nombre, cat: sm.cat, cantidad: 1 + Math.floor(Math.random() * 2), unit: sm.precio, resumen: [], cfg: {} }
        ];
        const subtotal = items.reduce((s, i) => s + i.unit * i.cantidad, 0);
        const dom = Math.random() > 0.4;
        const pagaCon = Math.ceil(subtotal / 100) * 100 + (Math.random() > 0.5 ? 100 : 0);
        return {
            cliente: { nombre: pick(nombres) + ' (prueba)', telefono: '4450000000' },
            entrega: dom ? { tipo: 'domicilio', direccion: { calle: 'Av. Hidalgo 215', colonia: 'Centro', referencias: 'Casa azul, portón café' } } : { tipo: 'recoger', direccion: null },
            items, subtotal, envio: 0, total: subtotal,
            pago: { metodo: 'efectivo', pagaCon, cambio: pagaCon - subtotal },
            notas: Math.random() > 0.6 ? 'Traer salsas extra' : ''
        };
    }

    function dlgAyuda() {
        const filas = [
            ['↑ ↓  /  J K', 'Elegir pedido en la columna'], ['← →  /  H L', 'Cambiar de columna'],
            ['Enter', 'Siguiente paso del pedido elegido (aceptar sugerido → preparar → terminar → entregado)'],
            ['1 – 6', 'Aceptar con tiempo rápido'], ['X', 'Rechazar (luego 1–4 para el motivo)'],
            ['P', 'Pasar a preparación'], ['T', 'Terminar e imprimir/guardar ticket'], ['E', 'Marcar entregado'],
            ['+  /  −', 'Sumar / restar 5 minutos al tiempo prometido'], ['I', 'Ver / reimprimir ticket'],
            ['N', 'Ir al pedido nuevo más antiguo'], ['R', 'Pausar / reanudar pedidos en línea'],
            ['M', 'Sonido on/off'], ['S', 'Ajustes'], ['Alt+1 / Alt+2', 'Cola / Registro'], ['Ctrl+L', 'Bloquear panel'], ['Esc', 'Cerrar ventana']
        ];
        abrirDlg(`<h3>Atajos de teclado</h3>
            <table class="tbl kbd-tbl">${filas.map(f => `<tr><td><kbd>${f[0]}</kbd></td><td>${f[1]}</td></tr>`).join('')}</table>
            <div class="dlg-actions"><button type="button" class="act act-main" data-cerrar>Entendido</button></div>`);
    }

    /* =====================================================
       DIÁLOGOS Y AVISOS
       ===================================================== */

    function abrirDlg(html, init) {
        const box = $('#dlg .dlg-box');
        box.innerHTML = html;
        box.removeAttribute('data-motivos');
        $('#dlg').hidden = false;
        if (init) init(box);
        const f = box.querySelector('input:not([type=hidden]), button');
        if (f) setTimeout(() => f.focus(), 30);
    }

    function cerrarDlg() { $('#dlg').hidden = true; }
    function dlgAbierto() { return !$('#dlg').hidden; }

    function toast(msg, tipo = '') {
        const t = document.createElement('div');
        t.className = 'toast ' + tipo;
        t.textContent = msg;
        $('#toasts').appendChild(t);
        setTimeout(() => t.classList.add('out'), 3200);
        setTimeout(() => t.remove(), 3700);
    }

    let ctx = null;
    function sonido(tipo = 'nuevo') {
        if (!aj.sonido) return;
        try {
            ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
            const notas = tipo === 'nuevo' ? [784, 988, 1175] : [440, 330];
            notas.forEach((f, i) => {
                const o = ctx.createOscillator(), g = ctx.createGain();
                const t0 = ctx.currentTime + i * 0.16;
                o.type = 'triangle'; o.frequency.value = f;
                g.gain.setValueAtTime(0.0001, t0);
                g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
                g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.15);
                o.connect(g).connect(ctx.destination);
                o.start(t0); o.stop(t0 + 0.16);
            });
        } catch (e) { }
    }

    function recordatorio() {
        const esperando = S.pedidos().filter(p => p.estado === 'pendiente');
        if (esperando.length) sonido('nuevo');
    }

    function alCambiarDatos() {
        aj = S.ajustes();
        const todos = S.pedidos();
        let nuevos = 0;
        todos.forEach(p => {
            if (!conocidos.has(p.id)) {
                conocidos.add(p.id);
                if (p.estado === 'pendiente') { nuevos++; toast(`🔔 Nuevo pedido #${esc(p.folio)} · ${p.cliente.nombre} · ${money(p.total)}`, 'new'); }
            }
            if (estadosPrev[p.id] && estadosPrev[p.id] !== p.estado && p.estado === 'cancelada') {
                toast(`El cliente canceló el pedido #${esc(p.folio)}`, 'err');
                sonido('cancel');
            }
            estadosPrev[p.id] = p.estado;
        });
        if (nuevos) sonido('nuevo');
        if (!dlgAbierto() || !$('#dlg .dlg-box').dataset.motivos) renderTodo();
    }

    /* =====================================================
       EVENTOS Y ATAJOS
       ===================================================== */

    function cambiarVista(v) {
        vista = v;
        $$('.tb-tab').forEach(b => b.classList.toggle('is-on', b.dataset.vista === v));
        $('#vistaCola').hidden = v !== 'cola';
        $('#vistaRegistro').hidden = v !== 'registro';
        $('#hintbar').hidden = v !== 'cola';
        if (v === 'registro') fechaRegistro = fechaRegistro || S.fechaClave();
        renderTodo();
    }

    function toggleRecibiendo() {
        const a = S.guardarAjustes({ recibiendo: !S.ajustes().recibiendo });
        toast(a.recibiendo ? 'Recibiendo pedidos en línea' : 'Pedidos en línea en PAUSA', a.recibiendo ? 'ok' : 'err');
        renderTodo();
    }

    function seleccionar(id, scroll = true) {
        selId = id;
        $$('.oc').forEach(el => el.classList.toggle('is-sel', el.dataset.id === id));
        const el = id && document.querySelector(`.oc[data-id="${CSS.escape(String(id))}"]`);
        if (el && scroll) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    function mover(dCol, dFila) {
        const c = columnas();
        const cols = [c.nuevos, c.cocina, c.listos];
        let ci = cols.findIndex(col => col.some(p => p.id === selId));
        let fi = ci >= 0 ? cols[ci].findIndex(p => p.id === selId) : 0;
        if (ci < 0) ci = 0;
        if (dCol) {
            let n = ci;
            for (let k = 0; k < 3; k++) { n = (n + dCol + 3) % 3; if (cols[n].length) break; }
            ci = n; fi = Math.min(fi, cols[ci].length - 1);
        } else {
            fi = Math.max(0, Math.min(cols[ci].length - 1, fi + dFila));
        }
        if (cols[ci][fi]) seleccionar(cols[ci][fi].id);
    }

    function eventos() {
        $$('.tb-tab').forEach(b => b.addEventListener('click', () => cambiarVista(b.dataset.vista)));
        $('#recibiendoChk').addEventListener('change', toggleRecibiendo);
        $('#sonidoBtn').addEventListener('click', () => { S.guardarAjustes({ sonido: !S.ajustes().sonido }); renderTodo(); if (S.ajustes().sonido) sonido(); });
        $('#ajustesBtn').addEventListener('click', dlgAjustes);
        $('#ayudaBtn').addEventListener('click', dlgAyuda);
        $('#bloquearBtn').addEventListener('click', bloquear);
        $('#dlg').addEventListener('click', e => { if (e.target.closest('[data-cerrar]')) cerrarDlg(); });

        $('#vistaCola').addEventListener('click', e => {
            const card = e.target.closest('.oc');
            if (!card) return;
            const id = card.dataset.id;
            const btn = e.target.closest('[data-act]');
            if (!btn) { if (!e.target.closest('a')) seleccionar(id, false); return; }
            seleccionar(id, false);
            const act = btn.dataset.act;
            if (act === 'aceptar') aceptar(id, btn.dataset.min);
            else if (act === 'rechazar') dlgRechazo(id);
            else if (act === 'preparar') preparar(id);
            else if (act === 'terminar') terminar(id);
            else if (act === 'entregar') entregar(id);
            else if (act === 'ticket') reimprimir(id);
            else if (act === 'mas') ajustarTiempo(id, 5);
            else if (act === 'menos') ajustarTiempo(id, -5);
        });

        $('#vistaRegistro').addEventListener('click', e => {
            const ex = e.target.closest('[data-exp]');
            if (ex) { exportar(ex.dataset.exp); return; }
            const tk = e.target.closest('[data-ticket]');
            if (tk) { reimprimir(tk.dataset.ticket); return; }
            const bg = e.target.closest('[data-borrar-gasto]');
            if (bg) { S.escribir(S.K.GASTOS, S.leer(S.K.GASTOS, []).filter(g => g.id !== bg.dataset.borrarGasto)); renderRegistro(); return; }
            if (e.target.id === 'limpiarBtn') limpiarAnteriores();
        });
        $('#vistaRegistro').addEventListener('change', e => {
            if (e.target.id === 'rgFecha') { fechaRegistro = e.target.value || S.fechaClave(); renderRegistro(); }
            if (e.target.id === 'importInput' && e.target.files[0]) importar(e.target.files[0]);
        });
        $('#vistaRegistro').addEventListener('submit', e => {
            if (e.target.id !== 'gastoForm') return;
            e.preventDefault();
            const f = e.target;
            const monto = Number(f.monto.value);
            if (!f.concepto.value.trim() || !(monto > 0)) return;
            const gastos = S.leer(S.K.GASTOS, []);
            gastos.push({ id: S.uid(), fecha: fechaRegistro, ts: Date.now(), concepto: f.concepto.value.trim(), categoria: f.categoria.value, monto });
            S.escribir(S.K.GASTOS, gastos);
            renderRegistro();
            $('#gastoForm [name=concepto]').focus();
        });

        document.addEventListener('keydown', teclado);
    }

    function teclado(e) {
        const enCampo = e.target.matches('input, textarea, select');

        if (e.key === 'Escape') { if (dlgAbierto()) cerrarDlg(); return; }
        if (e.ctrlKey && e.key.toLowerCase() === 'l') { e.preventDefault(); bloquear(); return; }
        if (e.altKey && (e.key === '1' || e.key === '2')) { e.preventDefault(); cambiarVista(e.key === '1' ? 'cola' : 'registro'); return; }
        if (enCampo || e.ctrlKey || e.metaKey || e.altKey) return;

        // Diálogo de rechazo: 1-4 eligen motivo
        if (dlgAbierto()) {
            const box = $('#dlg .dlg-box');
            if (box.dataset.motivos && /^[1-4]$/.test(e.key)) { e.preventDefault(); rechazar(box.dataset.motivos, MOTIVOS[Number(e.key) - 1]); }
            return;
        }

        const k = e.key.toLowerCase();
        if (k === '?' || (e.shiftKey && k === '/')) { dlgAyuda(); return; }
        if (k === 's') { e.preventDefault(); dlgAjustes(); return; }
        if (k === 'm') { $('#sonidoBtn').click(); return; }
        if (k === 'r') { toggleRecibiendo(); return; }
        if (vista !== 'cola') return;

        const p = selId ? S.pedido(selId) : null;
        switch (k) {
            case 'arrowdown': case 'j': e.preventDefault(); mover(0, 1); return;
            case 'arrowup': case 'k': e.preventDefault(); mover(0, -1); return;
            case 'arrowright': case 'l': e.preventDefault(); mover(1, 0); return;
            case 'arrowleft': case 'h': e.preventDefault(); mover(-1, 0); return;
            case 'n': { const c = columnas(); if (c.nuevos[0]) seleccionar(c.nuevos[0].id); return; }
        }
        if (!p) return;
        if (k === 'enter') { e.preventDefault(); accionPrincipal(p.id); }
        else if (/^[1-6]$/.test(k) && p.estado === 'pendiente') { const m = aj.presets[Number(k) - 1]; if (m) aceptar(p.id, m); }
        else if (k === 'x' && p.estado === 'pendiente') dlgRechazo(p.id);
        else if (k === 'p' && p.estado === 'aceptada') preparar(p.id);
        else if (k === 't' && ['aceptada', 'preparando'].includes(p.estado)) terminar(p.id);
        else if (k === 'e' && p.estado === 'terminada') entregar(p.id);
        else if (k === 'i' && ['terminada', 'entregada'].includes(p.estado)) reimprimir(p.id);
        else if (k === '+' || k === '=') ajustarTiempo(p.id, 5);
        else if (k === '-' || k === '_') ajustarTiempo(p.id, -5);
    }

    document.addEventListener('DOMContentLoaded', iniciarGate);
})();
