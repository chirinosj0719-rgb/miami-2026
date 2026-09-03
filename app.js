/* ══════════════════════════════════════════════════════════════════
   MIAMI 2026 — Itinerario interactivo
   JavaScript vanilla, sin dependencias ni build step.

   Todo lo que se ve sale de itinerario_data.json. Para cambiar el
   viaje (horas, lugares, restaurantes, tips) se edita ese archivo:
   este código no tiene contenido escrito a mano.
   ══════════════════════════════════════════════════════════════════ */

(function () {
  'use strict';

  /* ─── Estado de la app ───────────────────────────────────────── */
  var DATOS = null;          // el JSON completo, una vez cargado
  var pestanaActiva = 'itinerario';
  var pila = [];             // pantallas abiertas encima (día, recorrido)
  var indiceHoy = -1;        // posición en DATOS.dias del día de hoy (-1 si no aplica)

  var APUNTES = [];          // apuntes de compras, cargados de IndexedDB
  var ALMACEN_OK = false;    // ¿este navegador deja guardar apuntes?
  var filtroApuntes = 'todos';

  /* Qué bloques del itinerario ya se hicieron.
     Forma: { "d3::9:00–12:30::Old money": "hecho" | "saltado" } */
  var MARCAS = {};

  /* Color de acento por tipo de bloque. Las claves son el campo
     "tipo" del JSON; si aparece un tipo nuevo cae en el gris. */
  var COLOR_TIPO = {
    compras: 'var(--c-compras)',
    comida:  'var(--c-comida)',
    turismo: 'var(--c-turismo)',
    viaje:   'var(--c-viaje)',
    libre:   'var(--c-libre)',
    clase:   'var(--c-clase)'   /* universidad y academia: horario fijo */
  };

  /* Etiqueta legible del chip de cada bloque */
  var NOMBRE_TIPO = {
    compras: 'Compras',
    comida:  'Comida',
    turismo: 'Turismo',
    viaje:   'Viaje',
    libre:   'Libre',
    clase:   'Fijo'
  };

  /* Color y etiqueta por tipo de día */
  var COLOR_DIA = {
    llegada: 'var(--c-viaje)',
    compras: 'var(--c-compras)',
    salida:  'var(--c-turismo)',
    regreso: 'var(--c-viaje)'
  };

  var NOMBRE_DIA = {
    llegada: 'Llegada',
    compras: 'Compras',
    salida:  'Salida',
    regreso: 'Regreso'
  };

  /* Pestañas de la barra inferior. El icono es el path de un SVG. */
  var PESTANAS = [
    { id: 'itinerario',   nombre: 'Itinerario', icono: 'M7 3v3M17 3v3M3.5 9.5h17M5 6h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z' },
    { id: 'restaurantes', nombre: 'Comida',     icono: 'M6 3v8a2 2 0 0 0 4 0V3M8 11v10M17 3c-1.5 1-2.5 3-2.5 6 0 2 .8 3 2 3.2V21' },
    { id: 'apuntes',      nombre: 'Apuntes',    icono: 'M3 8.5A1.5 1.5 0 0 1 4.5 7h2.2l1.2-2h8.2l1.2 2h2.2A1.5 1.5 0 0 1 21 8.5v9A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5zM15.4 13a3.4 3.4 0 1 1-6.8 0 3.4 3.4 0 0 1 6.8 0z' },
    { id: 'tips',         nombre: 'Tips',       icono: 'M9 21h6M10 18h4M12 3a6 6 0 0 1 4 10.5c-.6.6-1 1.4-1 2.2v.3H9v-.3c0-.8-.4-1.6-1-2.2A6 6 0 0 1 12 3z' }
  ];

  /* Claves de "viaje" que NO van en la tarjeta de resumen: o se muestran
     en el encabezado, o son fechas internas para calcular el día de hoy. */
  var VIAJE_OCULTO = ['titulo', 'subtitulo', 'fechas', 'fecha_inicio', 'fecha_fin'];

  /* ══════════════════════════════════════════════════════════════
     ALMACÉN DE APUNTES (IndexedDB)

     Los apuntes de compras (foto + precio + estado) se guardan en el
     propio celular, con IndexedDB. Se usa IndexedDB y no localStorage
     porque las fotos pesan y localStorage se llena a los ~5 MB.

     Importante: esto vive SOLO en este teléfono y en este navegador.
     No se sube a GitHub ni lo ve nadie más. Si borras los datos del
     navegador, se pierde — por eso hay un botón de "Exportar".
     ══════════════════════════════════════════════════════════════ */
  var Almacen = (function () {
    var NOMBRE_BD = 'miami-2026';
    var TIENDA = 'apuntes';    // los apuntes de compras (foto + precio)
    var MARCAS = 'estados';    // qué bloques del itinerario ya se hicieron
    var VERSION_BD = 2;
    var bd = null;

    /* Abre (o crea) la base de datos. Se reutiliza la misma conexión.

       Lleva un límite de tiempo a propósito: en modo incógnito y en
       algunos navegadores, indexedDB.open() se queda colgado sin dar
       error ni éxito. Sin este corte, la pestaña de apuntes se quedaría
       esperando para siempre. */
    function abrir() {
      if (bd) return Promise.resolve(bd);

      var intento = new Promise(function (ok, falla) {
        if (!window.indexedDB) { falla(new Error('sin-indexeddb')); return; }
        var pedido;
        try { pedido = indexedDB.open(NOMBRE_BD, VERSION_BD); }
        catch (e) { falla(e); return; }

        /* Se crean las tiendas que falten. Al subir de versión, esto
           corre solo y no toca lo que ya estaba guardado. */
        pedido.onupgradeneeded = function () {
          var db = pedido.result;
          if (!db.objectStoreNames.contains(TIENDA)) {
            db.createObjectStore(TIENDA, { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains(MARCAS)) {
            db.createObjectStore(MARCAS, { keyPath: 'id' });
          }
        };
        pedido.onsuccess = function () { bd = pedido.result; ok(bd); };
        pedido.onerror = function () { falla(pedido.error); };
        pedido.onblocked = function () { falla(new Error('bloqueada')); };
      });

      var limite = new Promise(function (_, falla) {
        setTimeout(function () { falla(new Error('tiempo-agotado')); }, 3000);
      });

      return Promise.race([intento, limite]);
    }

    /* Envuelve una transacción en una promesa */
    function transaccion(tienda, modo, accion) {
      return abrir().then(function (db) {
        return new Promise(function (ok, falla) {
          var tx = db.transaction(tienda, modo);
          var pedido = accion(tx.objectStore(tienda));
          tx.oncomplete = function () { ok(pedido && pedido.result); };
          tx.onerror = function () { falla(tx.error); };
          tx.onabort = function () { falla(tx.error); };
        });
      });
    }

    return {
      /* Devuelve todos los apuntes, del más nuevo al más viejo */
      todos: function () {
        return transaccion(TIENDA, 'readonly', function (t) { return t.getAll(); })
          .then(function (lista) {
            return (lista || []).sort(function (a, b) { return b.creado - a.creado; });
          });
      },
      guardar: function (item) {
        return transaccion(TIENDA, 'readwrite', function (t) { return t.put(item); });
      },
      borrar: function (id) {
        return transaccion(TIENDA, 'readwrite', function (t) { return t.delete(id); });
      },

      /* Marcas del itinerario: se guardan todas juntas en un solo
         registro, porque son pocas y así es una lectura y una escritura. */
      leerMarcas: function () {
        return transaccion(MARCAS, 'readonly', function (t) { return t.get('bloques'); })
          .then(function (reg) { return (reg && reg.mapa) || {}; })
          .catch(function () { return {}; });
      },
      guardarMarcas: function (mapa) {
        return transaccion(MARCAS, 'readwrite', function (t) {
          return t.put({ id: 'bloques', mapa: mapa });
        });
      },
      /* ¿Se puede guardar en este navegador? */
      disponible: function () {
        return abrir().then(function () { return true; })
                      .catch(function () { return false; });
      },

      /* Pide al navegador que NO borre estos datos.

         Sin esto, los navegadores se reservan el derecho de tirar lo
         guardado cuando el celular anda justo de espacio, y Safari en
         iPhone lo borra solo si pasas ~7 días sin abrir la página. Con
         el permiso concedido, los datos quedan hasta que tú los borres.

         El permiso se da casi seguro si guardaste la app en la pantalla
         de inicio — otra razón para hacerlo antes de viajar. */
      hacerPermanente: function () {
        if (!navigator.storage || !navigator.storage.persist) {
          return Promise.resolve(null);   // navegador viejo: no se puede pedir
        }
        return navigator.storage.persisted()
          .then(function (yaEsta) {
            return yaEsta ? true : navigator.storage.persist();
          })
          .catch(function () { return null; });
      }
    };
  })();

  /* ─── Utilidades ─────────────────────────────────────────────── */

  /* Escapa texto que viene del JSON antes de meterlo en el HTML,
     para que un & o un < en los datos no rompa la página. */
  function esc(texto) {
    if (texto === null || texto === undefined) return '';
    return String(texto)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  /* Construye el link de Google Maps a partir del texto de búsqueda.
     Los espacios van como "+", que es lo que espera la API de Maps. */
  function urlMaps(consulta) {
    return 'https://www.google.com/maps/search/?api=1&query=' +
      encodeURIComponent(consulta).replace(/%20/g, '+');
  }

  /* ¿El campo tiene contenido de verdad? "—" cuenta como vacío. */
  function tiene(valor) {
    if (!valor) return false;
    var v = String(valor).trim();
    return v !== '' && v !== '—' && v !== '-';
  }

  /* En los bloques de comida, el lugar suele ser un marcador de posición
     tipo "(ver restaurantes)": eso no se pinta, se pinta el botón. */
  function esMarcadorRestaurantes(valor) {
    return /^\(?\s*ver\s+restaurantes\s*\)?$/i.test(String(valor || '').trim());
  }

  /* "premium_accesible" -> "Premium accesible", para usar las claves del
     JSON como títulos sin tener que escribirlos aparte. */
  function titulizar(clave) {
    var t = String(clave).replace(/_/g, ' ').trim();
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  /* Formatea un número como precio en dólares: 49.9 -> "$49.90" */
  function precioTexto(valor) {
    var n = Number(valor);
    if (!isFinite(n) || valor === '' || valor === null) return '';
    return '$' + n.toFixed(2);
  }

  /* Suma los precios de una lista de apuntes (ignora los que no tienen) */
  function sumarPrecios(lista) {
    return lista.reduce(function (total, item) {
      var n = Number(item.precio);
      return total + (isFinite(n) ? n : 0);
    }, 0);
  }

  /* Achica la foto antes de guardarla. Una foto de celular pesa 3-5 MB;
     así queda en ~150 KB, que es de sobra para acordarse de una prenda
     y evita llenar el almacenamiento del navegador. */
  function comprimirFoto(archivo, ladoMax, calidad) {
    ladoMax = ladoMax || 1200;
    calidad = calidad || 0.75;

    /* createImageBitmap respeta la orientación EXIF: sin esto, las fotos
       verticales del celular salen acostadas. */
    var carga = (window.createImageBitmap)
      ? createImageBitmap(archivo, { imageOrientation: 'from-image' })
      : new Promise(function (ok, falla) {
          var img = new Image();
          img.onload = function () { ok(img); };
          img.onerror = falla;
          img.src = URL.createObjectURL(archivo);
        });

    return carga.then(function (img) {
      var ancho = img.width, alto = img.height;
      var escala = Math.min(1, ladoMax / Math.max(ancho, alto));

      var lienzo = document.createElement('canvas');
      lienzo.width = Math.round(ancho * escala);
      lienzo.height = Math.round(alto * escala);
      lienzo.getContext('2d').drawImage(img, 0, 0, lienzo.width, lienzo.height);
      if (img.close) img.close();

      return new Promise(function (ok) {
        lienzo.toBlob(function (blob) { ok(blob || archivo); }, 'image/jpeg', calidad);
      });
    });
  }

  /* ─── Marcar bloques como hechos ─────────────────────────────── */

  /* Identifica un bloque de forma estable. Se usa el contenido y no la
     posición: así, si mueves un bloque de sitio en el JSON, la marca lo
     sigue. Si le cambias el texto o la hora, la marca se reinicia — que
     es lo prudente, porque ya no es la misma actividad. */
  function claveBloque(dia, bloque) {
    return 'd' + dia.n + '::' + bloque.hora + '::' + bloque.actividad;
  }

  function marcaDe(dia, bloque) {
    return MARCAS[claveBloque(dia, bloque)] || '';
  }

  /* Cuenta cuántos bloques del día se marcaron como hechos */
  function progresoDia(dia) {
    var hechos = 0, total = 0;
    (dia.bloques || []).forEach(function (bl) {
      total++;
      if (marcaDe(dia, bl) === 'hecho') hechos++;
    });
    return { hechos: hechos, total: total };
  }

  /* El ciclo al tocar: pendiente -> hecho -> no se hizo -> pendiente */
  function siguienteMarca(actual) {
    if (actual === 'hecho') return 'saltado';
    if (actual === 'saltado') return '';
    return 'hecho';
  }

  /* Fecha de hoy como "AAAA-MM-DD", en hora local (no UTC), para
     poder compararla con el campo fecha_iso del JSON. */
  function hoyISO() {
    var d = new Date();
    var mes = String(d.getMonth() + 1).padStart(2, '0');
    var dia = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + mes + '-' + dia;
  }

  /* Días enteros entre dos fechas "AAAA-MM-DD" (b - a). */
  function diasEntre(a, b) {
    var pa = a.split('-'), pb = b.split('-');
    var fa = Date.UTC(+pa[0], pa[1] - 1, +pa[2]);
    var fb = Date.UTC(+pb[0], pb[1] - 1, +pb[2]);
    return Math.round((fb - fa) / 86400000);
  }

  /* Agrupa una lista por el valor de una propiedad, conservando el
     orden en que aparecen los grupos en el JSON. */
  function agruparPor(lista, propiedad) {
    var orden = [];
    var grupos = {};
    lista.forEach(function (item) {
      var clave = item[propiedad] || 'Otros';
      if (!grupos[clave]) { grupos[clave] = []; orden.push(clave); }
      grupos[clave].push(item);
    });
    return orden.map(function (clave) {
      return { titulo: clave, items: grupos[clave] };
    });
  }

  /* ─── Piezas de HTML reutilizables ───────────────────────────── */

  /* Chip de color (etiqueta pequeña redondeada) */
  function chip(texto, color) {
    return '<span class="chip" style="--tinte:' + color + '">' + esc(texto) + '</span>';
  }

  /* Botón "Ir" que abre Google Maps en una pestaña nueva */
  function botonIr(consulta) {
    return '<a class="btn btn-primario" target="_blank" rel="noopener" href="' +
      esc(urlMaps(consulta)) + '">' + iconoPin() + 'Ir</a>';
  }

  /* Palomita de la casilla. El círculo y el estado los pinta el CSS
     según la clase marca-hecho / marca-saltado del bloque. */
  function iconoCheck() {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" ' +
      'aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  }

  /* Barra + texto de avance del día ("4 de 8 hechos") */
  function barraAvance(p) {
    var pct = p.total ? Math.round((p.hechos / p.total) * 100) : 0;
    return '<div class="avance-barra"><span style="width:' + pct + '%"></span></div>' +
           '<span class="avance-texto">' +
           (p.hechos === p.total && p.total
             ? '¡Día completo! ' + p.total + ' de ' + p.total
             : p.hechos + ' de ' + p.total + ' hechos') +
           '</span>';
  }

  function iconoPin() {
    return '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/></svg>';
  }

  /* ─── Vista: Itinerario (lista de los 12 días) ───────────────── */

  function vistaItinerario() {
    var v = DATOS.viaje || {};
    var html = '';

    /* Tarjeta gris con los datos generales del viaje. Se recorren las
       claves de "viaje" tal como vienen: si agregas una al JSON, aparece
       sola aquí, sin tocar el código. */
    var filas = Object.keys(v)
      .filter(function (k) { return VIAJE_OCULTO.indexOf(k) === -1 && tiene(v[k]); })
      .map(function (k) { return [titulizar(k), v[k]]; });

    if (filas.length) {
      html += '<section class="resumen"><dl>';
      filas.forEach(function (f) {
        html += '<dt>' + esc(f[0]) + '</dt><dd>' + esc(f[1]) + '</dd>';
      });
      html += '</dl></section>';
    }

    html += '<h2 class="seccion-titulo">Los ' + DATOS.dias.length + ' días</h2>';
    html += '<div class="dias-grid">';

    DATOS.dias.forEach(function (dia, i) {
      var color = COLOR_DIA[dia.tipo] || 'var(--c-libre)';
      var esHoy = (i === indiceHoy);

      html += '<button class="dia-card' + (esHoy ? ' es-hoy' : '') +
              '" style="--tinte:' + color + '" data-dia="' + i + '">';
      html +=   '<span class="dia-num">' + esc(dia.n) + '</span>';
      html +=   '<span class="dia-info">';
      html +=     '<span class="dia-fila">';
      html +=       '<span class="dia-fecha">' + esc(dia.fecha) + '</span>';
      html +=       chip(NOMBRE_DIA[dia.tipo] || dia.tipo, color);
      if (esHoy) html += '<span class="chip chip-hoy">Hoy</span>';
      html +=     '</span>';
      html +=     '<span class="dia-foco">' + esc(dia.foco) + '</span>';

      /* Debajo del foco: zona y, si ya marcaste algo, el avance del día */
      var p = progresoDia(dia);
      var pie = tiene(dia.zona) ? esc(dia.zona) : '';
      if (p.hechos) {
        pie += (pie ? ' · ' : '') + '<b class="dia-avance">' +
               (p.hechos === p.total ? 'completo' : p.hechos + '/' + p.total) + '</b>';
      }
      if (pie) html += '<span class="dia-zona">' + pie + '</span>';
      html +=   '</span>';
      html +=   '<span class="chevron" aria-hidden="true">&rsaquo;</span>';
      html += '</button>';
    });

    html += '</div>';
    return html;
  }

  /* ─── Vista: detalle de un día (timeline de bloques) ─────────── */

  function vistaDia(indice) {
    var dia = DATOS.dias[indice];
    var colorDia = COLOR_DIA[dia.tipo] || 'var(--c-libre)';
    var html = '';

    html += '<h2 class="pantalla-titulo">Día ' + esc(dia.n) + '</h2>';
    html += '<p class="pantalla-sub">' + esc(dia.fecha) + ' · ' + esc(dia.foco) + '</p>';

    html += '<div class="pantalla-chips">';
    html += chip(NOMBRE_DIA[dia.tipo] || dia.tipo, colorDia);
    if (tiene(dia.zona)) html += chip(dia.zona, 'var(--texto-2)');
    if (indice === indiceHoy) html += '<span class="chip chip-hoy">Hoy</span>';
    html += '</div>';

    /* Barra de avance del día: se actualiza al marcar */
    if (ALMACEN_OK) {
      var p = progresoDia(dia);
      html += '<div class="avance" id="avance-dia" data-dia-indice="' + indice + '">' +
              barraAvance(p) + '</div>';
    }

    html += '<div class="timeline">';

    (dia.bloques || []).forEach(function (bloque) {
      var tipo = bloque.tipo || 'libre';
      var color = COLOR_TIPO[tipo] || 'var(--c-libre)';
      var marca = marcaDe(dia, bloque);

      html += '<article class="bloque tipo-' + esc(tipo) +
              (ALMACEN_OK ? ' con-check' : '') +
              (marca ? ' marca-' + marca : '') +
              '" style="--tinte:' + color + '"' +
              ' data-clave="' + esc(claveBloque(dia, bloque)) + '">';
      html +=   '<div class="bloque-card">';

      html +=     '<div class="bloque-top">';
      html +=       '<span class="bloque-hora">' + esc(bloque.hora) + '</span>';
      html +=       chip(NOMBRE_TIPO[tipo] || tipo, color);
      html +=     '</div>';

      /* Casilla para marcar: pendiente / hecho / no se hizo */
      html +=     '<div class="bloque-linea">';
      if (ALMACEN_OK) {
        html +=     '<button class="check" data-marcar="1" ' +
                    'aria-label="Marcar como hecho">' + iconoCheck() + '</button>';
      }
      html +=       '<h3 class="bloque-actividad">' + esc(bloque.actividad) + '</h3>';
      html +=     '</div>';

      /* En los bloques de comida no se incrusta el restaurante: si el
         lugar es el marcador "(ver restaurantes)" se omite y se deja el
         botón. Si escribiste un sitio concreto (ej. Portillo's), sí se ve. */
      if (tiene(bloque.lugar) && !esMarcadorRestaurantes(bloque.lugar)) {
        html += '<p class="bloque-lugar">' + esc(bloque.lugar) + '</p>';
      }

      if (tiene(bloque.nota)) {
        html += '<p class="bloque-nota">' + esc(bloque.nota) + '</p>';
      }

      /* Botones: Ir a Maps / Ver recorrido / Ver restaurantes */
      var acciones = '';
      if (tiene(bloque.maps)) acciones += botonIr(bloque.maps);

      if (tipo === 'comida') {
        acciones += '<button class="btn btn-tinte" data-ir-restaurantes="1">' +
                    'Ver restaurantes</button>';
      }

      if (bloque.recorrido && DATOS.recorridos && DATOS.recorridos[bloque.recorrido]) {
        acciones += '<button class="btn btn-tinte" data-recorrido="' +
                    esc(bloque.recorrido) + '">Ver recorrido</button>';
      }

      if (acciones) html += '<div class="acciones">' + acciones + '</div>';

      html +=   '</div>';
      html += '</article>';
    });

    html += '</div>';
    return html;
  }

  /* Cambia el estado de un bloque y lo refleja al toque.

     Se toca solo el elemento afectado (y el contador del día) en vez de
     redibujar la pantalla entera: así no se pierde el scroll, que es lo
     que más molesta cuando vas marcando cosas a mitad del día. */
  function marcarBloque(articulo) {
    if (!articulo || !ALMACEN_OK) return;

    var clave = articulo.dataset.clave;
    var nueva = siguienteMarca(MARCAS[clave] || '');

    if (nueva) MARCAS[clave] = nueva;
    else delete MARCAS[clave];

    articulo.classList.remove('marca-hecho', 'marca-saltado');
    if (nueva) articulo.classList.add('marca-' + nueva);

    /* Contador de arriba */
    var caja = document.getElementById('avance-dia');
    if (caja) {
      var dia = DATOS.dias[+caja.dataset.diaIndice];
      caja.innerHTML = barraAvance(progresoDia(dia));
    }

    Almacen.guardarMarcas(MARCAS).catch(function () {
      /* Si no se pudo guardar, al menos que la pantalla no mienta */
      articulo.classList.remove('marca-hecho', 'marca-saltado');
      if (nueva) delete MARCAS[clave];
      alert('No se pudo guardar la marca.');
    });
  }

  /* ─── Vista: recorrido interno de un outlet ──────────────────── */

  function vistaRecorrido(clave) {
    var recorrido = DATOS.recorridos[clave];
    var html = '';

    html += '<h2 class="pantalla-titulo">' + esc(clave) + '</h2>';
    html += '<p class="pantalla-sub">Recorrido sugerido dentro del mall</p>';
    html += '<div class="pantalla-chips"></div>';

    if (tiene(recorrido.descripcion)) {
      html += '<p class="recorrido-desc">' + esc(recorrido.descripcion) + '</p>';
    }

    html += '<ol class="ruta">';

    /* Se ordenan por el campo "orden" por si el JSON viene desordenado */
    var paradas = (recorrido.paradas || []).slice().sort(function (a, b) {
      return (a.orden || 0) - (b.orden || 0);
    });

    paradas.forEach(function (parada, i) {
      html += '<li class="parada">';
      html +=   '<span class="parada-num">' + esc(parada.orden || (i + 1)) + '</span>';
      html +=   '<div class="parada-card">';
      html +=     '<h3 class="parada-zona">' + esc(parada.zona) + '</h3>';

      if (tiene(parada.tiendas)) {
        html += '<p class="parada-campo parada-tiendas">' +
                '<span class="parada-etiqueta">Tiendas clave</span>' +
                esc(parada.tiendas) + '</p>';
      }
      if (tiene(parada.cazar)) {
        html += '<p class="parada-campo parada-cazar">' +
                '<span class="parada-etiqueta">Qué cazar</span>' +
                esc(parada.cazar) + '</p>';
      }

      html +=   '</div>';
      html += '</li>';
    });

    html += '</ol>';
    return html;
  }

  /* ─── Vista: Restaurantes (agrupados por zona) ───────────────── */

  function vistaRestaurantes() {
    var html = '';
    html += '<h2 class="pantalla-titulo" style="margin-bottom:4px">Restaurantes</h2>';
    html += '<p class="pantalla-sub" style="margin-bottom:8px">' +
            'Cadenas y sitios que no hay en Perú. Elige según dónde estés.</p>';

    agruparPor(DATOS.restaurantes || [], 'zona').forEach(function (grupo) {
      html += '<h3 class="seccion-titulo">' + esc(grupo.titulo) + '</h3>';
      grupo.items.forEach(function (r) {
        html += '<article class="rest-card">';
        html +=   '<div class="rest-info">';
        html +=     '<h4 class="rest-nombre">' + esc(r.nombre) + '</h4>';
        if (tiene(r.que_es)) html += '<p class="rest-que">' + esc(r.que_es) + '</p>';
        if (tiene(r.ideal))  html += '<span class="rest-ideal">' + esc(r.ideal) + '</span>';
        html +=   '</div>';
        if (tiene(r.maps)) html += botonIr(r.maps);
        html += '</article>';
      });
    });

    return html;
  }

  /* ─── Vista: Apuntes de compras ──────────────────────────────── */

  /* Estados posibles de un apunte, con su color y etiqueta */
  var ESTADOS = [
    { id: 'apuntado',  nombre: 'Apuntado',  color: 'var(--c-comida)'  },
    { id: 'comprado',  nombre: 'Comprado',  color: 'var(--c-turismo)' },
    { id: 'descartado', nombre: 'Descartado', color: 'var(--c-libre)' }
  ];

  function estadoDe(id) {
    for (var i = 0; i < ESTADOS.length; i++) if (ESTADOS[i].id === id) return ESTADOS[i];
    return ESTADOS[0];
  }

  function vistaApuntes() {
    var html = '';
    html += '<h2 class="pantalla-titulo" style="margin-bottom:4px">Apuntes</h2>';
    html += '<p class="pantalla-sub" style="margin-bottom:18px">' +
            'Lo que viste y te gustó: foto, precio y si lo compraste.</p>';

    if (!ALMACEN_OK) {
      html += '<p class="estado">Este navegador no deja guardar apuntes.<br>' +
              'Prueba con Safari o Chrome, sin modo incógnito.</p>';
      return html;
    }

    /* Totales: lo gastado de verdad y lo que está solo apuntado */
    var comprados = APUNTES.filter(function (a) { return a.estado === 'comprado'; });
    var apuntados = APUNTES.filter(function (a) { return a.estado === 'apuntado'; });

    html += '<div class="totales">';
    html +=   '<div class="total-caja" style="--tinte:var(--c-turismo)">';
    html +=     '<span class="total-monto">' + esc(precioTexto(sumarPrecios(comprados)) || '$0.00') + '</span>';
    html +=     '<span class="total-etiqueta">Comprado · ' + comprados.length + '</span>';
    html +=   '</div>';
    html +=   '<div class="total-caja" style="--tinte:var(--c-comida)">';
    html +=     '<span class="total-monto">' + esc(precioTexto(sumarPrecios(apuntados)) || '$0.00') + '</span>';
    html +=     '<span class="total-etiqueta">Apuntado · ' + apuntados.length + '</span>';
    html +=   '</div>';
    html += '</div>';

    /* Filtro tipo segmented control de iOS */
    var filtros = [{ id: 'todos', nombre: 'Todos' }].concat(
      ESTADOS.map(function (e) { return { id: e.id, nombre: e.nombre + 's' }; })
    );
    html += '<div class="segmentado">';
    filtros.forEach(function (f) {
      html += '<button class="segmento' + (f.id === filtroApuntes ? ' activo' : '') +
              '" data-filtro="' + f.id + '">' + esc(f.nombre) + '</button>';
    });
    html += '</div>';

    /* Lista */
    var lista = (filtroApuntes === 'todos')
      ? APUNTES
      : APUNTES.filter(function (a) { return a.estado === filtroApuntes; });

    if (!lista.length) {
      html += '<p class="estado">' + (APUNTES.length
        ? 'Nada en esta categoría.'
        : 'Todavía no apuntaste nada.<br>Toca el botón + para tu primera prenda.') + '</p>';
    } else {
      html += '<div class="apuntes">';
      lista.forEach(function (a) {
        var est = estadoDe(a.estado);
        html += '<button class="apunte" data-apunte="' + esc(a.id) + '">';
        /* La miniatura se rellena después: la foto es un Blob y hay que
           crearle una URL temporal (ver pintarFotos). */
        html +=   '<span class="apunte-foto" data-foto="' + esc(a.id) + '">' +
                  (a.foto ? '' : iconoCamara()) + '</span>';
        html +=   '<span class="apunte-info">';
        html +=     '<span class="apunte-titulo">' + esc(a.titulo || 'Sin nombre') + '</span>';
        if (tiene(a.tienda)) html += '<span class="apunte-tienda">' + esc(a.tienda) + '</span>';
        html +=     '<span class="apunte-fila">';
        html +=       '<span class="chip" style="--tinte:' + est.color + '">' + esc(est.nombre) + '</span>';
        if (tiene(a.talla)) html += '<span class="apunte-talla">Talla ' + esc(a.talla) + '</span>';
        html +=     '</span>';
        html +=   '</span>';
        html +=   '<span class="apunte-precio">' + esc(precioTexto(a.precio)) + '</span>';
        html += '</button>';
      });
      html += '</div>';
    }

    /* Copia de seguridad */
    html += '<div class="acciones" style="margin-top:22px">';
    html +=   '<button class="btn btn-suave" data-accion="exportar">Exportar copia</button>';
    html +=   '<button class="btn btn-suave" data-accion="importar">Importar copia</button>';
    html += '</div>';
    html += '<p class="aviso-guardado">Los apuntes se guardan solo en este celular. ' +
            'Exporta de vez en cuando para no perderlos.</p>';

    /* Ojo: el botón "+" NO se arma aquí. Va en #flotante (ver irAPestana),
       porque dentro del contenedor animado quedaba mal posicionado. */
    return html;
  }

  function iconoCamara() {
    return '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3 8.5A1.5 1.5 0 0 1 4.5 7h2.2l1.2-2h8.2l1.2 2h2.2A1.5 1.5 0 0 1 21 8.5v9A1.5 1.5 0 0 1 19.5 19h-15A1.5 1.5 0 0 1 3 17.5z"/>' +
      '<circle cx="12" cy="13" r="3.4"/></svg>';
  }

  /* Las fotos son Blobs: hay que crear una URL temporal para cada una.
     Se hace después de pintar el HTML y se recuerdan para liberarlas. */
  var urlsFoto = [];

  function limpiarFotos() {
    urlsFoto.forEach(function (u) { URL.revokeObjectURL(u); });
    urlsFoto = [];
  }

  function pintarFotos(raiz) {
    (raiz || document).querySelectorAll('[data-foto]').forEach(function (hueco) {
      var id = hueco.dataset.foto;
      var apunte = APUNTES.filter(function (a) { return a.id === id; })[0];
      if (!apunte || !apunte.foto) return;
      var url = URL.createObjectURL(apunte.foto);
      urlsFoto.push(url);
      hueco.style.backgroundImage = 'url("' + url + '")';
      hueco.classList.add('con-foto');
    });
  }

  /* ─── Pantalla: crear o editar un apunte ─────────────────────── */

  /* Apunte que se está editando (o creando) en la pantalla del formulario */
  var borrador = null;

  function pantallaApunte(apunte) {
    /* Si viene vacío, es uno nuevo */
    borrador = apunte || {
      id: 'a' + Date.now(),
      titulo: '', precio: '', tienda: '', talla: '',
      estado: 'apuntado', nota: '', foto: null, creado: Date.now()
    };
    var esNuevo = !apunte;

    var html = '';
    html += '<h2 class="pantalla-titulo" style="margin-bottom:18px">' +
            (esNuevo ? 'Nuevo apunte' : 'Editar apunte') + '</h2>';

    /* Foto */
    html += '<button class="foto-grande' + (borrador.foto ? ' con-foto' : '') +
            '" data-accion="tomar-foto" id="foto-grande">';
    html +=   '<span class="foto-vacia">' + iconoCamara() +
              '<span>Tomar o elegir foto</span></span>';
    html += '</button>';

    /* Campos */
    html += '<div class="campos">';
    html += campo('titulo', 'Qué es', 'text', borrador.titulo, 'Polo Ralph Lauren azul');
    html += campo('precio', 'Precio (US$)', 'number', borrador.precio, '49.99');
    html += campo('tienda', 'Dónde', 'text', borrador.tienda, 'Sawgrass — The Oasis');
    html += campo('talla', 'Talla', 'text', borrador.talla, 'M / 32 / 9.5');

    /* Estado */
    html += '<div class="campo"><label class="campo-etiqueta">Estado</label>';
    html += '<div class="segmentado">';
    ESTADOS.forEach(function (e) {
      html += '<button class="segmento' + (e.id === borrador.estado ? ' activo' : '') +
              '" data-estado="' + e.id + '">' + esc(e.nombre) + '</button>';
    });
    html += '</div></div>';

    html += '<div class="campo"><label class="campo-etiqueta" for="c-nota">Nota</label>' +
            '<textarea class="campo-input" id="c-nota" rows="3" ' +
            'placeholder="Estaba en el fondo, quedaban 2">' + esc(borrador.nota) + '</textarea></div>';
    html += '</div>';

    /* Botones */
    html += '<div class="acciones" style="margin-top:24px">';
    html +=   '<button class="btn btn-primario btn-ancho" data-accion="guardar-apunte">Guardar</button>';
    html += '</div>';
    if (!esNuevo) {
      html += '<div class="acciones" style="margin-top:10px">';
      html +=   '<button class="btn btn-peligro btn-ancho" data-accion="borrar-apunte">Borrar apunte</button>';
      html += '</div>';
    }

    return html;
  }

  /* Pinta la foto del borrador en el recuadro grande del formulario */
  function mostrarFotoBorrador(blob) {
    var caja = document.getElementById('foto-grande');
    if (!caja) return;
    var url = URL.createObjectURL(blob);
    urlsFoto.push(url);
    caja.style.backgroundImage = 'url("' + url + '")';
    caja.classList.add('con-foto');
  }

  /* Un campo de formulario */
  function campo(id, etiqueta, tipo, valor, ejemplo) {
    var extra = (tipo === 'number') ? ' inputmode="decimal" step="0.01" min="0"' : '';
    return '<div class="campo">' +
      '<label class="campo-etiqueta" for="c-' + id + '">' + esc(etiqueta) + '</label>' +
      '<input class="campo-input" id="c-' + id + '" type="' + tipo + '"' + extra +
      ' value="' + esc(valor === null || valor === undefined ? '' : valor) +
      '" placeholder="' + esc(ejemplo) + '">' +
      '</div>';
  }

  /* Lee el formulario y guarda */
  function guardarApunte() {
    var val = function (id) {
      var el = document.getElementById('c-' + id);
      return el ? el.value.trim() : '';
    };

    borrador.titulo = val('titulo');
    borrador.precio = val('precio');
    borrador.tienda = val('tienda');
    borrador.talla = val('talla');
    borrador.nota = val('nota');

    if (!borrador.titulo && !borrador.foto) {
      alert('Ponle al menos un nombre o una foto.');
      return;
    }

    Almacen.guardar(borrador)
      .then(recargarApuntes)
      .then(function () {
        history.back();                 // cierra la pantalla del formulario
        setTimeout(function () { irAPestana('apuntes'); }, 60);
      })
      .catch(function () { alert('No se pudo guardar. ¿Te quedaste sin espacio?'); });
  }

  function borrarApunte() {
    if (!confirm('¿Borrar este apunte?')) return;
    Almacen.borrar(borrador.id)
      .then(recargarApuntes)
      .then(function () {
        history.back();
        setTimeout(function () { irAPestana('apuntes'); }, 60);
      });
  }

  /* Recarga la lista desde la base de datos a la variable en memoria */
  function recargarApuntes() {
    return Almacen.todos().then(function (lista) { APUNTES = lista; });
  }

  /* ─── Copia de seguridad de los apuntes ──────────────────────── */

  /* Exporta todo a un archivo .json (las fotos van como texto base64) */
  function exportarApuntes() {
    if (!APUNTES.length) { alert('No hay nada que exportar todavía.'); return; }

    var pendientes = APUNTES.map(function (a) {
      var copia = {
        id: a.id, titulo: a.titulo, precio: a.precio, tienda: a.tienda,
        talla: a.talla, estado: a.estado, nota: a.nota, creado: a.creado, foto: null
      };
      if (!a.foto) return Promise.resolve(copia);
      return new Promise(function (ok) {
        var lector = new FileReader();
        lector.onload = function () { copia.foto = lector.result; ok(copia); };
        lector.onerror = function () { ok(copia); };
        lector.readAsDataURL(a.foto);
      });
    });

    Promise.all(pendientes).then(function (lista) {
      var blob = new Blob([JSON.stringify({ apuntes: lista }, null, 2)],
                          { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = 'apuntes-miami-' + hoyISO() + '.json';
      document.body.appendChild(enlace);
      enlace.click();
      document.body.removeChild(enlace);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    });
  }

  /* Lee un .json exportado antes y lo vuelve a meter en la base */
  function importarApuntes(archivo) {
    var lector = new FileReader();
    lector.onload = function () {
      var datos;
      try { datos = JSON.parse(lector.result); }
      catch (e) { alert('Ese archivo no se puede leer.'); return; }

      var lista = (datos && datos.apuntes) || [];
      if (!lista.length) { alert('El archivo no tiene apuntes.'); return; }

      /* Las fotos vienen como texto base64: hay que volverlas a Blob */
      var guardados = lista.map(function (a) {
        var item = {
          id: a.id || ('a' + Date.now() + Math.random().toString(36).slice(2, 6)),
          titulo: a.titulo || '', precio: a.precio || '', tienda: a.tienda || '',
          talla: a.talla || '', estado: a.estado || 'apuntado', nota: a.nota || '',
          creado: a.creado || Date.now(), foto: null
        };
        if (typeof a.foto === 'string' && a.foto.indexOf('data:') === 0) {
          return fetch(a.foto).then(function (r) { return r.blob(); })
            .then(function (blob) { item.foto = blob; return Almacen.guardar(item); })
            .catch(function () { return Almacen.guardar(item); });
        }
        return Almacen.guardar(item);
      });

      Promise.all(guardados)
        .then(recargarApuntes)
        .then(function () {
          irAPestana('apuntes');
          alert('Se importaron ' + lista.length + ' apuntes.');
        });
    };
    lector.readAsText(archivo);
  }

  /* ─── Vista: Tips ────────────────────────────────────────────── */

  function vistaTips() {
    var html = '';
    html += '<h2 class="pantalla-titulo" style="margin-bottom:4px">Tips</h2>';
    html += '<p class="pantalla-sub" style="margin-bottom:20px">' +
            'Lo que conviene tener en la cabeza durante el viaje.</p>';

    (DATOS.tips || []).forEach(function (tip, i) {
      html += '<div class="tip"><span class="tip-num">' + (i + 1) + '</span>' +
              '<span>' + esc(tip) + '</span></div>';
    });

    return html;
  }

  /* ─── Pestañas ───────────────────────────────────────────────── */

  function dibujarTabbar() {
    var nav = document.getElementById('tabbar');
    nav.innerHTML = PESTANAS.map(function (p) {
      return '<button class="tab' + (p.id === pestanaActiva ? ' activa' : '') +
        '" data-pestana="' + p.id + '" aria-label="' + esc(p.nombre) + '">' +
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
        'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' +
        p.icono + '"/></svg>' +
        '<span class="tab-nombre">' + esc(p.nombre) + '</span></button>';
    }).join('');
  }

  /* conservarPila: redibuja la pestaña SIN cerrar lo que esté abierto
     encima. Se usa al terminar de cargar las marcas: si el usuario ya
     entró a un día, sería feo cerrárselo en la cara. */
  function irAPestana(id, conservarPila) {
    pestanaActiva = id;
    if (!conservarPila) cerrarTodo();
    dibujarTabbar();

    var vistas = {
      itinerario:   vistaItinerario,
      restaurantes: vistaRestaurantes,
      apuntes:      vistaApuntes,
      tips:         vistaTips
    };

    var contenido = document.getElementById('contenido');
    limpiarFotos();
    contenido.innerHTML = '<div class="aparece">' + vistas[id]() + '</div>';
    if (id === 'apuntes') pintarFotos(contenido);

    /* El botón "+" solo existe en la pestaña de apuntes */
    document.getElementById('flotante').innerHTML =
      (id === 'apuntes' && ALMACEN_OK)
        ? '<button class="fab" data-accion="nuevo-apunte" aria-label="Agregar apunte">+</button>'
        : '';

    window.scrollTo(0, 0);

    /* Si hoy cae dentro del viaje, deja el día de hoy a la vista */
    if (id === 'itinerario' && indiceHoy >= 0) {
      var tarjeta = contenido.querySelector('.dia-card.es-hoy');
      if (tarjeta) tarjeta.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
  }

  /* ─── Pantallas apiladas (día → recorrido) ───────────────────── */

  /* Abre una pantalla encima de la actual, deslizándola desde la derecha */
  function abrir(titulo, htmlCuerpo) {
    var contenedor = document.getElementById('pila');

    var pantalla = document.createElement('section');
    pantalla.className = 'pantalla entrando';
    pantalla.innerHTML =
      '<div class="nav"><div class="nav-inner">' +
        '<button class="btn-atras" data-atras="1">' +
          '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
          'stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
          '<path d="M15 5l-7 7 7 7"/></svg>Atrás' +
        '</button>' +
        '<span class="nav-titulo">' + esc(titulo) + '</span>' +
      '</div></div>' +
      '<div class="pantalla-cuerpo">' + htmlCuerpo + '</div>';

    contenedor.appendChild(pantalla);
    pila.push(pantalla);

    /* Deja que el botón "atrás" del celular cierre la pantalla */
    history.pushState({ pila: pila.length }, '');
  }

  /* Cierra la pantalla de arriba con la animación de salida */
  function cerrar() {
    var pantalla = pila.pop();
    if (!pantalla) return;
    pantalla.classList.remove('entrando');
    pantalla.classList.add('saliendo');
    pantalla.addEventListener('animationend', function () {
      if (pantalla.parentNode) pantalla.parentNode.removeChild(pantalla);
    });
  }

  /* Cierra todas de golpe (al cambiar de pestaña) */
  function cerrarTodo() {
    while (pila.length) {
      var pantalla = pila.pop();
      if (pantalla.parentNode) pantalla.parentNode.removeChild(pantalla);
    }
  }

  /* ─── Encabezado: título, fechas y contador ──────────────────── */

  function dibujarCabecera() {
    var v = DATOS.viaje || {};
    document.getElementById('titulo-viaje').textContent = v.titulo || 'Itinerario';
    document.getElementById('subtitulo-viaje').textContent = v.fechas || '';
    document.title = v.titulo || 'Itinerario';

    var contador = document.getElementById('contador-dias');
    var total = DATOS.dias.length;
    var hoy = hoyISO();
    var texto = total + ' días';

    if (v.fecha_inicio && v.fecha_fin) {
      var faltan = diasEntre(hoy, v.fecha_inicio);
      var pasaron = diasEntre(v.fecha_fin, hoy);

      if (faltan > 0) {
        texto = faltan === 1 ? 'Mañana' : 'Faltan ' + faltan + ' días';
      } else if (pasaron > 0) {
        texto = 'Viaje terminado';
      } else if (indiceHoy >= 0) {
        texto = 'Día ' + DATOS.dias[indiceHoy].n + ' de ' + total;
      }
    }

    contador.textContent = texto;
  }

  /* ─── Clicks (un solo listener para toda la app) ─────────────── */

  function conectarEventos() {
    document.addEventListener('click', function (e) {
      /* Pestaña de la barra inferior */
      var tab = e.target.closest('[data-pestana]');
      if (tab) { irAPestana(tab.dataset.pestana); return; }

      /* Botón atrás de una pantalla apilada */
      if (e.target.closest('[data-atras]')) { history.back(); return; }

      /* Tarjeta de día → abre el detalle */
      var tarjeta = e.target.closest('[data-dia]');
      if (tarjeta) {
        var i = +tarjeta.dataset.dia;
        abrir('Día ' + DATOS.dias[i].n, vistaDia(i));
        return;
      }

      /* "Ver recorrido" → abre el recorrido interno del outlet */
      var btnRec = e.target.closest('[data-recorrido]');
      if (btnRec) {
        var clave = btnRec.dataset.recorrido;
        abrir(clave, vistaRecorrido(clave));
        return;
      }

      /* Marcar un bloque como hecho / no se hizo */
      var btnMarcar = e.target.closest('[data-marcar]');
      if (btnMarcar) {
        marcarBloque(btnMarcar.closest('[data-clave]'));
        return;
      }

      /* "Ver restaurantes" desde un bloque de comida */
      if (e.target.closest('[data-ir-restaurantes]')) {
        irAPestana('restaurantes');
        return;
      }

      /* ── Apuntes de compras ── */

      /* Filtro Todos / Apuntados / Comprados / Descartados */
      var btnFiltro = e.target.closest('[data-filtro]');
      if (btnFiltro) { filtroApuntes = btnFiltro.dataset.filtro; irAPestana('apuntes'); return; }

      /* Botón + : formulario en blanco */
      if (e.target.closest('[data-accion="nuevo-apunte"]')) {
        abrir('Nuevo apunte', pantallaApunte(null));
        return;
      }

      /* Tocar un apunte: abre el formulario con sus datos */
      var tarjetaApunte = e.target.closest('[data-apunte]');
      if (tarjetaApunte) {
        var id = tarjetaApunte.dataset.apunte;
        var item = APUNTES.filter(function (a) { return a.id === id; })[0];
        if (item) {
          abrir(item.titulo || 'Apunte', pantallaApunte(item));
          /* Muestra la foto que ya tenía */
          if (item.foto) mostrarFotoBorrador(item.foto);
        }
        return;
      }

      /* Cambiar el estado dentro del formulario */
      var btnEstado = e.target.closest('[data-estado]');
      if (btnEstado) {
        borrador.estado = btnEstado.dataset.estado;
        var grupo = btnEstado.parentNode;
        grupo.querySelectorAll('.segmento').forEach(function (b) {
          b.classList.toggle('activo', b === btnEstado);
        });
        return;
      }

      /* Abrir la cámara / galería */
      if (e.target.closest('[data-accion="tomar-foto"]')) {
        document.getElementById('entrada-foto').click();
        return;
      }

      if (e.target.closest('[data-accion="guardar-apunte"]')) { guardarApunte(); return; }
      if (e.target.closest('[data-accion="borrar-apunte"]'))  { borrarApunte();  return; }
      if (e.target.closest('[data-accion="exportar"]'))       { exportarApuntes(); return; }

      if (e.target.closest('[data-accion="importar"]')) {
        var entrada = document.createElement('input');
        entrada.type = 'file';
        entrada.accept = 'application/json,.json';
        entrada.onchange = function () {
          if (entrada.files && entrada.files[0]) importarApuntes(entrada.files[0]);
        };
        entrada.click();
        return;
      }
    });

    /* Cuando eligen una foto: comprimirla y mostrarla en el formulario */
    document.getElementById('entrada-foto').addEventListener('change', function (e) {
      var archivo = e.target.files && e.target.files[0];
      e.target.value = '';                  // permite volver a elegir la misma
      if (!archivo || !borrador) return;

      comprimirFoto(archivo)
        .then(function (blob) {
          borrador.foto = blob;
          mostrarFotoBorrador(blob);
        })
        .catch(function () { alert('No se pudo procesar esa foto.'); });
    });

    /* Botón atrás del navegador / del celular */
    window.addEventListener('popstate', function () {
      if (pila.length) cerrar();
    });
  }

  /* ─── Carga de datos ─────────────────────────────────────────── */

  /* Intenta leer itinerario_data.json. Si falla (típico al abrir el
     index.html con doble clic, por CORS en file://), usa la copia
     embebida en el <script id="datos-respaldo"> y avisa en pantalla. */
  function cargarDatos() {
    return fetch('./itinerario_data.json', { cache: 'no-store' })
      .then(function (resp) {
        if (!resp.ok) throw new Error('HTTP ' + resp.status);
        return resp.json();
      })
      .catch(function () {
        var etiqueta = document.getElementById('datos-respaldo');
        var respaldo = etiqueta ? JSON.parse(etiqueta.textContent) : null;

        /* Si el respaldo sigue siendo el marcador de posición, no sirve */
        if (!respaldo || respaldo.__respaldo__ === true || !respaldo.dias) {
          throw new Error('sin-datos');
        }

        document.getElementById('aviso-respaldo').hidden = false;
        return respaldo;
      });
  }

  /* ─── Arranque ───────────────────────────────────────────────── */

  /* Registra el service worker: es lo que hace que la app abra sin
     internet. Solo funciona en https (GitHub Pages) o en localhost;
     con file:// no, y no pasa nada — la app igual funciona. */
  function registrarServiceWorker() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol === 'file:') return;
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () {
        /* Sin service worker la app funciona igual, solo que no offline */
      });
    });
  }

  function iniciar() {
    registrarServiceWorker();

    cargarDatos()
      .then(function (datos) {
        DATOS = datos;

        /* ¿Alguno de los días es hoy? */
        var hoy = hoyISO();
        indiceHoy = DATOS.dias.findIndex(function (d) { return d.fecha_iso === hoy; });

        dibujarCabecera();
        conectarEventos();

        /* El itinerario se pinta YA. Es lo importante y no debe depender
           de nada más. */
        irAPestana('itinerario');

        /* Los apuntes viven en el celular, no en el JSON, así que se
           cargan aparte y en segundo plano. Si el navegador no los deja
           guardar (modo incógnito, por ejemplo), la app sigue funcionando
           igual: solo esa pestaña avisa que no se puede. */
        Almacen.disponible()
          .then(function (ok) {
            ALMACEN_OK = ok;
            /* Pide que los apuntes no se borren solos (ver hacerPermanente) */
            if (ok) Almacen.hacerPermanente();
            if (!ok) return null;
            /* Apuntes y marcas del itinerario, en paralelo */
            return Promise.all([
              recargarApuntes(),
              Almacen.leerMarcas().then(function (m) { MARCAS = m || {}; })
            ]);
          })
          .catch(function () { ALMACEN_OK = false; })
          .then(function () {
            /* Ya con las marcas cargadas, se redibuja lo que esté a la
               vista — sin cerrar la pantalla que el usuario haya abierto
               mientras tanto. */
            irAPestana(pestanaActiva, true);
          });
      })
      .catch(function () {
        document.getElementById('contenido').innerHTML =
          '<p class="estado">No se pudo cargar <b>itinerario_data.json</b>.<br><br>' +
          'Si abriste el archivo con doble clic, el navegador bloquea la lectura ' +
          'por seguridad. Levanta un servidor local:<br><br>' +
          '<code>python -m http.server 8000</code><br><br>' +
          'y entra a <code>http://localhost:8000</code> (ver README).</p>';
      });
  }

  /* Espera a que el DOM esté listo (el script está al final, pero por si acaso) */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }

})();
