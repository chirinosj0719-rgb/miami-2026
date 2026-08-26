# Miami 2026 — Itinerario interactivo

Página web de una sola pantalla con el itinerario del viaje familiar a Miami
(2–13 de septiembre de 2026). Pensada para usarla desde el celular durante el
viaje: cada sitio tiene un botón **Ir** que abre Google Maps con la navegación.

HTML + CSS + JavaScript puro. Sin frameworks, sin dependencias, sin compilar nada.

---

## Archivos

| Archivo                | Qué es                                                        |
| ---------------------- | ------------------------------------------------------------- |
| `index.html`           | Esqueleto de la página. Casi vacío: todo se dibuja desde JS.   |
| `styles.css`           | Estilos (blanco, minimalista, tipo iOS). Colores arriba del todo. |
| `app.js`               | Toda la lógica: carga el JSON y dibuja las vistas.             |
| `itinerario_data.json` | **Los datos del viaje. Es el único archivo que necesitas editar.** |
| `manifest.json`        | Para que se instale en el celular como app.                    |
| `sw.js`                | Hace que funcione sin internet.                                |
| `icon-*.png`, `apple-touch-icon.png` | El ícono de la app.                              |
| `README.md`            | Este archivo.                                                  |

La app tiene 4 pestañas: **Itinerario**, **Comida**, **Apuntes** y **Tips**.
Las tres primeras salen del JSON; los **Apuntes** los escribes tú desde el
celular durante el viaje (ver más abajo).

---

## Cómo correrlo en tu computadora

### Opción recomendada: servidor local

El navegador bloquea la lectura de archivos `.json` cuando abres un HTML con
doble clic (es una regla de seguridad llamada CORS). Con un servidor local eso
no pasa. Si tienes Python instalado:

```bash
cd "ruta/a/MIAMI TRIP"
python -m http.server 8000
```

Y abre <http://localhost:8000> en el navegador.

> Para probar cómo se ve en el celular: abre las herramientas de desarrollo
> (F12) y activa la vista de móvil (Ctrl+Shift+M en Chrome/Edge).

### Opción rápida: doble clic

También funciona abriendo `index.html` directo. En ese caso la app no puede leer
el `.json`, así que usa una **copia de respaldo** que está embebida dentro del
propio `index.html`, y muestra un aviso amarillo arriba avisándote.

⚠️ Ojo: esa copia de respaldo es una foto del JSON del momento en que se creó.
Si editas `itinerario_data.json`, el doble clic va a seguir mostrando lo viejo.
Ver más abajo cómo actualizarla.

**En GitHub Pages esto no importa**: ahí sí se lee el `.json` de verdad.

---

## Cómo editar el viaje

Todo el contenido vive en `itinerario_data.json`. No hace falta tocar el código.

### Estructura

```jsonc
{
  "viaje":  { ...metadatos: título, fechas, grupo, base, transporte... },
  "dias":   [ ...los 12 días, cada uno con sus bloques... ],
  "restaurantes": [ ...lista plana; la app los agrupa por zona... ],
  "recorridos":   { "SAWGRASS MILLS": { descripcion, paradas: [...] }, ... },
  "tips": [ "...", "..." ]
}
```

### Agregar o mover un bloque de un día

Busca el día dentro de `"dias"` y agrega un objeto a su lista `"bloques"`:

```json
{
  "hora": "16:00–17:30",
  "actividad": "Comprar maleta extra",
  "lugar": "Marshalls Coral Springs",
  "maps": "Marshalls Coral Springs FL",
  "tipo": "compras",
  "nota": "Opcional, si no entra todo."
}
```

Los bloques se muestran en el mismo orden en que están en el archivo: para
mover uno de hora, cámbiale la `"hora"` y muévelo de lugar en la lista.

### Qué significa cada campo de un bloque

- **`hora`** — texto libre. Puede ser `"9:00–12:00"`, `"Tarde"` o `"Según vuelo"`.
- **`actividad`** — el título grande de la tarjeta.
- **`lugar`** — el subtítulo. Déjalo en `""` si no aplica.
- **`maps`** — lo que se buscaría en Google Maps. Si tiene algo, aparece el
  botón **Ir**. Si lo dejas en `""`, no aparece el botón.
