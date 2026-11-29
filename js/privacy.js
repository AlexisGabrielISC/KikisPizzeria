/* Elección explícita para cargar un tercero; no se guarda el consentimiento. */
document.addEventListener('DOMContentLoaded', () => {
    const map = document.getElementById('privacyMap');
    const load = document.getElementById('loadMap');
    const unload = document.getElementById('unloadMap');
    const container = document.getElementById('mapContainer');
    load.addEventListener('click', () => {
        const url = new URL(map.dataset.mapUrl);
        if (url.origin !== 'https://www.google.com' || url.pathname !== '/maps/embed') return;
        const frame = document.createElement('iframe');
        frame.title = 'Ubicación de Kiki’s Pizza en Google Maps';
        frame.className = 'mapa';
        frame.referrerPolicy = 'no-referrer';
        frame.width = '80%';
        frame.height = '450';
        frame.src = url.href;
        container.replaceChildren(frame);
        load.hidden = true;
        unload.hidden = false;
        unload.focus();
    });
    unload.addEventListener('click', () => {
        container.replaceChildren();
        unload.hidden = true;
        load.hidden = false;
        load.focus();
    });
    document.getElementById('clearCustomerData').addEventListener('click', () => {
        if (!confirm('Se borrarán el carrito, las preferencias y el historial de esta pestaña. No se borrarán los registros de pedidos del panel. ¿Continuar?')) return;
        try {
            for (const key of ['cliente','direcciones','recientes','misPedidos','carrito','ultimaEntrega']) {
                sessionStorage.removeItem('kikis.' + key);
                localStorage.removeItem('kikis.' + key);
            }
            location.reload();
        } catch (_) {
            document.getElementById('privacyStatus').textContent = 'No fue posible borrar el almacenamiento.';
        }
    });
});
