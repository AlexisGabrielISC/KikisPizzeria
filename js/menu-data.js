/* =========================================================
   KIKI'S PIZZA — Catálogo del menú
   La carta de la página y el armado de pedidos salen de aquí.
   tipo: 'pizza' (usa tamaños) | 'simple' (precio fijo u opciones)
   ========================================================= */

window.KIKIS_MENU = {
    categorias: [
        { id: 'pizzas',     nombre: 'Pizzas',     icono: '🍕' },
        { id: 'sandwiches', nombre: 'Sandwiches', icono: '🥖' },
        { id: 'antojos',    nombre: 'Antojos',    icono: '🍟' },
        { id: 'pastas',     nombre: 'Pastas',     icono: '🍝' },
        { id: 'ensaladas',  nombre: 'Ensaladas',  icono: '🥬' }
    ],

    /* Ingredientes disponibles para extras / arma tu pizza */
    ingredientes: [
        { id: 'pepperoni',   nombre: 'Pepperoni' },
        { id: 'jamon',       nombre: 'Jamón' },
        { id: 'salchicha',   nombre: 'Salchicha' },
        { id: 'chorizo',     nombre: 'Chorizo' },
        { id: 'carne',       nombre: 'Carne molida' },
        { id: 'tocino',      nombre: 'Tocino' },
        { id: 'pollo',       nombre: 'Pollo a la parrilla' },
        { id: 'pina',        nombre: 'Piña' },
        { id: 'champinones', nombre: 'Champiñones' },
        { id: 'morron',      nombre: 'Chile morrón' },
        { id: 'cebolla',     nombre: 'Cebolla' },
        { id: 'jalapeno',    nombre: 'Jalapeños' },
        { id: 'aceitunas',   nombre: 'Aceitunas' },
        { id: 'elote',       nombre: 'Elote' },
        { id: 'queso',       nombre: 'Extra queso' },
        { id: 'camaron',     nombre: 'Camarón', premium: true },
        { id: 'arrachera',   nombre: 'Arrachera', premium: true }
    ],

    productos: [
        /* ---------------- PIZZAS ---------------- */
        { id: 'pepperoni', cat: 'pizzas', tipo: 'pizza', nombre: 'Pepperoni', tag: 'Clásica',
          desc: 'Salsa de pizza, pepperoni y extra queso.',
          ingredientes: ['Pepperoni', 'Extra queso'] },
        { id: 'carnes-frias', cat: 'pizzas', tipo: 'pizza', nombre: 'Carnes Frías',
          desc: 'Jamón, salchicha, chorizo, pepperoni, carne molida.',
          ingredientes: ['Jamón', 'Salchicha', 'Chorizo', 'Pepperoni', 'Carne molida'] },
        { id: 'kikis-combinada', cat: 'pizzas', tipo: 'pizza', nombre: "Kiki's Combinada", tagGold: '⭐ Especial', destacado: true,
          desc: 'Jamón, salchicha, pepperoni, chorizo, chile, morrón, champiñones y cebolla.',
          ingredientes: ['Jamón', 'Salchicha', 'Pepperoni', 'Chorizo', 'Chile', 'Morrón', 'Champiñones', 'Cebolla'] },
        { id: 'italiana', cat: 'pizzas', tipo: 'pizza', nombre: 'Italiana',
          desc: 'Carne molida, pepperoni, champiñones, chile, morrón y cebolla.',
          ingredientes: ['Carne molida', 'Pepperoni', 'Champiñones', 'Chile', 'Morrón', 'Cebolla'] },
        { id: 'hawaiiana', cat: 'pizzas', tipo: 'pizza', nombre: 'Hawaiiana',
          desc: 'Piña, jamón y salchicha.',
          ingredientes: ['Piña', 'Jamón', 'Salchicha'] },
        { id: '5-quesos', cat: 'pizzas', tipo: 'pizza', nombre: '5 Quesos',
          desc: 'Mozzarella, azadero, parmesano, monterrey y gouda.',
          ingredientes: ['Mozzarella', 'Asadero', 'Parmesano', 'Monterrey', 'Gouda'] },
        { id: 'jalapena', cat: 'pizzas', tipo: 'pizza', nombre: 'Jalapeña',
          desc: 'Chorizo, carne molida, chile morrón, cebolla y jalapeños.',
          ingredientes: ['Chorizo', 'Carne molida', 'Chile morrón', 'Cebolla', 'Jalapeños'] },
        { id: 'vegetariana', cat: 'pizzas', tipo: 'pizza', nombre: 'Vegetariana',
          desc: 'Elote, aceitunas, chile morrón, cebolla y champiñones.',
          ingredientes: ['Elote', 'Aceitunas', 'Chile morrón', 'Cebolla', 'Champiñones'] },
        { id: 'bbq', cat: 'pizzas', tipo: 'pizza', nombre: 'BBQ',
          desc: 'Queso mozzarella, pollo a la parrilla, salsa BBQ, cebolla roja y cilantro.',
          ingredientes: ['Pollo a la parrilla', 'Salsa BBQ', 'Cebolla roja', 'Cilantro'] },
        { id: 'mar-y-tierra', cat: 'pizzas', tipo: 'pizza', nombre: 'Mar y Tierra', recargo: 40,
          desc: 'Queso, camarones a la parrilla, tocino, cebolla y chile morrón.',
          ingredientes: ['Camarones', 'Tocino', 'Cebolla', 'Chile morrón'] },
        { id: 'arrachera', cat: 'pizzas', tipo: 'pizza', nombre: 'Pizza de Arrachera', recargo: 40,
          desc: 'Cebolla, chile morrón, champiñones y arrachera.',
          ingredientes: ['Cebolla', 'Chile morrón', 'Champiñones', 'Arrachera'] },
        { id: 'chicago', cat: 'pizzas', tipo: 'pizza', nombre: 'Pizza Estilo Chicago', tagGold: '⭐ Novedades', destacado: true,
          desc: 'MUCHO QUESO, pepperoni, salsa estilo Chicago.',
          ingredientes: ['Pepperoni', 'Salsa estilo Chicago'],
          tamanos: { mediana: 210, grande: 250 }, sinOrilla: true, sinMitad: true },
        { id: 'arma-tu-pizza', cat: 'pizzas', tipo: 'pizza', nombre: 'Arma tu Pizza', tag: 'A tu gusto', armable: true, sinMitad: true,
          desc: 'Elige tamaño y tus ingredientes favoritos. Incluye 3 ingredientes.',
          ingredientes: [] },

        /* ---------------- SANDWICHES ---------------- */
        { id: 'sandwich-cesar', cat: 'sandwiches', tipo: 'simple', nombre: 'César', precio: 100,
          desc: 'Pollo a la parrilla, lechuga romana, queso parmesano, jitomate, cebolla y aderezo.' },
        { id: 'sandwich-italiano', cat: 'sandwiches', tipo: 'simple', nombre: 'Italiano', precio: 100,
          desc: 'Salchicha italiana, vegetales a la parrilla con queso asadero.' },
        { id: 'sandwich-arrachera', cat: 'sandwiches', tipo: 'simple', nombre: 'De Arrachera', precio: 120,
          desc: 'Arrachera a la parrilla, jitomate, cebolla, lechuga y queso asadero.' },

        /* ---------------- ANTOJOS ---------------- */
        { id: 'calzone', cat: 'antojos', tipo: 'simple', nombre: 'Pizza Calzone', precio: 90,
          desc: 'Horneado en horno de leña.' },
        { id: 'chicken-bake', cat: 'antojos', tipo: 'simple', nombre: 'Chicken Bake', precio: 100,
          desc: 'Pollo, cebolla y tocino.' },
        { id: 'alitas', cat: 'antojos', tipo: 'simple', nombre: 'Alitas de Pollo', precio: 100,
          desc: 'Bañadas en salsa: BBQ, Búfalo o Habanero.',
          opciones: [{ id: 'salsa', nombre: 'Salsa', choices: [
              { id: 'bbq', nombre: 'BBQ' }, { id: 'bufalo', nombre: 'Búfalo' }, { id: 'habanero', nombre: 'Habanero' }] }] },
        { id: 'papas', cat: 'antojos', tipo: 'simple', nombre: 'Papas a la Francesa', precio: 40,
          desc: 'El complemento perfecto, doraditas y crujientes.' },
        { id: 'dedos-queso', cat: 'antojos', tipo: 'simple', nombre: 'Dedos de Queso', precio: 100,
          desc: 'Crujientes por fuera, queso derretido por dentro.' },

        /* ---------------- PASTAS ---------------- */
        { id: 'marinera', cat: 'pastas', tipo: 'simple', nombre: 'Marinera',
          desc: 'Salsa de tomate casera, champiñones, queso parmesano.',
          opciones: [{ id: 'proteina', nombre: 'Proteína', choices: [
              { id: 'pollo', nombre: 'Pollo', precio: 90 }, { id: 'camaron', nombre: 'Camarón', precio: 90 },
              { id: 'combinado', nombre: 'Combinado', precio: 130 }] }] },
        { id: 'alfredo', cat: 'pastas', tipo: 'simple', nombre: 'Alfredo',
          desc: 'Una cremosa salsa alfredo con champiñones.',
          opciones: [{ id: 'proteina', nombre: 'Proteína', choices: [
              { id: 'pollo', nombre: 'Pollo', precio: 90 }, { id: 'camaron', nombre: 'Camarón', precio: 90 },
              { id: 'combinado', nombre: 'Combinado', precio: 130 }] }] },
        { id: 'bolonesa', cat: 'pastas', tipo: 'simple', nombre: 'Boloñesa', precio: 90,
          desc: 'Salchicha italiana, champiñones, acompañada con su rica salsa casera tipo boloñesa.' },
        { id: 'lasagna', cat: 'pastas', tipo: 'simple', nombre: 'Lasagna Italiana', precio: 90,
          desc: 'Capas de pasta, carne y abundante queso gratinado al horno de leña.' },
        { id: 'kung-pao', cat: 'pastas', tipo: 'simple', nombre: 'Kung Pao',
          desc: 'Cacahuate, chile de árbol, cebollín y spaguetti acompañado de una rica salsa china.',
          opciones: [{ id: 'proteina', nombre: 'Proteína', choices: [
              { id: 'pollo', nombre: 'Pollo', precio: 90 }, { id: 'camaron', nombre: 'Camarón', precio: 90 },
              { id: 'combinado', nombre: 'Combinado', precio: 130 }] }] },

        /* ---------------- ENSALADAS ---------------- */
        { id: 'ensalada-casa', cat: 'ensaladas', tipo: 'simple', nombre: 'De la Casa', precio: 100,
          desc: 'Pechuga de pollo a la parrilla, lechuga italiana, romana con frutas, tocino frito y jitomate.' },
        { id: 'ensalada-chef', cat: 'ensaladas', tipo: 'simple', nombre: 'Especialidad del Chef', precio: 100,
          desc: 'Lechugas frescas con nueces caramelizadas, apio, manzana, uvas, queso, aderezo de la casa y pollo a la parrilla.' },
        { id: 'ensalada-cesar', cat: 'ensaladas', tipo: 'simple', nombre: 'César',
          desc: 'Lechuga italiana y romana, crutones, queso parmesano, acompañada con aderezo César.',
          opciones: [{ id: 'proteina', nombre: 'Proteína', choices: [
              { id: 'pollo', nombre: 'Pollo a la parrilla', precio: 90 }, { id: 'camarones', nombre: 'Camarones', precio: 130 }] }] },
        { id: 'ensalada-hawaiana', cat: 'ensaladas', tipo: 'simple', nombre: 'Hawaiana', precio: 100,
          desc: 'Lechuga fresca, jamón, piña, salchicha, tocino crujiente y aderezo César ranchero.' }
    ],

    notasCategoria: {
        sandwiches: 'Sandwiches italianos horneados en casa en horno de leña.',
        antojos: 'Especialidades horneadas y complementos crujientes.',
        pastas: 'Nuestras pastas con un gran sabor y variedad para recordarte que estás en un restaurante de comida italiana.',
        ensaladas: 'Todas nuestras ensaladas están elaboradas con hortalizas de la mejor calidad.'
    }
};