- **`tipo`** — define el color y el chip. Valores: `compras`, `comida`,
  `turismo`, `viaje`, `libre`.
- **`recorrido`** *(opcional)* — el nombre de una clave de `"recorridos"`
  (por ejemplo `"SAWGRASS MILLS"`). Hace aparecer el botón **Ver recorrido**.
- **`nota`** *(opcional)* — una línea de contexto en gris.

### Detalles a tener en cuenta

- Los bloques de **`tipo: "comida"`** muestran la comida (Almuerzo, Cena…) y un
  botón **Ver restaurantes** que salta a esa pestaña. Si el `lugar` dice
  `"(ver restaurantes)"` se omite a propósito, para que elijas en el momento;
  si escribes un sitio concreto (ej. `"Portillo's"`), sí se muestra.
- Los de **`tipo: "libre"`** se ven con borde punteado y en gris, como un hueco.
- Para que la app sepa **qué día es hoy**, cada día tiene un campo
  `"fecha_iso"` en formato `AAAA-MM-DD`. Si cambias las fechas del viaje,
  actualiza también `fecha_inicio` y `fecha_fin` dentro de `"viaje"`.

### La tarjeta de resumen

La tarjeta gris de arriba del itinerario se arma sola con las claves de
`"viaje"` (menos `titulo`, `fechas`, `fecha_inicio` y `fecha_fin`, que van en el
encabezado). Si agregas una clave nueva —por ejemplo `"vuelo": "LA2478"`—
aparece sola como una fila más, sin tocar el código.

### Después de editar

Guarda el archivo y recarga la página. Nada más.

Si además quieres que el **doble clic** muestre los cambios, actualiza la copia
de respaldo: abre `index.html`, busca el bloque

```html
<script type="application/json" id="datos-respaldo">
```

y reemplaza todo lo que hay entre esa línea y su `</script>` por el contenido
completo del `itinerario_data.json` nuevo. Si solo vas a usar GitHub Pages,
puedes ignorar este paso.

---

## La pestaña Apuntes

Es para el viaje mismo: ves una prenda que te gusta, le tomas una foto,
le pones el precio y sigues caminando. Después decides.

Cada apunte tiene: **foto**, **qué es**, **precio**, **dónde**, **talla**,
**estado** y una **nota**. El estado puede ser:

- **Apuntado** — lo viste y te gustó, pero no lo compraste.
- **Comprado** — ya es tuyo.
- **Descartado** — lo pensaste mejor y no.

Arriba salen dos totales: lo que llevas **comprado** y lo que tienes solo
**apuntado**. Sirve para saber cuánto llevas gastado sin hacer cuentas.

### Dónde se guarda esto

⚠️ **Importante**: los apuntes se guardan **solo en ese celular**, en el
almacenamiento del navegador. No se suben a GitHub, no los ve nadie más y no
se sincronizan entre teléfonos. Cada uno tendría los suyos.

Eso significa que **se pueden perder** si borras los datos del navegador,
desinstalas la app de la pantalla de inicio o cambias de teléfono.

Por eso hay dos botones al final de la pestaña:

- **Exportar copia** — descarga un archivo `apuntes-miami-AAAA-MM-DD.json`
  con todo, fotos incluidas. Guárdalo en Drive o mándatelo por correo.
- **Importar copia** — vuelve a cargar ese archivo (en el mismo celular o
  en otro).

Exporta cada par de días. Es la única red de seguridad que hay.

> Nota técnica: las fotos se achican solas a 1200 px antes de guardarse
> (una foto de celular de 4 MB queda en ~150 KB), para que quepan muchas
> sin llenar el almacenamiento.

---

## Publicar en GitHub Pages

### 1. Crear el repositorio

1. Entra a <https://github.com/new>.
2. **Repository name**: `miami-2026` (o el nombre que quieras).
3. Déjalo en **Public** — GitHub Pages gratis solo funciona con repos públicos.
4. **No** marques "Add a README file" (ya tienes uno).
5. Clic en **Create repository**.

