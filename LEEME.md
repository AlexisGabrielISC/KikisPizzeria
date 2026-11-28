# Kiki's Pizza: pedidos en línea (prototipo)

## Cómo probarlo con Live Server (2 ventanas)
1. Abre la carpeta `KikisPizzeria` en VS Code y haz clic derecho en `index.html` → **Open with Live Server**.
2. **Ventana del cliente:** `http://127.0.0.1:5500/index.html`
3. **Ventana del local:** `http://127.0.0.1:5500/negocio/panel.html` · **PIN inicial: 2008** (cámbialo en ⚙️ Ajustes).
4. Usa el **mismo navegador** para las dos ventanas (pueden ser dos pestañas o dos ventanas lado a lado).
   Se comunican por `localStorage`, así que deben estar en el mismo origen (`127.0.0.1:5500`).
   No mezcles `localhost` con `127.0.0.1`.

> `js/config.js` trae `modoPrueba: true` para que puedas probar fuera del horario.
> Ponlo en `false` al publicar.

## Flujo
Cliente arma su pedido → **Pendiente** (cola del local) → el local **acepta con un tiempo** o rechaza con motivo →
**Recibido** → **Preparando** → **Terminado** (se genera el ticket) → **Entregado**.
El cliente ve el avance en la barra con el cochecito (botón "Mis pedidos" o la píldora abajo a la izquierda).

## Panel del local: atajos
| Tecla | Acción |
|---|---|
| ↑ ↓ / ← → | Elegir pedido / columna |
| Enter | Siguiente paso (acepta con el tiempo sugerido, prepara, termina, entrega) |
| 1–6 | Aceptar con un tiempo rápido |
| X | Rechazar (1–4 para elegir el motivo) |
| P / T / E | Preparar / Terminar + ticket / Entregado |
| + / − | ±5 min al tiempo prometido |
| I | Ver / reimprimir ticket |
| R | Pausar / reanudar pedidos en línea |
| S · M · ? | Ajustes · Sonido · Ayuda |
| Alt+1 / Alt+2 | Cola / Registro |

**Tiempo sugerido** = tiempo base de la categoría más lenta del pedido + minutos por pieza extra + (minutos de trabajo
que quedan en cocina ÷ órdenes en paralelo), redondeado a 5 min. Todo se ajusta en ⚙️ Ajustes.

## Tickets e impresión
- Al **terminar** un pedido se genera el ticket (80 o 58 mm) y queda guardado siempre en el **Registro**.
- Modo en Ajustes: *Imprimir*, *Guardar .txt* (si no hay impresora), *Ambos* o *Solo registrar*.
- Por seguridad, el navegador **siempre muestra el diálogo de impresión**. Para que imprima directo en la
  impresora predeterminada sin preguntar, abre Chrome/Edge para el panel con:
  `chrome.exe --kiosk-printing --app=http://127.0.0.1:5500/negocio/panel.html`
  (crea un acceso directo con ese destino).
- Un navegador no puede detectar si hay una impresora conectada; por eso existe el modo ".txt".

## Registro (ingresos, gastos, inventario)
Muestra ingresos, gastos, balance, ticket promedio y productos vendidos (la base para tu inventario) por día.
Puedes capturar gastos y exportar Ventas, Productos y Gastos a CSV (se abren en Excel), y Tickets a TXT.
También hay **Respaldo / Importar** en JSON.

## Qué guarda cada cliente en su navegador
Nombre y teléfono, direcciones usadas (hasta 5, con GPS opcional), productos recientes ("Pedir de nuevo"),
carrito y sus pedidos.

## Dónde editar
- `js/config.js`: horarios, precios de tamaños, **precios de ingredientes extra (son de ejemplo)**, envío, tiempos y PIN.
- `js/menu-data.js`: productos, ingredientes y opciones.
- `js/store.js`: capa de datos. Es lo único que se cambia para conectar un servidor real.

## Límites del prototipo (importante antes de publicar)
- Sin servidor, el cliente y el local **solo se comunican en el mismo navegador**. En internet, cada cliente
  usa su propio teléfono, así que se necesita un backend (Firebase, Supabase, o Node/PHP con base de datos).
  El código ya está separado en `store.js` para ese cambio.
- El PIN oculta el panel, pero en un sitio estático **cualquiera que conozca la URL puede descargar el archivo**.
  La protección real ("que nadie pueda entrar de ningún modo") requiere un login del lado del servidor.
  Mientras tanto, cambia el PIN y renombra la carpeta `negocio/` por algo difícil de adivinar.
