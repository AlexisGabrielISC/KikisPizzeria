/* =========================================================
   KIKI'S PIZZA — Tickets (texto plano para impresora térmica)
   El mismo texto se imprime y se guarda como .txt
   ========================================================= */

(function () {
    const CFG = window.KIKIS_CONFIG;
    const S = window.KStore;

    function columnas(mm) { return Number(mm) === 58 ? 32 : 42; }

    function wrap(texto, ancho, sangria = '') {
        const palabras = String(texto || '').split(/\s+/).filter(Boolean);
        const lineas = [];
        let actual = sangria;
        palabras.forEach(p => {
            while (p.length > ancho - sangria.length) { // palabras muy largas (URLs)
                if (actual.trim()) { lineas.push(actual); actual = sangria; }
                lineas.push(sangria + p.slice(0, ancho - sangria.length));
                p = p.slice(ancho - sangria.length);
            }
            if ((actual + (actual.trim() ? ' ' : '') + p).length > ancho) {
                lineas.push(actual);
                actual = sangria + p;
            } else {
                actual += (actual.trim() ? ' ' : '') + p;
            }
        });
        if (actual.trim()) lineas.push(actual);
        return lineas;
    }

    function centro(t, w) {
        t = String(t);
        if (t.length >= w) return t.slice(0, w);
        const pad = Math.floor((w - t.length) / 2);
        return ' '.repeat(pad) + t;
    }

    function lr(izq, der, w) {
        izq = String(izq); der = String(der);
        const espacio = w - izq.length - der.length;
        if (espacio >= 1) return izq + ' '.repeat(espacio) + der;
        return izq + '\n' + ' '.repeat(Math.max(0, w - der.length)) + der;
    }

    function generarTexto(p, mm) {
        const w = columnas(mm);
        const L = [];
        const sep = c => L.push(c.repeat(w));

        L.push(centro("KIKI'S PIZZA", w));
        L.push(centro('Horno de leña · Moroleón, Gto.', w));
        L.push(centro('Tel. ' + CFG.negocio.telefono, w));
        sep('=');
        L.push(lr('PEDIDO #' + p.folio, S.fechaHora(p.creado), w));
        L.push(p.entrega.tipo === 'domicilio' ? '>>> ENTREGA A DOMICILIO <<<' : '>>> RECOGE EN TIENDA <<<');
        sep('-');

        p.items.forEach(it => {
            const precio = S.dinero(it.unit * it.cantidad);
            const nombre = `${it.cantidad} x ${it.nombre}`;
            const lineas = wrap(nombre, w - precio.length - 1);
            lineas.forEach((ln, i) => L.push(i === 0 ? lr(ln, precio, w) : ln));
            (it.resumen || []).forEach(r => wrap('· ' + r, w, '   ').forEach(x => L.push(x)));
        });

        sep('-');
        L.push(lr('Subtotal', S.dinero(p.subtotal), w));
        if (p.entrega.tipo === 'domicilio') L.push(lr('Envío', p.envio ? S.dinero(p.envio) : 'por confirmar', w));
        L.push(lr('TOTAL', S.dinero(p.total), w));
        L.push(lr('Pago', 'EFECTIVO', w));
        if (p.pago && p.pago.cambio) {
            L.push(lr('Paga con', S.dinero(p.pago.pagaCon), w));
            L.push(lr('Cambio', S.dinero(p.pago.cambio), w));
        } else {
            L.push(lr('Paga con', 'monto exacto', w));
        }

        sep('-');
        wrap('Cliente: ' + p.cliente.nombre, w).forEach(x => L.push(x));
        L.push('Tel: ' + p.cliente.telefono);
        if (p.entrega.tipo === 'domicilio' && p.entrega.direccion) {
            const d = p.entrega.direccion;
            wrap('Dirección: ' + d.calle + ', ' + d.colonia, w).forEach(x => L.push(x));
            if (d.referencias) wrap('Ref: ' + d.referencias, w).forEach(x => L.push(x));
            if (d.lat) L.push('GPS: ' + d.lat + ',' + d.lng);
        }
        if (p.notas) wrap('Notas: ' + p.notas, w).forEach(x => L.push(x));

        sep('-');
        if (p.eta) {
            L.push(lr('Aceptado', S.hora(p.eta.aceptado), w));
            L.push(lr('Tiempo prometido', p.eta.minutos + ' min', w));
        }
        L.push(lr('Terminado', S.hora(Date.now()), w));
        sep('=');
        L.push(centro('¡Gracias por tu preferencia!', w));
        L.push(centro('Pago en efectivo al recibir', w));
        L.push('');
        return L.join('\n');
    }

    function imprimir(texto, mm) {
        const ancho = Number(mm) === 58 ? 58 : 80;
        let frame = document.getElementById('ticketFrame');
        if (frame) frame.remove();
        frame = document.createElement('iframe');
        frame.id = 'ticketFrame';
        frame.setAttribute('aria-hidden', 'true');
        frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;';
        document.body.appendChild(frame);
        const doc = frame.contentWindow.document;
        doc.open();
        doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>Ticket</title>
            <style>
                @page { size: ${ancho}mm auto; margin: 2mm; }
                html, body { margin: 0; padding: 0; background: #fff; }
                pre { font-family: 'Courier New', ui-monospace, monospace; font-size: ${ancho === 58 ? 10.5 : 11.5}px;
                      line-height: 1.25; white-space: pre-wrap; margin: 0; color: #000; font-weight: 600; }
            </style></head><body><pre>${S.escapar(texto)}</pre></body></html>`);
        doc.close();
        return new Promise(res => {
            setTimeout(() => {
                try { frame.contentWindow.focus(); frame.contentWindow.print(); } catch (e) { console.error(e); }
                res();
            }, 150);
        });
    }

    function descargar(texto, nombre) {
        const blob = new Blob([texto], { type: 'text/plain;charset=utf-8' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = nombre;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    }

    window.KTicket = { generarTexto, imprimir, descargar, columnas };
})();