### 2. Subir los archivos

**Sin usar la terminal** (lo más simple):

1. En la página del repo recién creado, clic en **uploading an existing file**.
2. Arrastra **todos** los archivos de la carpeta (son 9): `index.html`,
   `styles.css`, `app.js`, `itinerario_data.json`, `manifest.json`, `sw.js`,
   `icon-192.png`, `icon-512.png`, `icon-maskable-512.png`,
   `apple-touch-icon.png` y `README.md`.
3. Abajo, clic en **Commit changes**.

**Con Git**, desde la carpeta del proyecto:

```bash
git init
git add .
git commit -m "Itinerario Miami 2026"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/miami-2026.git
git push -u origin main
```

(Reemplaza `TU-USUARIO` por tu usuario de GitHub.)

### 3. Activar GitHub Pages

1. En el repo, ve a **Settings** (arriba a la derecha).
2. En el menú de la izquierda, **Pages**.
3. En **Source**, elige **Deploy from a branch**.
4. En **Branch**, elige `main` y la carpeta `/ (root)`.
5. Clic en **Save**.

Espera 1–2 minutos y recarga esa misma página de Settings → Pages: va a aparecer
arriba la dirección, con esta forma:

```
https://TU-USUARIO.github.io/miami-2026/
```

Esa es la URL de tu itinerario.

### 4. Ponerla en el celular

Abre la URL en el navegador del celular y guárdala en la pantalla de inicio:

- **iPhone (Safari)**: botón de compartir → *Añadir a pantalla de inicio*.
- **Android (Chrome)**: menú ⋮ → *Instalar app* / *Añadir a pantalla principal*.

Queda con su ícono (un pin azul), y al abrirla se ve a pantalla completa, sin
barra de direcciones. Se comporta como una app normal.

**Hazlo antes de viajar**, con buena conexión: la primera vez que la abres se
descarga entera y queda guardada. Después funciona **sin internet** — que es
justo lo que necesitas dentro de un mall o sin datos de roaming.

> Los links de "Ir" sí necesitan conexión, porque abren Google Maps.
> El itinerario, los recorridos y los apuntes funcionan igual sin señal.

### 5. Hacer cambios más adelante

Edita `itinerario_data.json` y súbelo de nuevo (arrastrándolo en la web de
GitHub, o con `git add . && git commit -m "..." && git push`). En un minuto la
página se actualiza sola.

⚠️ Si cambias `index.html`, `styles.css` o `app.js`, sube también el número de
`VERSION` que está arriba de `sw.js` (`miami-2026-v1` → `v2`). Si no, los
celulares que ya la tienen guardada pueden seguir mostrando la versión vieja.
El `itinerario_data.json` no necesita eso: siempre se busca la última.

---

## Notas técnicas

- Es 100 % estático: no hay servidor, ni base de datos, ni cuentas. Por eso
  funciona en GitHub Pages sin ninguna configuración.
- El **itinerario** sale siempre del `.json` y no guarda nada. Los **apuntes**
  sí usan almacenamiento del navegador (IndexedDB), porque no hay otra forma
  de conservar fotos y precios entre una sesión y otra. Se eligió IndexedDB y
  no `localStorage` porque este último se llena a los ~5 MB y no aguanta fotos.
- Si el navegador no deja guardar (modo incógnito, por ejemplo), la pestaña de
  Apuntes lo avisa y **el resto de la app sigue funcionando igual**.
- Los links de Google Maps se arman en el momento con el formato oficial:
  `https://www.google.com/maps/search/?api=1&query=<texto+con+plus>`.
  Abren la app de Maps del celular directamente.
- La app es un solo `index.html`: cambiar de pestaña o abrir un día no recarga
  la página. El botón "atrás" del celular cierra la vista abierta.
- Los colores están todos juntos arriba de `styles.css`, en `:root`. Si quieres
  cambiar el azul de acento, es la variable `--azul`.
