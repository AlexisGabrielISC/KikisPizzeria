/* =========================================================
   KIKI'S PIZZA — Pedidos del lado del cliente
   Carta dinámica, armado personalizado, carrito, checkout
   (efectivo · domicilio o recoger) y seguimiento en vivo.
   ========================================================= */

(function () {
    const CFG = window.KIKIS_CONFIG;
    const MENU = window.KIKIS_MENU;
    const S = window.KStore;
    const $ = (sel, el = document) => el.querySelector(sel);
    const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));
    const esc = S.escapar;
    const money = S.dinero;

    const prodPorId = Object.fromEntries(MENU.productos.map(p => [p.id, p]));
    const ingPorId = Object.fromEntries(MENU.ingredientes.map(i => [i.id, i]));
    const tamPorId = Object.fromEntries(CFG.tamanos.map(t => [t.id, t]));

    const ESTADOS = {
        pendiente:  { txt: 'Esperando confirmación', icono: '⏳' },
        aceptada:   { txt: 'Pedido recibido', icono: '✅' },
        preparando: { txt: 'Preparándose en el horno', icono: '🔥' },
        terminada:  { txt: 'Pedido terminado', icono: '🍕' },
        entregada:  { txt: 'Entregado', icono: '🎉' },
        rechazada:  { txt: 'No pudimos aceptar tu pedido', icono: '😔' },
        cancelada:  { txt: 'Pedido cancelado', icono: '✖' }
    };
    const ACTIVOS = ['pendiente', 'aceptada', 'preparando', 'terminada'];

    /* =====================================================
       PRECIOS Y RESÚMENES
       ===================================================== */

    function tamanosDe(prod) {
        if (prod.tamanos) return CFG.tamanos.filter(t => prod.tamanos[t.id] != null);
        return CFG.tamanos;
    }

    function precioTamano(prod, tamId, orilla) {
        const t = tamPorId[tamId];
        let base = prod.tamanos ? prod.tamanos[tamId] : t.precio;
        if (orilla && t.orilla && !prod.sinOrilla) base += (t.orilla - t.precio);
        return base;
    }

    function precioIngrediente(id) {
        return ingPorId[id] && ingPorId[id].premium ? CFG.precioIngredientePremium : CFG.precioIngredienteExtra;
    }

    function calcular(prod, cfg) {
        const resumen = [];
        let unit = 0;

        if (prod.tipo === 'pizza') {
            const t = tamPorId[cfg.tamano];
            unit = precioTamano(prod, cfg.tamano, cfg.orilla);
            resumen.push('Tamaño ' + t.nombre);
            if (cfg.orilla && t.orilla && !prod.sinOrilla) resumen.push('Orilla de queso');

            let recargo = prod.recargo || 0;
            if (cfg.mitad && prodPorId[cfg.mitad]) {
                const m = prodPorId[cfg.mitad];
                recargo = Math.max(recargo, m.recargo || 0);
                resumen.push('Mitad y mitad con ' + m.nombre);
            }
            unit += recargo;

            if (prod.armable) {
                const sel = cfg.ingredientes || [];
                const normales = sel.filter(id => !ingPorId[id].premium);
                const premium = sel.filter(id => ingPorId[id].premium);
                unit += Math.max(0, normales.length - CFG.ingredientesIncluidosArmaTuPizza) * CFG.precioIngredienteExtra;
                unit += premium.length * CFG.precioIngredientePremium;
                if (sel.length) resumen.push('Con: ' + sel.map(id => ingPorId[id].nombre).join(', '));
            } else {
                (cfg.extras || []).forEach(id => { unit += precioIngrediente(id); });
                if ((cfg.quitar || []).length) resumen.push('Sin: ' + cfg.quitar.join(', '));
                if ((cfg.extras || []).length) resumen.push('Extra: ' + cfg.extras.map(id => ingPorId[id].nombre).join(', '));
            }
        } else {
            unit = prod.precio || 0;
            (prod.opciones || []).forEach(op => {
                const ch = op.choices.find(c => c.id === (cfg.opciones || {})[op.id]);
                if (ch) {
                    if (ch.precio != null) unit = ch.precio;
                    if (ch.extra) unit += ch.extra;
                    resumen.push(op.nombre + ': ' + ch.nombre);
                }
            });
        }

        if (cfg.notas) resumen.push('Nota: ' + cfg.notas);
        return { unit, resumen };
    }

    function firma(productoId, cfg) {
        const c = { ...cfg };
        ['quitar', 'extras', 'ingredientes'].forEach(k => { if (c[k]) c[k] = [...c[k]].sort(); });
        return productoId + '|' + JSON.stringify(c, Object.keys(c).sort());
    }

    function nombreLinea(prod) {
        return prod.tipo === 'pizza' && !/pizza/i.test(prod.nombre) ? 'Pizza ' + prod.nombre : prod.nombre;
    }

    function crearLinea(prodId, cfg, cantidad = 1) {
        const prod = prodPorId[prodId];
        const { unit, resumen } = calcular(prod, cfg);
        return {
            key: S.uid(), productoId: prodId, nombre: nombreLinea(prod), cat: prod.cat,
            cantidad, cfg, unit, resumen, firma: firma(prodId, cfg)
        };
    }

    function cfgPorDefecto(prod) {
        if (prod.tipo === 'pizza') {
            const tams = tamanosDe(prod);
            const def = tams.find(t => t.id === 'mediana') || tams[0];
            return { tamano: def.id, orilla: false, mitad: null, quitar: [], extras: [], ingredientes: [], notas: '' };
        }
        const opciones = {};
        (prod.opciones || []).forEach(op => { opciones[op.id] = op.choices[0].id; });
        return { opciones, notas: '' };
    }

    /* =====================================================
       CARTA DINÁMICA
       ===================================================== */

    function precioTarjeta(prod) {
        if (prod.tipo === 'pizza') {
            if (prod.tamanos) {
                return {
                    pill: '',
                    dual: tamanosDe(prod).map(t => `<span>${t.nombre}: <strong>${money(prod.tamanos[t.id])}</strong></span>`).join('')
                };
            }
            if (prod.recargo) {
                return { pill: `<span class="price-pill">+ ${money(prod.recargo)}</span>`, dual: `<span>Costo extra según el tamaño: <strong>${money(prod.recargo)}</strong></span>` };
            }
            if (prod.armable) {
                return { pill: '', dual: `<span>Desde <strong>${money(CFG.tamanos[0].precio)}</strong> · ${CFG.ingredientesIncluidosArmaTuPizza} ingredientes incluidos</span>` };
            }
            return { pill: '', dual: '' };
        }
        if (prod.opciones && prod.opciones.some(o => o.choices.some(c => c.precio != null))) {
            const op = prod.opciones.find(o => o.choices.some(c => c.precio != null));
            return { pill: '', dual: op.choices.map(c => `<span>${esc(c.nombre)}: <strong>${money(c.precio)}</strong></span>`).join('') };
        }
        return { pill: `<span class="price-pill">${money(prod.precio)}</span>`, dual: '' };
    }

    function desdePrecio(prod) {
        if (prod.tipo === 'pizza') {
            const t = tamanosDe(prod)[0];
            return precioTamano(prod, t.id, false) + (prod.recargo || 0);
        }
        return calcular(prod, cfgPorDefecto(prod)).unit;
    }

    function renderCarta() {
        const sizes = $('#sizesGrid');
        if (sizes) {
            sizes.innerHTML = CFG.tamanos.map(t => `
                <div class="size-item">
                    <span class="size-name">${t.nombre.toUpperCase()}</span>
                    <span class="size-price">${money(t.precio)}</span>
                    ${t.orilla ? `<span class="cheese-crust">Orilla queso: <strong>${money(t.orilla)}</strong></span>` : ''}
                </div>`).join('');
        }

        $$('[data-render]').forEach(grid => {
            const cat = grid.dataset.render;
            const items = MENU.productos.filter(p => p.cat === cat);
            grid.innerHTML = items.map(p => {
                const pr = precioTarjeta(p);
                const tag = p.tagGold ? `<span class="tag-gold">${esc(p.tagGold)}</span>` : p.tag ? `<span class="tag">${esc(p.tag)}</span>` : '';
                return `
                <div class="card ${p.destacado ? 'highlight-card' : ''} card-pedible" ${p.id === 'chicago' ? 'id="chicago"' : ''} data-producto="${esc(p.id)}">
                    <div class="card-header"><h3>${esc(p.nombre)}</h3>${tag || pr.pill}</div>
                    <p>${esc(p.desc)}</p>
                    ${pr.dual ? `<div class="dual-price">${pr.dual}</div>` : ''}
                    <div class="card-actions">
                        <span class="card-from">${p.tipo === 'pizza' || (p.opciones && !p.precio) ? 'desde ' : ''}<strong>${money(desdePrecio(p))}</strong></span>
                        <button type="button" class="btn-add" data-add="${esc(p.id)}" aria-label="Agregar ${esc(p.nombre)}">＋ Agregar</button>
                    </div>
                </div>`;
            }).join('');
        });

        document.addEventListener('click', e => {
            const btn = e.target.closest('[data-add]');
            if (btn) { abrirArmado(btn.dataset.add); return; }
            const card = e.target.closest('.card-pedible');
            if (card && !e.target.closest('a,button')) abrirArmado(card.dataset.producto);
        });
    }

    /* =====================================================
       ESTADO DEL CARRITO
       ===================================================== */

    let carrito = S.leer(S.K.CARRITO, []);

    function guardarCarrito() {
        S.escribir(S.K.CARRITO, carrito);
        actualizarFab();
    }

    function totalCarrito() {
        return carrito.reduce((s, l) => s + l.unit * l.cantidad, 0);
    }

    function piezasCarrito() {
        return carrito.reduce((s, l) => s + l.cantidad, 0);
    }

    function agregarLinea(linea) {
        const igual = carrito.find(l => l.firma === linea.firma);
        if (igual) igual.cantidad += linea.cantidad;
        else carrito.push(linea);
        guardarCarrito();
    }

    /* =====================================================
       MODAL DE ARMADO
       ===================================================== */

    let armado = null; // { prod, cfg, cantidad, editKey }

    function abrirArmado(prodId, lineaEditar) {
        const prod = prodPorId[prodId];
        if (!prod) return;
        armado = {
            prod,
            cfg: lineaEditar ? JSON.parse(JSON.stringify(lineaEditar.cfg)) : cfgPorDefecto(prod),
            cantidad: lineaEditar ? lineaEditar.cantidad : 1,
            editKey: lineaEditar ? lineaEditar.key : null
        };
        renderArmado();
        abrirCapa('#armado');
    }

    function chip(attrs, label, activo, extra = '') {
        return `<button type="button" class="chip ${activo ? 'is-on' : ''}" ${attrs} aria-pressed="${activo}">${label}${extra}</button>`;
    }

    function renderArmado() {
        const { prod, cfg } = armado;
        const cuerpo = [];

        if (prod.tipo === 'pizza') {
            const tams = tamanosDe(prod);
            cuerpo.push(`
                <fieldset class="opt-group">
                    <legend>Tamaño <span class="req">obligatorio</span></legend>
                    <div class="chips chips-size">
                        ${tams.map(t => chip(`data-tam="${t.id}"`, `<b>${t.nombre}</b><small>${money(precioTamano(prod, t.id, false) + (prod.recargo || 0))}</small>`, cfg.tamano === t.id)).join('')}
                    </div>
                </fieldset>`);

            const t = tamPorId[cfg.tamano];
            if (!prod.sinOrilla) {
                const disp = !!t.orilla;
                cuerpo.push(`
                    <fieldset class="opt-group">
                        <legend>Orilla</legend>
                        <label class="switch ${disp ? '' : 'is-disabled'}">
                            <input type="checkbox" id="optOrilla" ${cfg.orilla && disp ? 'checked' : ''} ${disp ? '' : 'disabled'}>
                            <span class="switch-ui"></span>
                            <span>Orilla rellena de queso ${disp ? `<b>+${money(t.orilla - t.precio)}</b>` : '<small>(desde tamaño Chica)</small>'}</span>
                        </label>
                    </fieldset>`);
            }

            if (!prod.sinMitad) {
                const otras = MENU.productos.filter(p => p.tipo === 'pizza' && !p.sinMitad && p.id !== prod.id);
                cuerpo.push(`
                    <fieldset class="opt-group">
                        <legend>¿Mitad y mitad?</legend>
                        <select id="optMitad" class="k-input">
                            <option value="">Pizza completa de ${esc(prod.nombre)}</option>
                            ${otras.map(p => `<option value="${esc(p.id)}" ${cfg.mitad === p.id ? 'selected' : ''}>Mitad ${esc(prod.nombre)} / mitad ${esc(p.nombre)}${p.recargo ? ` (+${money(p.recargo)})` : ''}</option>`).join('')}
                        </select>
                    </fieldset>`);
            }

            if (prod.armable) {
                const n = (cfg.ingredientes || []).filter(id => !ingPorId[id].premium).length;
                cuerpo.push(`
                    <fieldset class="opt-group">
                        <legend>Tus ingredientes <span class="hint">${n}/${CFG.ingredientesIncluidosArmaTuPizza} incluidos · extra +${money(CFG.precioIngredienteExtra)} c/u</span></legend>
                        <div class="chips">
                            ${MENU.ingredientes.map(i => chip(`data-ing="${i.id}"`, esc(i.nombre), (cfg.ingredientes || []).includes(i.id), i.premium ? ` <small>+${money(CFG.precioIngredientePremium)}</small>` : '')).join('')}
                        </div>
                    </fieldset>`);
            } else {
                const base = new Set(prod.ingredientes || []);
                if (cfg.mitad && prodPorId[cfg.mitad]) (prodPorId[cfg.mitad].ingredientes || []).forEach(i => base.add(i));
                if (base.size) {
                    cuerpo.push(`
                        <fieldset class="opt-group">
                            <legend>¿Quitar algo?</legend>
                            <div class="chips chips-quitar">
                                ${[...base].map(i => chip(`data-quitar="${esc(i)}"`, (cfg.quitar || []).includes(i) ? 'Sin ' + esc(i) : esc(i), (cfg.quitar || []).includes(i))).join('')}
                            </div>
                        </fieldset>`);
                }
                cuerpo.push(`
                    <fieldset class="opt-group">
                        <legend>Ingredientes extra</legend>
                        <div class="chips">
                            ${MENU.ingredientes.map(i => chip(`data-extra="${i.id}"`, esc(i.nombre), (cfg.extras || []).includes(i.id), ` <small>+${money(precioIngrediente(i.id))}</small>`)).join('')}
                        </div>
                    </fieldset>`);
            }
        } else {
            (prod.opciones || []).forEach(op => {
                cuerpo.push(`
                    <fieldset class="opt-group">
                        <legend>${esc(op.nombre)} <span class="req">obligatorio</span></legend>
                        <div class="chips chips-size">
                            ${op.choices.map(c => chip(`data-op="${op.id}" data-choice="${c.id}"`, `<b>${esc(c.nombre)}</b>${c.precio != null ? `<small>${money(c.precio)}</small>` : ''}`, cfg.opciones[op.id] === c.id)).join('')}
                        </div>
                    </fieldset>`);
            });
        }

        cuerpo.push(`
            <fieldset class="opt-group">
                <legend>Indicaciones especiales</legend>
                <textarea id="optNotas" class="k-input" rows="2" maxlength="160" placeholder="Ej. bien dorada, salsa aparte, cortar en cuadritos…">${esc(cfg.notas || '')}</textarea>
            </fieldset>`);

        const { unit } = calcular(prod, cfg);
        $('#armado .k-sheet').innerHTML = `
            <header class="sheet-head">
                <div>
                    <span class="sheet-kicker">${MENU.categorias.find(c => c.id === prod.cat).icono} ${MENU.categorias.find(c => c.id === prod.cat).nombre}</span>
                    <h3>${esc(prod.nombre)}</h3>
                    <p>${esc(prod.desc)}</p>
                </div>
                <button type="button" class="k-close" data-cerrar aria-label="Cerrar">✕</button>
            </header>
            <div class="sheet-body">${cuerpo.join('')}</div>
            <footer class="sheet-foot">
                <div class="stepper" aria-label="Cantidad">
                    <button type="button" data-cant="-1" aria-label="Menos">−</button>
                    <span id="armadoCant">${esc(armado.cantidad)}</span>
                    <button type="button" data-cant="1" aria-label="Más">+</button>
                </div>
                <button type="button" class="btn btn-primary btn-grow" id="armadoOk">
                    ${armado.editKey ? 'Guardar cambios' : 'Agregar al pedido'} · ${money(unit * armado.cantidad)}
                </button>
            </footer>`;
    }

    function manejarArmado(e) {
        if (!armado) return;
        const { cfg, prod } = armado;
        const t = e.target.closest('button, input, select');
        if (!t) return;
        let rerender = true;

        if (t.dataset.tam) {
            cfg.tamano = t.dataset.tam;
            if (!tamPorId[cfg.tamano].orilla) cfg.orilla = false;
        } else if (t.id === 'optOrilla') {
            cfg.orilla = t.checked;
        } else if (t.dataset.ing) {
            const s = new Set(cfg.ingredientes || []);
            s.has(t.dataset.ing) ? s.delete(t.dataset.ing) : s.add(t.dataset.ing);
            cfg.ingredientes = [...s];
        } else if (t.dataset.quitar) {
            const s = new Set(cfg.quitar || []);
            s.has(t.dataset.quitar) ? s.delete(t.dataset.quitar) : s.add(t.dataset.quitar);
            cfg.quitar = [...s];
        } else if (t.dataset.extra) {
            const s = new Set(cfg.extras || []);
            s.has(t.dataset.extra) ? s.delete(t.dataset.extra) : s.add(t.dataset.extra);
            cfg.extras = [...s];
        } else if (t.dataset.op) {
            cfg.opciones[t.dataset.op] = t.dataset.choice;
        } else if (t.dataset.cant) {
            armado.cantidad = Math.max(1, Math.min(30, armado.cantidad + Number(t.dataset.cant)));
        } else if (t.id === 'armadoOk') {
            cfg.notas = ($('#optNotas').value || '').trim();
            const linea = crearLinea(prod.id, cfg, armado.cantidad);
            if (armado.editKey) {
                const i = carrito.findIndex(l => l.key === armado.editKey);
                if (i >= 0) { linea.key = armado.editKey; carrito[i] = linea; guardarCarrito(); }
            } else {
                agregarLinea(linea);
            }
            const editado = !!armado.editKey;
            cerrarCapa('#armado');
            armado = null;
            toast(editado ? 'Producto actualizado' : `${linea.cantidad} × ${linea.nombre} agregado`, 'ok');
            if (editado) renderDrawer();
            bump();
            return;
        } else {
            rerender = false;
        }

        if (rerender) {
            const notas = $('#optNotas');
            if (notas) cfg.notas = notas.value;
            const scroll = $('#armado .sheet-body').scrollTop;
            renderArmado();
            $('#armado .sheet-body').scrollTop = scroll;
        }
    }

    /* =====================================================
       CAPAS (modal y panel lateral)
       ===================================================== */

    function abrirCapa(sel) {
        const el = $(sel);
        el.hidden = false;
        requestAnimationFrame(() => el.classList.add('is-open'));
        document.documentElement.classList.add('k-lock');
        const foco = el.querySelector('button, input, select, textarea');
        if (foco) setTimeout(() => foco.focus({ preventScroll: true }), 60);
    }

    function cerrarCapa(sel) {
        const el = $(sel);
        el.classList.remove('is-open');
        setTimeout(() => {
            el.hidden = true;
            if (!$$('.k-layer.is-open').length) document.documentElement.classList.remove('k-lock');
        }, 220);
    }

    /* =====================================================
       PANEL LATERAL: carrito · checkout · mis pedidos
       ===================================================== */

    let vista = 'carrito';
    let checkout = null;

    function abrirDrawer(v) {
        if (v) vista = v;
        renderDrawer();
        abrirCapa('#drawer');
    }

    function renderDrawer() {
        $$('#drawer .drawer-tab').forEach(b => b.classList.toggle('is-on', b.dataset.vista === (vista === 'checkout' ? 'carrito' : vista)));
        const activos = misPedidos().filter(p => ACTIVOS.includes(p.estado)).length;
        $('#tabPedidosBadge').textContent = activos || '';
        $('#tabPedidosBadge').hidden = !activos;
        const body = $('#drawerBody');
        if (vista === 'carrito') body.innerHTML = htmlCarrito();
        else if (vista === 'checkout') { body.innerHTML = htmlCheckout(); calcularCambio(); }
        else body.innerHTML = htmlMisPedidos();
    }

    function bannerDisponibilidad() {
        const a = S.aceptandoPedidos();
        if (a.motivo === 'demo') return '<div class="k-alert">Pedidos en línea aún no disponibles. Contacta al local por teléfono o WhatsApp.</div>';
        if (a.ok) return CFG.modoPrueba && !S.abiertoPorHorario()
            ? `<div class="k-alert k-alert-info">🧪 Modo prueba activo: se aceptan pedidos fuera de horario.</div>` : '';
        return a.motivo === 'pausa'
            ? `<div class="k-alert">⏸️ Por el momento la cocina está a tope y pausó los pedidos en línea. Llámanos al <a href="tel:${CFG.negocio.telefono.replace(/\s/g, '')}">${CFG.negocio.telefono}</a>.</div>`
            : `<div class="k-alert">🌙 Estamos cerrados. Puedes armar tu pedido y enviarlo en nuestro horario de atención.</div>`;
    }

    function htmlRecientes() {
        const rec = S.leer(S.K.RECIENTES, []).filter(r => prodPorId[r.productoId]);
        if (!rec.length) return '';
        return `
            <section class="recent">
                <h4>🔁 Pedir de nuevo</h4>
                <div class="recent-list">
                    ${rec.map((r, i) => {
                        const { unit } = calcular(prodPorId[r.productoId], r.cfg);
                        return `<button type="button" class="recent-item" data-reciente="${i}">
                            <b>${esc(r.nombre)}</b>
                            <small>${esc(r.resumen.filter(x => !x.startsWith('Nota')).join(' · ') || 'Como siempre')}</small>
                            <span>${money(unit)} ＋</span>
                        </button>`;
                    }).join('')}
                </div>
            </section>`;
    }

    function htmlCarrito() {
        if (!carrito.length) {
            return `${bannerDisponibilidad()}
                <div class="empty">
                    <img src="img/Logos/LogoKikisCoche.png" alt="" class="empty-car">
                    <h4>Tu pedido está vacío</h4>
                    <p>Elige algo de la carta y personalízalo a tu gusto.</p>
                    <button type="button" class="btn btn-primary" data-ir-carta>Ver la carta</button>
                </div>
                ${htmlRecientes()}`;
        }
        return `${bannerDisponibilidad()}
            <ul class="cart-list">
                ${carrito.map(l => `
                    <li class="cart-line" data-key="${esc(l.key)}">
                        <div class="cart-info">
                            <b>${esc(l.nombre)}</b>
                            ${l.resumen.length ? `<small>${l.resumen.map(esc).join('<br>')}</small>` : ''}
                            <div class="cart-tools">
                                <button type="button" class="link-btn" data-editar="${esc(l.key)}">Editar</button>
                                <button type="button" class="link-btn danger" data-quitar-linea="${esc(l.key)}">Quitar</button>
                            </div>
                        </div>
                        <div class="cart-side">
                            <span class="cart-price">${money(l.unit * l.cantidad)}</span>
                            <div class="stepper stepper-sm">
                                <button type="button" data-linea-cant="-1" aria-label="Menos">−</button>
                                <span>${esc(l.cantidad)}</span>
                                <button type="button" data-linea-cant="1" aria-label="Más">+</button>
                            </div>
                        </div>
                    </li>`).join('')}
            </ul>
            <button type="button" class="link-btn add-more" data-ir-carta>＋ Agregar más productos</button>
            ${htmlRecientes()}
            <div class="drawer-total">
                <div class="tot-line"><span>Total (${piezasCarrito()} pzs)</span><b>${money(totalCarrito())}</b></div>
                <button type="button" class="btn btn-primary btn-block" data-a-checkout>Continuar →</button>
            </div>`;
    }

    function htmlCheckout() {
        if (!S.demoLocal()) return `${bannerDisponibilidad()}<button type="button" class="link-btn" data-a-carrito>← Volver al carrito</button>`;
        const cli = S.leer(S.K.CLIENTE, { nombre: '', telefono: '' });
        const dirs = S.leer(S.K.DIRECCIONES, []);
        if (!checkout) {
            checkout = {
                tipo: S.leer('ultimaEntrega', dirs.length ? 'domicilio' : 'recoger'),
                dirSel: dirs.length ? 0 : 'nueva',
                gps: null,
                pagaCon: 'exacto'
            };
        }
        const c = checkout;
        const total = totalCarrito();
        const envio = c.tipo === 'domicilio' ? CFG.envio.costo : 0;
        const sugerencias = [100, 200, 500, 1000].filter(v => v > total + envio).slice(0, 3);

        return `${bannerDisponibilidad()}
            <form id="checkoutForm" class="checkout" novalidate>
                <button type="button" class="link-btn back" data-a-carrito>← Volver al carrito</button>

                <section class="co-step">
                    <h4><span>1</span> ¿Cómo lo quieres?</h4>
                    <div class="choice-cards">
                        <label class="choice-card ${c.tipo === 'recoger' ? 'is-on' : ''}">
                            <input type="radio" name="tipo" value="recoger" ${c.tipo === 'recoger' ? 'checked' : ''}>
                            <span class="cc-icon">🏪</span><b>Recojo en tienda</b><small>${esc(CFG.negocio.direccion)}</small>
                        </label>
                        <label class="choice-card ${c.tipo === 'domicilio' ? 'is-on' : ''}">
                            <input type="radio" name="tipo" value="domicilio" ${c.tipo === 'domicilio' ? 'checked' : ''}>
                            <span class="cc-icon">🛵</span><b>A domicilio</b><small>${esc(CFG.envio.costo ? 'Envío ' + money(CFG.envio.costo) : CFG.envio.texto)}</small>
                        </label>
                    </div>
                </section>

                ${c.tipo === 'domicilio' ? `
                <section class="co-step">
                    <h4><span>2</span> ¿A dónde lo llevamos?</h4>
                    ${dirs.length ? `<div class="dir-list">
                        ${dirs.map((d, i) => `
                            <label class="dir-item ${c.dirSel === i ? 'is-on' : ''}">
                                <input type="radio" name="dirSel" value="${i}" ${c.dirSel === i ? 'checked' : ''}>
                                <span><b>${esc(d.calle)}</b><small>${esc(d.colonia)}${d.referencias ? ' · ' + esc(d.referencias) : ''}${d.lat ? ' · 📍GPS' : ''}</small></span>
                                <button type="button" class="dir-del" data-borrar-dir="${i}" aria-label="Borrar dirección">✕</button>
                            </label>`).join('')}
                        <label class="dir-item ${c.dirSel === 'nueva' ? 'is-on' : ''}">
                            <input type="radio" name="dirSel" value="nueva" ${c.dirSel === 'nueva' ? 'checked' : ''}>
                            <span><b>＋ Otra dirección</b></span>
                        </label>
                    </div>` : ''}
                    ${c.dirSel === 'nueva' ? `
                    <div class="field-grid">
                        <label class="field field-full"><span>Calle y número *</span><input class="k-input" name="calle" required autocomplete="street-address" placeholder="Ej. Hidalgo 123"></label>
                        <label class="field field-full"><span>Colonia *</span><input class="k-input" name="colonia" required placeholder="Ej. Centro"></label>
                        <label class="field field-full"><span>Referencias</span><input class="k-input" name="referencias" placeholder="Portón negro, frente a la tienda…"></label>
                    </div>
                    <div class="gps-row">
                        <button type="button" class="btn btn-outline btn-small" data-gps>📍 Usar mi ubicación actual</button>
                        <span class="gps-status">${c.gps ? `✓ Ubicación agregada <a href="https://maps.google.com/?q=${Number(c.gps.lat)},${Number(c.gps.lng)}" target="_blank" rel="noopener">ver</a>` : 'Opcional, ayuda al repartidor'}</span>
                    </div>
                    <label class="check"><input type="checkbox" name="guardarDir"> Recordar esta dirección durante esta pestaña</label>
                    ` : ''}
                </section>` : ''}

                <section class="co-step">
                    <h4><span>${c.tipo === 'domicilio' ? 3 : 2}</span> Tus datos</h4>
                    <div class="field-grid">
                        <label class="field"><span>Nombre *</span><input class="k-input" name="nombre" required autocomplete="name" maxlength="100" value="${esc(cli.nombre)}" placeholder="¿A nombre de quién?"></label>
                        <label class="field"><span>Teléfono *</span><input class="k-input" name="telefono" required type="tel" inputmode="numeric" autocomplete="tel" maxlength="20" value="${esc(cli.telefono)}" placeholder="10 dígitos"></label>
                    </div>
                </section>

                <section class="co-step">
                    <h4><span>${c.tipo === 'domicilio' ? 4 : 3}</span> Pago en efectivo 💵</h4>
                    <p class="muted">Pagas al ${c.tipo === 'domicilio' ? 'recibir tu pedido' : 'recoger en tienda'}. ¿Con cuánto vas a pagar?</p>
                    <div class="chips">
                        ${chip('data-paga="exacto"', 'Pago exacto', c.pagaCon === 'exacto')}
                        ${sugerencias.map(v => chip(`data-paga="${v}"`, money(v), Number(c.pagaCon) === v)).join('')}
                        ${chip('data-paga="otro"', 'Otro monto', c.pagaCon === 'otro')}
                    </div>
                    ${c.pagaCon === 'otro' ? `<label class="field"><span>Monto</span><input class="k-input" name="pagaOtro" type="number" min="${total}" step="1" inputmode="numeric" value="${esc(c.pagaOtro || '')}" placeholder="Ej. 300"></label>` : ''}
                    <p class="cambio" id="cambioTxt"></p>
                </section>

                <section class="co-step">
                    <label class="field"><span>Comentarios para el local (opcional)</span><textarea class="k-input" name="notas" rows="2" maxlength="200" placeholder="Ej. tocar el timbre, traer salsas…"></textarea></label>
                </section>

                <div class="drawer-total">
                    <div class="tot-rows">
                        <div><span>Productos</span><b>${money(total)}</b></div>
                        ${c.tipo === 'domicilio' ? `<div><span>Envío</span><b>${CFG.envio.costo ? money(CFG.envio.costo) : 'Por confirmar'}</b></div>` : ''}
                        <div class="tot-main"><span>Total a pagar</span><b>${money(total + envio)}</b></div>
                    </div>
                    <button type="submit" class="btn btn-primary btn-block" ${S.aceptandoPedidos().ok ? '' : 'disabled'}>Enviar pedido 🍕</button>
                    <small class="muted center">Al enviar, el local confirmará tu pedido y su tiempo de preparación.</small>
                </div>
            </form>`;
    }

    function guardarCamposCheckout() {
        const f = $('#checkoutForm');
        if (!f) return;
        const cli = S.leer(S.K.CLIENTE, { nombre: '', telefono: '' });
        if (f.nombre) cli.nombre = f.nombre.value;
        if (f.telefono) cli.telefono = f.telefono.value;
        S.escribir(S.K.CLIENTE, cli);
        checkout.borrador = {
            calle: f.calle ? f.calle.value : '', colonia: f.colonia ? f.colonia.value : '',
            referencias: f.referencias ? f.referencias.value : '', notas: f.notas ? f.notas.value : ''
        };
        if (f.pagaOtro) checkout.pagaOtro = f.pagaOtro.value;
    }

    function restaurarBorrador() {
        const f = $('#checkoutForm');
        const b = checkout && checkout.borrador;
        if (!f || !b) return;
        ['calle', 'colonia', 'referencias', 'notas'].forEach(k => { if (f[k] && b[k]) f[k].value = b[k]; });
    }

    function rerenderCheckout() {
        guardarCamposCheckout();
        renderDrawer();
        restaurarBorrador();
    }

    function montoPago() {
        const total = totalCarrito() + (checkout.tipo === 'domicilio' ? CFG.envio.costo : 0);
        if (checkout.pagaCon === 'exacto') return total;
        if (checkout.pagaCon === 'otro') {
            const f = $('#checkoutForm');
            return Number(f && f.pagaOtro ? f.pagaOtro.value : checkout.pagaOtro) || 0;
        }
        return Number(checkout.pagaCon);
    }

    function calcularCambio() {
        const el = $('#cambioTxt');
        if (!el || !checkout) return;
        const total = totalCarrito() + (checkout.tipo === 'domicilio' ? CFG.envio.costo : 0);
        const paga = montoPago();
        if (checkout.pagaCon === 'exacto') el.textContent = 'Perfecto, llevarás el monto exacto.';
        else if (!paga) el.textContent = '';
        else if (paga < total) el.innerHTML = `<span class="danger">El monto es menor al total (${money(total)}).</span>`;
        else el.innerHTML = `Tu cambio: <b>${money(paga - total)}</b>`;
    }

    function validarTelefono(t) {
        return /^\d{10}$/.test(String(t).replace(/\D/g, ''));
    }

    function enviarPedido(e) {
        e.preventDefault();
        const f = e.target;
        const disp = S.aceptandoPedidos();
        if (!disp.ok) { toast('Ahora mismo no estamos recibiendo pedidos en línea.', 'err'); return; }
        if (!carrito.length) { toast('Tu carrito está vacío', 'err'); return; }

        const errores = [];
        const nombre = f.nombre.value.trim();
        const telefono = f.telefono.value.replace(/\D/g, '');
        if (nombre.length < 2 || nombre.length > 100) errores.push(f.nombre);
        if (!validarTelefono(telefono)) errores.push(f.telefono);

        let direccion = null;
        const dirs = S.leer(S.K.DIRECCIONES, []);
        if (checkout.tipo === 'domicilio') {
            if (checkout.dirSel === 'nueva') {
                const calle = f.calle.value.trim(), colonia = f.colonia.value.trim();
                if (!calle || calle.length > 160) errores.push(f.calle);
                if (!colonia || colonia.length > 120) errores.push(f.colonia);
                direccion = { calle, colonia, referencias: f.referencias.value.trim(), ...(checkout.gps || {}) };
            } else {
                direccion = dirs[checkout.dirSel];
            }
        }

        const total = totalCarrito() + (checkout.tipo === 'domicilio' ? CFG.envio.costo : 0);
        const paga = montoPago();
        if (checkout.pagaCon !== 'exacto' && paga < total) errores.push(f.pagaOtro || f.querySelector('[data-paga]'));

        $$('.k-input', f).forEach(i => i.classList.remove('is-error'));
        if (errores.length) {
            errores.forEach(i => i && i.classList.add('is-error'));
            const primero = errores.find(Boolean);
            if (primero) primero.focus();
            toast('Revisa los campos marcados', 'err');
            return;
        }

        if (checkout.tipo === 'domicilio' && !direccion) { toast('Selecciona una dirección válida', 'err'); return; }
        // Guardar datos del cliente solo durante esta pestaña
        S.escribir(S.K.CLIENTE, { nombre, telefono });
        S.escribir('ultimaEntrega', checkout.tipo);
        if (checkout.tipo === 'domicilio' && checkout.dirSel === 'nueva' && f.guardarDir && f.guardarDir.checked) {
            const nuevas = [direccion, ...dirs.filter(d => !(d.calle === direccion.calle && d.colonia === direccion.colonia))].slice(0, 5);
            S.escribir(S.K.DIRECCIONES, nuevas);
        } else if (checkout.tipo === 'domicilio' && checkout.dirSel !== 'nueva') {
            // la usada pasa al inicio
            const usadas = [direccion, ...dirs.filter((d, i) => i !== checkout.dirSel)];
            S.escribir(S.K.DIRECCIONES, usadas);
        }

        const nuevo = S.crearPedido({
            cliente: { nombre, telefono },
            entrega: { tipo: checkout.tipo, direccion },
            items: carrito.map(l => ({ productoId: l.productoId, nombre: l.nombre, cat: l.cat, cantidad: l.cantidad, unit: l.unit, resumen: l.resumen, cfg: l.cfg })),
            subtotal: totalCarrito(),
            envio: checkout.tipo === 'domicilio' ? CFG.envio.costo : 0,
            total,
            pago: { metodo: 'efectivo', pagaCon: paga, cambio: Math.max(0, paga - total) },
            notas: f.notas.value.trim()
        });

        if (!nuevo) { toast('No se pudo guardar el pedido local. Inténtalo de nuevo.', 'err'); return; }

        // Recientes (sin cantidad, sin repetir)
        const rec = S.leer(S.K.RECIENTES, []);
        carrito.forEach(l => {
            const i = rec.findIndex(r => r.firma === l.firma);
            if (i >= 0) rec.splice(i, 1);
            rec.unshift({ productoId: l.productoId, nombre: l.nombre, cfg: l.cfg, resumen: l.resumen, firma: l.firma });
        });
        S.escribir(S.K.RECIENTES, rec.slice(0, 8));

        const mios = S.leer(S.K.MIS_PEDIDOS, []);
        mios.unshift(nuevo.id);
        S.escribir(S.K.MIS_PEDIDOS, mios.slice(0, 20));
        estadosVistos[nuevo.id] = nuevo.estado;

        carrito = [];
        guardarCarrito();
        checkout = null;
        vista = 'pedidos';
        renderDrawer();
        actualizarPill();
        toast(`¡Pedido #${nuevo.folio} enviado! Espera la confirmación del local.`, 'ok');
    }

    /* =====================================================
       SEGUIMIENTO (barra con el cochecito)
       ===================================================== */

    function misPedidos() {
        const ids = S.leer(S.K.MIS_PEDIDOS, []);
        const todos = S.pedidos();
        return ids.map(id => todos.find(p => p.id === id)).filter(Boolean);
    }

    function progreso(p) {
        const ahora = Date.now();
        switch (p.estado) {
            case 'pendiente': return 0;
            case 'aceptada': return 8;
            case 'preparando': {
                const ini = (p.historial.find(h => h.estado === 'preparando') || {}).ts || ahora;
                const fin = p.eta ? p.eta.listo : ini + 15 * 60000;
                const f = Math.min(1, Math.max(0, (ahora - ini) / Math.max(1, fin - ini)));
                return 50 + f * 38;
            }
            case 'terminada':
            case 'entregada': return 100;
            default: return 0;
        }
    }

    function textoEta(p) {
        if (!p.eta || !['aceptada', 'preparando'].includes(p.estado)) return '';
        const restante = Math.round((p.eta.listo - Date.now()) / 60000);
        const cuando = S.hora(p.eta.listo);
        if (restante <= 0) return `Debería estar listo en cualquier momento (aprox. ${cuando})`;
        return `Listo en aprox. <b>${restante} min</b> · ${cuando}`;
    }

    function mensajeEstado(p) {
        if (p.estado === 'terminada') return p.entrega.tipo === 'domicilio' ? '¡Listo! Tu pedido sale hacia tu domicilio 🛵' : '¡Listo! Ya puedes pasar a recogerlo a la tienda 🏪';
        if (p.estado === 'entregada') return '¡Que lo disfrutes! Gracias por tu preferencia.';
        if (p.estado === 'pendiente') return 'Tu pedido llegó al local. En un momento lo confirman.';
        if (p.estado === 'rechazada') return p.motivoRechazo ? 'Motivo: ' + p.motivoRechazo : 'Llámanos para más detalles.';
        if (p.estado === 'cancelada') return 'Cancelaste este pedido.';
        return '';
    }

    function htmlTracker(p) {
        const pasos = [
            { id: 'recibido', txt: 'Recibido', on: ['aceptada', 'preparando', 'terminada', 'entregada'].includes(p.estado) },
            { id: 'preparando', txt: 'Se prepara', on: ['preparando', 'terminada', 'entregada'].includes(p.estado) },
            { id: 'terminado', txt: 'Terminado', on: ['terminada', 'entregada'].includes(p.estado) }
        ];
        const pr = progreso(p);
        return `
            <div class="tracker ${p.estado === 'preparando' ? 'is-moving' : ''} ${p.estado === 'pendiente' ? 'is-waiting' : ''}" data-tracker="${esc(p.id)}">
                <div class="road">
                    <div class="road-fill" style="width:${pr}%"></div>
                    <img class="road-car" src="img/Logos/LogoKikisCoche.png" alt="" style="left:${pr}%">
                    <span class="road-flag" aria-hidden="true">🏁</span>
                </div>
                <ol class="steps">
                    ${pasos.map(s => `<li class="${s.on ? 'is-on' : ''}"><span class="dot"></span>${s.txt}</li>`).join('')}
                </ol>
            </div>`;
    }

    function htmlMisPedidos() {
        const lista = misPedidos();
        if (!lista.length) {
            return `<div class="empty">
                <img src="img/Logos/LogoKikisCoche.png" alt="" class="empty-car">
                <h4>Aún no tienes pedidos</h4>
                <p>Cuando hagas uno, aquí verás cómo va: recibido, en preparación y terminado.</p>
                <button type="button" class="btn btn-primary" data-ir-carta>Hacer un pedido</button>
            </div>`;
        }
        const activos = lista.filter(p => ACTIVOS.includes(p.estado));
        const pasados = lista.filter(p => !ACTIVOS.includes(p.estado)).slice(0, 5);
        const tarjeta = p => {
            const e = Object.hasOwn(ESTADOS, p.estado) ? ESTADOS[p.estado] : { icono: "?", txt: "Estado desconocido" };
            return `
            <article class="order-card estado-${esc(p.estado)}">
                <header>
                    <div><span class="folio">Pedido #${esc(p.folio)}</span><small>${S.fechaHora(p.creado)} · ${p.entrega.tipo === 'domicilio' ? '🛵 Domicilio' : '🏪 Recoger'}</small></div>
                    <span class="estado-pill">${e.icono} ${e.txt}</span>
                </header>
                ${['rechazada', 'cancelada'].includes(p.estado) ? '' : htmlTracker(p)}
                <p class="order-msg">${esc(mensajeEstado(p))}</p>
                <p class="order-eta" data-eta="${esc(p.id)}">${textoEta(p)}</p>
                <details>
                    <summary>${p.items.reduce((s, i) => s + i.cantidad, 0)} productos · <b>${money(p.total)}</b> en efectivo</summary>
                    <ul class="mini-items">${p.items.map(i => `<li>${esc(i.cantidad)} × ${esc(i.nombre)}${i.resumen.length ? `<small>${i.resumen.map(esc).join(' · ')}</small>` : ''}</li>`).join('')}</ul>
                    ${p.pago.cambio ? `<p class="muted">Pagas con ${money(p.pago.pagaCon)} · cambio ${money(p.pago.cambio)}</p>` : ''}
                </details>
                <div class="order-actions">
                    ${p.estado === 'pendiente' ? `<button type="button" class="link-btn danger" data-cancelar="${esc(p.id)}">Cancelar pedido</button>` : ''}
                    ${!ACTIVOS.includes(p.estado) ? `<button type="button" class="link-btn" data-repetir="${esc(p.id)}">🔁 Volver a pedir</button>` : ''}
                    <a class="link-btn" href="tel:${CFG.negocio.telefono.replace(/\s/g, '')}">📞 Llamar al local</a>
                </div>
            </article>`;
        };
        return `
            ${activos.length ? activos.map(tarjeta).join('') : '<p class="muted center">No tienes pedidos en curso.</p>'}
            ${pasados.length ? `<h4 class="past-title">Pedidos anteriores</h4>${pasados.map(tarjeta).join('')}` : ''}`;
    }

    /* ---------- Píldora flotante de seguimiento ---------- */

    function actualizarPill() {
        const pill = $('#trackPill');
        const activo = misPedidos().find(p => ACTIVOS.includes(p.estado));
        if (!activo) { pill.hidden = true; return; }
        const e = ESTADOS[activo.estado];
        let extra = '';
        if (activo.eta && ['aceptada', 'preparando'].includes(activo.estado)) {
            const r = Math.max(0, Math.round((activo.eta.listo - Date.now()) / 60000));
            extra = ` · ${r} min`;
        }
        pill.hidden = false;
        pill.className = 'track-pill estado-' + activo.estado;
        pill.innerHTML = `<img src="img/Logos/LogoKikisCoche.png" alt=""><span><small>Pedido #${esc(activo.folio)}</small><b>${e.txt}${extra}</b></span>`;
    }

    function actualizarFab() {
        const n = piezasCarrito();
        $('#cartCount').textContent = n;
        $('#cartCount').hidden = !n;
        $('#cartTotal').textContent = n ? money(totalCarrito()) : 'Ordenar';
    }

    function bump() {
        const fab = $('#cartFab');
        fab.classList.remove('bump');
        void fab.offsetWidth;
        fab.classList.add('bump');
    }

    /* ---------- Avisos ---------- */

    function toast(msg, tipo = '') {
        const t = document.createElement('div');
        t.className = 'k-toast ' + tipo;
        t.setAttribute('role', 'status');
        t.textContent = msg;
        $('#toasts').appendChild(t);
        setTimeout(() => t.classList.add('out'), 3800);
        setTimeout(() => t.remove(), 4300);
    }

    const estadosVistos = {};
    function revisarCambios() {
        misPedidos().forEach(p => {
            const antes = estadosVistos[p.id];
            if (antes && antes !== p.estado) {
                const e = Object.hasOwn(ESTADOS, p.estado) ? ESTADOS[p.estado] : { icono: "?", txt: "Estado desconocido" };
                let msg = `Pedido #${esc(p.folio)}: ${e.txt}`;
                if (p.estado === 'aceptada' && p.eta) msg += ` · listo en ~${p.eta.minutos} min`;
                toast(msg, p.estado === 'rechazada' ? 'err' : 'ok');
                if (navigator.vibrate) navigator.vibrate([120, 60, 120]);
                sonar();
            }
            estadosVistos[p.id] = p.estado;
        });
        actualizarPill();
        if (!$('#drawer').hidden && vista !== 'checkout') renderDrawer();
        else if (!$('#drawer').hidden && vista === 'checkout') {
            const btn = $('#checkoutForm button[type=submit]');
            if (btn) btn.disabled = !S.aceptandoPedidos().ok;
        }
    }

    let audioCtx = null;
    function sonar() {
        try {
            audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
            [660, 880].forEach((f, i) => {
                const o = audioCtx.createOscillator(), g = audioCtx.createGain();
                o.frequency.value = f; o.type = 'sine';
                g.gain.setValueAtTime(0.0001, audioCtx.currentTime + i * 0.18);
                g.gain.exponentialRampToValueAtTime(0.2, audioCtx.currentTime + i * 0.18 + 0.02);
                g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + i * 0.18 + 0.16);
                o.connect(g).connect(audioCtx.destination);
                o.start(audioCtx.currentTime + i * 0.18); o.stop(audioCtx.currentTime + i * 0.18 + 0.18);
            });
        } catch (e) { /* sin audio */ }
    }

    /* =====================================================
       MARCADO BASE + EVENTOS
       ===================================================== */

    function inyectarMarcado() {
        document.body.insertAdjacentHTML('beforeend', `
            <button type="button" class="cart-fab" id="cartFab" aria-label="Ver mi pedido">
                <span class="fab-icon">🛒</span>
                <span id="cartTotal">Ordenar</span>
                <span class="fab-badge" id="cartCount" hidden>0</span>
            </button>
            <button type="button" class="track-pill" id="trackPill" hidden aria-label="Ver estado de mi pedido"></button>

            <div class="k-layer k-modal" id="armado" hidden role="dialog" aria-modal="true" aria-label="Personaliza tu producto">
                <div class="k-backdrop" data-cerrar></div>
                <div class="k-sheet"></div>
            </div>

            <div class="k-layer k-drawer" id="drawer" hidden role="dialog" aria-modal="true" aria-label="Mi pedido">
                <div class="k-backdrop" data-cerrar></div>
                <aside class="drawer-panel">
                    <header class="drawer-head">
                        <img src="img/Logos/LogoKikisCoche.png" alt="">
                        <div class="drawer-tabs" role="tablist">
                            <button type="button" class="drawer-tab" data-vista="carrito">🛒 Mi carrito</button>
                            <button type="button" class="drawer-tab" data-vista="pedidos">🚗 Mis pedidos <span class="tab-badge" id="tabPedidosBadge" hidden></span></button>
                        </div>
                        <button type="button" class="k-close" data-cerrar aria-label="Cerrar">✕</button>
                    </header>
                    <div class="drawer-body" id="drawerBody"></div>
                </aside>
            </div>
            <div class="k-toasts" id="toasts" aria-live="polite"></div>
        `);
    }

    function eventos() {
        $('#cartFab').addEventListener('click', () => abrirDrawer('carrito'));
        $('#trackPill').addEventListener('click', () => abrirDrawer('pedidos'));
        $$('[data-abrir-pedido]').forEach(a => a.addEventListener('click', e => { e.preventDefault(); abrirDrawer(a.dataset.abrirPedido || 'carrito'); }));

        $('#armado').addEventListener('click', e => {
            if (e.target.closest('[data-cerrar]')) { cerrarCapa('#armado'); armado = null; return; }
            manejarArmado(e);
        });
        $('#armado').addEventListener('change', e => { if (e.target.id === 'optOrilla' || e.target.id === 'optMitad') {
            if (e.target.id === 'optMitad') { armado.cfg.mitad = e.target.value || null; armado.cfg.quitar = []; }
            else armado.cfg.orilla = e.target.checked;
            const n = $('#optNotas'); if (n) armado.cfg.notas = n.value;
            const sc = $('#armado .sheet-body').scrollTop; renderArmado(); $('#armado .sheet-body').scrollTop = sc;
        }});

        const drawer = $('#drawer');
        drawer.addEventListener('click', e => {
            const t = e.target;
            if (t.closest('[data-cerrar]')) { if (vista === 'checkout') guardarCamposCheckout(); cerrarCapa('#drawer'); return; }
            const tab = t.closest('.drawer-tab');
            if (tab) { if (vista === 'checkout') guardarCamposCheckout(); vista = tab.dataset.vista; renderDrawer(); return; }
            if (t.closest('[data-ir-carta]')) {
                cerrarCapa('#drawer');
                document.getElementById('menu').scrollIntoView({ behavior: 'smooth' });
                return;
            }
            const cantBtn = t.closest('[data-linea-cant]');
            if (cantBtn) {
                const key = cantBtn.closest('[data-key]').dataset.key;
                const l = carrito.find(x => x.key === key);
                l.cantidad += Number(cantBtn.dataset.lineaCant);
                if (l.cantidad < 1) carrito = carrito.filter(x => x.key !== key);
                guardarCarrito(); renderDrawer(); return;
            }
            if (t.closest('[data-quitar-linea]')) {
                carrito = carrito.filter(x => x.key !== t.closest('[data-quitar-linea]').dataset.quitarLinea);
                guardarCarrito(); renderDrawer(); return;
            }
            if (t.closest('[data-editar]')) {
                const l = carrito.find(x => x.key === t.closest('[data-editar]').dataset.editar);
                abrirArmado(l.productoId, l); return;
            }
            if (t.closest('[data-reciente]')) {
                const r = S.leer(S.K.RECIENTES, [])[Number(t.closest('[data-reciente]').dataset.reciente)];
                agregarLinea(crearLinea(r.productoId, r.cfg, 1));
                toast(`${r.nombre} agregado`, 'ok'); bump(); renderDrawer(); return;
            }
            if (t.closest('[data-a-checkout]')) { vista = 'checkout'; renderDrawer(); restaurarBorrador(); $('#drawerBody').scrollTop = 0; return; }
            if (t.closest('[data-a-carrito]')) { guardarCamposCheckout(); vista = 'carrito'; renderDrawer(); return; }
            if (t.closest('[data-paga]')) { checkout.pagaCon = t.closest('[data-paga]').dataset.paga; rerenderCheckout(); return; }
            if (t.closest('[data-borrar-dir]')) {
                e.preventDefault();
                const i = Number(t.closest('[data-borrar-dir]').dataset.borrarDir);
                const dirs = S.leer(S.K.DIRECCIONES, []); dirs.splice(i, 1); S.escribir(S.K.DIRECCIONES, dirs);
                checkout.dirSel = dirs.length ? 0 : 'nueva'; rerenderCheckout(); return;
            }
            if (t.closest('[data-gps]')) { pedirGps(); return; }
            if (t.closest('[data-cancelar]')) {
                const id = t.closest('[data-cancelar]').dataset.cancelar;
                if (!confirm('¿Cancelar este pedido?')) return;
                const p = S.pedido(id);
                if (p && p.estado === 'pendiente') {
                    S.actualizarPedido(id, x => { x.estado = 'cancelada'; return x; });
                    estadosVistos[id] = 'cancelada';
                    toast('Pedido cancelado'); renderDrawer(); actualizarPill();
                } else {
                    toast('El local ya tomó tu pedido; llámanos para cambios.', 'err'); renderDrawer();
                }
                return;
            }
            if (t.closest('[data-repetir]')) {
                const p = S.pedido(t.closest('[data-repetir]').dataset.repetir);
                p.items.forEach(i => { if (prodPorId[i.productoId]) agregarLinea(crearLinea(i.productoId, i.cfg, i.cantidad)); });
                vista = 'carrito'; renderDrawer(); toast('Productos agregados al carrito', 'ok'); return;
            }
        });

        drawer.addEventListener('change', e => {
            const t = e.target;
            if (t.name === 'tipo') { checkout.tipo = t.value; rerenderCheckout(); }
            else if (t.name === 'dirSel') { checkout.dirSel = t.value === 'nueva' ? 'nueva' : Number(t.value); rerenderCheckout(); }
        });
        drawer.addEventListener('input', e => { if (e.target.name === 'pagaOtro') { checkout.pagaOtro = e.target.value; calcularCambio(); } });
        drawer.addEventListener('submit', enviarPedido);

        document.addEventListener('keydown', e => {
            if (e.key !== 'Escape') return;
            if (!$('#armado').hidden) { cerrarCapa('#armado'); armado = null; }
            else if (!$('#drawer').hidden) { if (vista === 'checkout') guardarCamposCheckout(); cerrarCapa('#drawer'); }
        });
    }

    function pedirGps() {
        const st = $('.gps-status');
        if (!navigator.geolocation) { st.textContent = 'Tu navegador no permite ubicación.'; return; }
        st.textContent = 'Obteniendo ubicación…';
        navigator.geolocation.getCurrentPosition(pos => {
            checkout.gps = { lat: +pos.coords.latitude.toFixed(6), lng: +pos.coords.longitude.toFixed(6) };
            rerenderCheckout();
        }, () => {
            st.textContent = 'No se pudo obtener (revisa permisos). Escribe la dirección.';
        }, { enableHighAccuracy: true, timeout: 10000 });
    }

    /* =====================================================
       INICIO
       ===================================================== */

    document.addEventListener('DOMContentLoaded', () => {
        renderCarta();
        inyectarMarcado();
        eventos();
        actualizarFab();
        misPedidos().forEach(p => { estadosVistos[p.id] = p.estado; });
        actualizarPill();

        S.alCambiar(revisarCambios);
        // refresco suave de la barra y minutos restantes
        setInterval(() => {
            actualizarPill();
            if (!$('#drawer').hidden && vista === 'pedidos') {
                misPedidos().forEach(p => {
                    const tr = document.querySelector(`[data-tracker="${CSS.escape(String(p.id))}"]`);
                    if (tr) {
                        const pr = progreso(p);
                        tr.querySelector('.road-fill').style.width = pr + '%';
                        tr.querySelector('.road-car').style.left = pr + '%';
                    }
                    const eta = document.querySelector(`[data-eta="${CSS.escape(String(p.id))}"]`);
                    if (eta) eta.innerHTML = textoEta(p);
                });
            }
        }, 15000);
    });

    // Para depurar desde la consola
    window.KPedido = { abrirDrawer, abrirArmado, calcular };
})();
