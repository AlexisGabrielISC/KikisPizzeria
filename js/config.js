/* =========================================================
   KIKI'S PIZZA — Configuración general del negocio
   Edita aquí precios, horarios y tiempos. Lo usan tanto la
   página de clientes como el panel del local.
   ========================================================= */

window.KIKIS_CONFIG = {
    negocio: {
        nombre: "Kiki's Pizza",
        telefono: '445 458 5767',
        direccion: 'Calle Del Cartero 42, Col. Constituyentes, Moroleón, Gto.',
        zonaHoraria: 'America/Mexico_City'
    },

    /* MODO PRUEBA: si es true se pueden hacer pedidos aunque el local
       esté fuera de horario (útil para probar con Live Server de noche).
       Ponlo en false cuando lo publiques. */
    modoPrueba: true,

    /* Horario por día (0 = domingo ... 6 = sábado). null = cerrado.
       Horas en formato 24 h. Coincide con la tabla de la página. */
    horarios: {
        0: { abre: '13:00', cierra: '22:00' },
        1: { abre: '13:30', cierra: '22:00' },
        2: { abre: '13:30', cierra: '22:00' },
        3: { abre: '13:30', cierra: '22:00' },
        4: { abre: '13:30', cierra: '22:00' },
        5: { abre: '13:30', cierra: '22:00' },
        6: { abre: '13:00', cierra: '22:00' }
    },

    /* Tamaños de pizza: precio normal y con orilla de queso (null = no aplica) */
    tamanos: [
        { id: 'mini',       nombre: 'Mini',       precio: 70,  orilla: null },
        { id: 'individual', nombre: 'Individual', precio: 90,  orilla: null },
        { id: 'chica',      nombre: 'Chica',      precio: 120, orilla: 140 },
        { id: 'mediana',    nombre: 'Mediana',    precio: 160, orilla: 180 },
        { id: 'grande',     nombre: 'Grande',     precio: 190, orilla: 210 },
        { id: 'familiar',   nombre: 'Familiar',   precio: 210, orilla: 230 }
    ],

    /* ⚠️ PRECIOS DE EJEMPLO para ingredientes extra: ajústalos a los reales */
    precioIngredienteExtra: 15,
    precioIngredientePremium: 35,
    ingredientesIncluidosArmaTuPizza: 3,

    /* Envío a domicilio */
    envio: {
        costo: 0,                      // 0 = se muestra "por confirmar"
        texto: 'Costo de envío se confirma por teléfono'
    },

    /* Valores iniciales del panel (el local puede cambiarlos en Ajustes) */
    panelPorDefecto: {
        recibiendo: true,              // aceptar pedidos nuevos
        capacidad: 2,                  // órdenes que la cocina prepara en paralelo
        presets: [10, 15, 20, 25, 30, 45],
        tiempoReparto: 15,             // minutos aprox. de entrega a domicilio
        minutosPorPiezaExtra: 3,       // cada pieza adicional suma este tiempo
        tiemposCategoria: {            // minutos base de preparación
            pizzas: 15, sandwiches: 8, antojos: 10, pastas: 12, ensaladas: 6
        },
        ticket: {
            modo: 'imprimir',          // 'imprimir' | 'txt' | 'ambos' | 'registrar'
            ancho: 80                  // 58 u 80 mm
        },
        sonido: true
    },

    /* PIN del panel del local, guardado como hash SHA-256 de "kikis:" + PIN.
       PIN inicial: 2008  → cámbialo desde Ajustes del panel. */
    pinHash: 'b3361713a366dcd2b3a7e87fb50ce6b22698cc43eec7a14c96a5bb0abf01a69b'
};
