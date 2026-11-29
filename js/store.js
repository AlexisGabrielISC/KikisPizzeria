/* =========================================================
   KIKI'S PIZZA — Capa de datos compartida
   Prototipo: todo vive en localStorage del navegador, así que la
   ventana del cliente y la del local se comunican si están en el
   mismo navegador y el mismo origen (Live Server: 127.0.0.1:5500).
   Para producción, reemplaza las funciones de este archivo por
   llamadas a un servidor (Firebase, Supabase, Node, PHP...) y el
   resto del código sigue funcionando igual.
   ========================================================= */

(function () {
    const CFG = window.KIKIS_CONFIG;
    const PREFIJO = 'kikis.';

    const K = {
        PEDIDOS: 'pedidos',       // cola compartida de pedidos
        AJUSTES: 'ajustes',       // ajustes del panel (incluye "recibiendo")
        FOLIO: 'folio',           // consecutivo diario
        TICKETS: 'tickets',       // tickets generados (texto)
        GASTOS: 'gastos',         // gastos capturados en el panel
        PIN: 'pinHash',           // PIN cambiado desde el panel
        // Del lado del cliente:
        CLIENTE: 'cliente',
        DIRECCIONES: 'direcciones',
        RECIENTES: 'recientes',
        MIS_PEDIDOS: 'misPedidos',
        CARRITO: 'carrito'
    };

    // Los datos de contacto, preferencias e historial del cliente no se conservan
    // después de cerrar su pestaña. La cola compartida sigue siendo SOLO una demo.
    const TEMPORALES = new Set([K.CLIENTE, K.DIRECCIONES, K.RECIENTES, K.MIS_PEDIDOS, K.CARRITO, 'ultimaEntrega']);
    function almacenamiento(clave) { return TEMPORALES.has(clave) ? sessionStorage : localStorage; }
    function demoLocal() { return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && ['http:', 'https:'].includes(location.protocol); }
    // No migrar datos personales antiguos automáticamente.
    for (const clave of TEMPORALES) { try { localStorage.removeItem(PREFIJO + clave); } catch (_) {} }

    function leer(clave, def) {
        if (!demoLocal() && !TEMPORALES.has(clave)) return def;
        try {
            const v = almacenamiento(clave).getItem(PREFIJO + clave);
            return v === null ? def : JSON.parse(v);
        } catch (e) { return def; }
    }

    function escribir(clave, valor) {
        if (!demoLocal() && !TEMPORALES.has(clave)) return false;
        try {
            almacenamiento(clave).setItem(PREFIJO + clave, JSON.stringify(valor));
            return true;
        } catch (e) {
            console.error('No se pudo guardar', clave, e);
            return false;
        }
    }

    /* ---------- Utilidades de fecha (hora de México) ---------- */
    const TZ = CFG.negocio.zonaHoraria;

    function fechaClave(ts = Date.now()) {
        return new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ }); // YYYY-MM-DD
    }

    function hora(ts) {
        return new Date(ts).toLocaleTimeString('es-MX', { timeZone: TZ, hour: 'numeric', minute: '2-digit' });
    }

    function fechaHora(ts) {
        return new Date(ts).toLocaleString('es-MX', { timeZone: TZ, day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
    }

    function ahoraMexico() {
        return new Date(new Date().toLocaleString('en-US', { timeZone: TZ }));
    }

    function aMinutos(hhmm) {
        const [h, m] = hhmm.split(':').map(Number);
        return h * 60 + m;
    }

    function abiertoPorHorario() {
        const d = ahoraMexico();
        const h = CFG.horarios[d.getDay()];
        if (!h) return false;
        const min = d.getHours() * 60 + d.getMinutes();
        return min >= aMinutos(h.abre) && min < aMinutos(h.cierra);
    }

    function dinero(n) {
        return '$' + Number(n || 0).toLocaleString('es-MX', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    }

    function uid() {
        return Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    }

    /* ---------- Ajustes del panel ---------- */
    function ajustes() {
        const guardado = leer(K.AJUSTES, {});
        const base = JSON.parse(JSON.stringify(CFG.panelPorDefecto));
        return {
            ...base, ...guardado,
            tiemposCategoria: { ...base.tiemposCategoria, ...(guardado.tiemposCategoria || {}) },
            ticket: { ...base.ticket, ...(guardado.ticket || {}) }
        };
    }

    function guardarAjustes(cambios) {
        const actual = ajustes();
        const nuevo = { ...actual, ...cambios };
        escribir(K.AJUSTES, nuevo);
        return nuevo;
    }

    function aceptandoPedidos() {
        if (!demoLocal()) return { ok: false, motivo: 'demo' };
        const a = ajustes();
        if (!a.recibiendo) return { ok: false, motivo: 'pausa' };
        if (!CFG.modoPrueba && !abiertoPorHorario()) return { ok: false, motivo: 'horario' };
        return { ok: true };
    }

    /* ---------- Pedidos ---------- */
    function pedidos() {
        return leer(K.PEDIDOS, []);
    }

    function pedido(id) {
        return pedidos().find(p => p.id === id) || null;
    }

    function siguienteFolio() {
        const hoy = fechaClave();
        const f = leer(K.FOLIO, { fecha: hoy, n: 0 });
        const n = f.fecha === hoy ? f.n + 1 : 1;
        escribir(K.FOLIO, { fecha: hoy, n });
        return String(n).padStart(3, '0');
    }

    function crearPedido(datos) {
        if (!aceptandoPedidos().ok) return null;
        const lista = pedidos();
        const ahora = Date.now();
        const nuevo = {
            ...datos,
            id: uid(),
            folio: siguienteFolio(),
            fecha: fechaClave(ahora),
            creado: ahora,
            estado: 'pendiente',
            historial: [{ estado: 'pendiente', ts: ahora }]
        };
        lista.push(nuevo);
        if (!escribir(K.PEDIDOS, lista)) return null;
        return nuevo;
    }

    /* Lee, modifica y guarda un pedido de forma atómica (en lo posible) */
    function actualizarPedido(id, fn) {
        const lista = pedidos();
        const i = lista.findIndex(p => p.id === id);
        if (i < 0) return null;
        const antes = lista[i].estado;
        const res = fn(lista[i]) || lista[i];
        if (res.estado !== antes) {
            res.historial = res.historial || [];
            res.historial.push({ estado: res.estado, ts: Date.now() });
        }
        lista[i] = res;
        escribir(K.PEDIDOS, lista);
        return res;
    }

    function guardarPedidos(lista) {
        escribir(K.PEDIDOS, lista);
    }

    /* ---------- Escuchar cambios de la otra ventana ---------- */
    function alCambiar(cb) {
        window.addEventListener('storage', e => {
            if (!e.key || e.key.startsWith(PREFIJO)) cb(e.key ? e.key.slice(PREFIJO.length) : null);
        });
        // Respaldo por si el evento no llega (p.ej. abrir con file://)
        function snapshot() {
            try { return localStorage.getItem(PREFIJO + K.PEDIDOS) + '|' + localStorage.getItem(PREFIJO + K.AJUSTES); } catch (_) { return ''; }
        }
        let ultimo = snapshot();
        setInterval(() => {
            const actual = snapshot();
            if (actual !== ultimo) { ultimo = actual; cb(null); }
        }, 3000);
    }

    /* ---------- SHA-256 (para el PIN, sin depender de crypto.subtle) ---------- */
    function sha256(ascii) {
        function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
        const maxWord = Math.pow(2, 32);
        let result = '';
        const words = [];
        const bytes = unescape(encodeURIComponent(ascii));
        const bitLen = bytes.length * 8;
        const hash = [], k = [];
        let primeCounter = 0;
        const isComposite = {};
        for (let c = 2; primeCounter < 64; c++) {
            if (!isComposite[c]) {
                for (let i = 0; i < 313; i += c) isComposite[i] = c;
                hash[primeCounter] = (Math.pow(c, 0.5) * maxWord) | 0;
                k[primeCounter++] = (Math.pow(c, 1 / 3) * maxWord) | 0;
            }
        }
        let str = bytes + '\x80';
        while (str.length % 64 - 56) str += '\x00';
        for (let i = 0; i < str.length; i++) {
            const j = str.charCodeAt(i);
            words[i >> 2] |= j << ((3 - i) % 4) * 8;
        }
        words[words.length] = ((bitLen / maxWord) | 0);
        words[words.length] = (bitLen);
        let H = hash.slice(0, 8);
        for (let j = 0; j < words.length;) {
            const w = words.slice(j, j += 16);
            const oldHash = H;
            H = H.slice(0, 8);
            for (let i = 0; i < 64; i++) {
                const w15 = w[i - 15], w2 = w[i - 2];
                const a = H[0], e = H[4];
                const temp1 = H[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & H[5]) ^ ((~e) & H[6])) + k[i] +
                    (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
                const temp2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & H[1]) ^ (a & H[2]) ^ (H[1] & H[2]));
                H = [(temp1 + temp2) | 0].concat(H);
                H[4] = (H[4] + temp1) | 0;
                H.length = 8;
            }
            for (let i = 0; i < 8; i++) H[i] = (H[i] + oldHash[i]) | 0;
        }
        for (let i = 0; i < 8; i++) {
            for (let j = 3; j + 1; j--) {
                const b = (H[i] >> (j * 8)) & 255;
                result += ((b < 16) ? 0 : '') + b.toString(16);
            }
        }
        return result;
    }

    function escapar(s) {
        return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    window.KStore = {
        K, leer, escribir, demoLocal,
        pedidos, pedido, crearPedido, actualizarPedido, guardarPedidos,
        ajustes, guardarAjustes, aceptandoPedidos, abiertoPorHorario,
        alCambiar, fechaClave, hora, fechaHora, dinero, uid, sha256, escapar
    };
})();
