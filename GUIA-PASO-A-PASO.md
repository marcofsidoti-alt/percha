# Percha · Guía paso a paso

Percha es un buscador de ropa: junta las prendas de todas las marcas, con foto, precio y talles en stock. Un programa (el **recolector**) recorre las tiendas una vez por día y guarda todo en `sitio/productos.json`. La página lee ese archivo.

| Archivo o carpeta | Para qué sirve |
|---|---|
| `sitio/` | **La página.** Es lo que se publica. |
| `sitio/marcas.json` | La lista de marcas. Acá agregás y editás marcas. |
| `sitio/productos.json` | Las prendas. **No se edita a mano**: lo genera el recolector. |
| `sitio/config.js` | Códigos de Google Analytics, del Google Form y (opcional) Supabase. |
| `scraper/scrape.js` | El recolector. |
| `.github/workflows/` | La orden para que GitHub corra el recolector todos los días. |
| `actualizar-ahora.bat` | Corre el recolector en tu compu (tarda unos 10 minutos). |
| `ver-local.bat` | Doble clic para ver la página en tu compu. |
| `supabase.sql` | El código que se pega en Supabase para las estrellas. |

Todo es gratis. Los pasos 2, 3 y 5 ya están hechos.

---

## Paso 1 · Ver la página en tu compu

Hacé doble clic en **`ver-local.bat`**. Se abre el navegador en `http://localhost:8080`. Para apagarla, cerrá la ventana negra.

Para traer precios y stock nuevos a mano, hacé doble clic en **`actualizar-ahora.bat`** y esperá a que diga "Total".

> Si abrís `index.html` con doble clic, no aparecen las prendas: el navegador no deja leer los archivos de datos así. Usá siempre `ver-local.bat`.

---

## Paso 2 · Publicación (YA ESTÁ HECHO)

La página está online en **https://percha-arg.github.io/**

- **GitHub** guarda la página (repositorio `percha-arg/percha-arg.github.io`, público) y la publica con **GitHub Pages**. Es gratis y sin límite de visitas práctico.
- Todos los días a las **6 de la mañana** GitHub corre el recolector, actualiza precios y stock y vuelve a publicar solo.
- Para correrlo a mano: en github.com, pestaña **Actions → Actualizar y publicar → Run workflow**. Tarda unos 10 minutos.
- Si alguna vez sale una cruz roja, entrá y fijate qué tienda falló. Si una tienda falla, la página conserva sus prendas del día anterior.

### Cómo subir un cambio

Desde la carpeta `pagina percha`, con GitHub Desktop (**File → Add local repository**, elegí la carpeta) o pidiéndoselo a Claude:
1. **Fetch origin / Pull** primero, para bajar los precios que trajo el robot ese día.
2. Hacés el cambio, escribís un resumen, **Commit to main** y **Push origin**.
3. En 1 minuto está online.

### Formularios (sugerir marca y avisar drop)

Los dos formularios de la página mandan las respuestas al Google Form **"Percha - sugerencias y drops"** de tu cuenta de Google. Para verlas: **https://forms.google.com** → ese formulario → pestaña **Respuestas** (podés vincularlo a una Hoja de cálculo y activar aviso por email desde ahí). La columna **Tipo** dice si es una sugerencia o un drop.

---

## Paso 3 · Google Analytics: visitas y clics (YA ESTÁ CONFIGURADO)

- Cuenta **Percha**, propiedad **Percha web**, ID de medición `G-5RV7TF4H2Q` (ya está en `sitio/config.js`).
- Ya están creadas las dimensiones personalizadas **Marca, Producto, Prenda y Talle**.
- Entrás en **https://analytics.google.com**.

### Dónde ver los números

| Qué querés saber | Dónde está |
|---|---|
| ¿Está funcionando? | **Informes → Tiempo real.** Abrí tu página en el celular y aparecés al toque. |
| Visitas por día | **Informes → Resumen de informes.** Gráfico de "Usuarios activos" por día. |
| Cuánta gente entra y de dónde viene | **Informes → Adquisición → Descripción general** (Google, Instagram, directo). |
| Total de clics hacia las tiendas | **Informes → Interacción → Eventos → `click_tienda`.** |
| **En qué marcas hacen clic** | **Explorar → Exploración libre.** En "Dimensiones" agregá `Marca` y en "Métricas" `Recuento de eventos`. Arrastrá `Marca` a "Filas" y `Recuento de eventos` a "Valores". Filtro: **Nombre del evento = click_tienda**. |
| **Qué prendas generan más clics** | Lo mismo, pero con `Producto` (o `Prenda`) en "Filas". |
| Qué talles busca la gente | Lo mismo con `Talle`, filtrando **Nombre del evento = filtro_talle**. |

Los informes normales tardan **24 a 48 horas** en mostrar datos. "Tiempo real" es inmediato.

**Eventos que registra la página:**

| Evento | Cuándo se registra |
|---|---|
| `click_tienda` | Clic en una prenda (o en "Ir a la tienda"). Guarda marca, producto, prenda y precio. |
| `search` | Lo que la gente escribe en el buscador. |
| `filtro_prenda` | Qué tipo de prenda filtran. |
| `filtro_talle` | Qué talles filtran. |
| `filtro_marca` | Qué marcas filtran. |
| `click_instagram` | Clic en el Instagram de una marca. |
| `valoracion` | Alguien puntúa una marca con estrellas. |
| `sugerencia_enviada` | Alguien manda una marca nueva. |

---

## Paso 4 · Supabase: estrellas compartidas entre todos

Sin este paso, las estrellas funcionan pero cada persona ve solo su propio voto. Con Supabase, los votos de todos se suman y se ve el promedio.

1. Entrá a **https://supabase.com** → **Start your project** y registrate (con GitHub o email).
2. Tocá **New project**. **Name:** `percha`. **Database password:** generá una y **guardala**. **Region:** South America (São Paulo). Tocá **Create new project** y esperá 1 o 2 minutos.
3. En el menú de la izquierda, entrá a **SQL Editor → New query**.
4. Abrí el archivo **`supabase.sql`** con el Bloc de notas, copiá **todo**, pegalo y tocá **Run**. Tiene que decir **Success**.
5. Andá a **Project Settings → API Keys** (o al botón **Connect** de arriba) y copiá dos cosas:
   - **Project URL**, con el formato `https://xxxxxxxx.supabase.co`.
   - La clave **anon public** o **publishable**.
   - ⚠️ **Nunca** copies la `service_role` ni la `secret`: esas dan acceso total.
6. Pegalas en `sitio/config.js`:
   ```js
   SUPABASE_URL: "https://xxxxxxxx.supabase.co",
   SUPABASE_ANON_KEY: "la-clave-publica"
   ```
7. Guardá y subí el cambio con GitHub Desktop (**Commit** y **Push**).

**Para ver los votos:** en Supabase, entrá a **Table Editor → valoraciones**.

Dos cosas a tener en cuenta:
- Cada navegador puede votar **una vez por marca**. Es una protección básica: alguien insistente podría votar varias veces desde otro navegador. Para un directorio que recién arranca alcanza. Si crece, se puede agregar inicio de sesión.
- En el plan gratis, si el proyecto pasa una semana sin actividad, Supabase lo **pausa**. Se reactiva con un clic desde su panel, y los votos no se pierden.

---

## Paso 5 · Google (YA ESTÁ HECHO)

- **Search Console:** la propiedad `https://percha-arg.github.io/` está verificada, el `sitemap.xml` enviado y la indexación de la página principal pedida. Entrás en **https://search.google.com/search-console** para ver con qué búsquedas te encuentran (menú **Rendimiento**).
- Google tarda **entre unos días y un par de semanas** en mostrarla.

Lo que más ayuda a aparecer:
- **Compartir el link** en Instagram, TikTok y grupos. Cada visita y cada link hacia la página suman.
- **Sumar marcas seguido.** Las páginas que se actualizan posicionan mejor.
- Más adelante, un dominio propio como `percha.com.ar`: se conecta en GitHub → Settings → Pages → Custom domain. Si lo hacés, hay que cambiar la dirección en `sitio/index.html` (canonical), `sitio/sitemap.xml` y `sitio/robots.txt`, y agregar la nueva propiedad en Search Console.

---

## Paso 6 · Agregar una marca nueva

1. Abrí `sitio/marcas.json` con el Bloc de notas (o con VS Code, que avisa si te equivocás).
2. Copiá el bloque de una marca, desde `{` hasta `}`, y pegalo después de la última marca. **Poné una coma** entre la marca anterior y la nueva.
3. Cambiá los datos:

```json
{
  "slug": "nombre-de-la-marca",
  "nombre": "Nombre De La Marca",
  "tienda": "https://link-de-la-tienda.com.ar/",
  "instagram": "usuario_sin_arroba",
  "descripcion": "Qué vende y qué onda tiene, en una o dos frases.",
  "publico": "unisex",
  "estilo": "streetwear",
  "prendas": ["buzos", "remeras", "accesorios"],
  "destacada": false
}
```

| Campo | Qué poner |
|---|---|
| `slug` | En minúsculas, con guiones, sin tildes ni espacios. **No lo cambies después**, porque los votos de la marca quedan atados a él. |
| `publico` | `mujer`, `hombre` o `unisex`. |
| `estilo` | `streetwear`, `premium`, `mujer`, `ocasion` o `accesorios`. |
| `prendas` | Las que venda: `camperas`, `buzos`, `remeras`, `camisas`, `pantalones`, `shorts`, `tops`, `vestidos`, `accesorios`. |
| `destacada` | No se usa en el buscador; dejalo en `false`. |
| `tienda` | La dirección principal de la tienda. De ahí el recolector saca las prendas. |

**¿La tienda es Tiendanube?** Casi todas las marcas argentinas lo son (abajo de todo de su página dice "Tiendanube" o "Nuvemshop"). Si es Tiendanube, el recolector la lee sola. Si usa otro sistema, como Rotten Future (sistema propio) o Boston Hype (WooCommerce, ya tiene lector: `"plataforma": "woo"`), hace falta escribirle un lector propio: pedíselo a Claude.

El **orden de las marcas** en el archivo es el orden en que se mezclan en "Destacadas". Por eso Bomba Project va primera.

4. Guardá y hacé doble clic en `actualizar-ahora.bat` para traer sus prendas. Probá con `ver-local.bat` y subí el cambio con GitHub Desktop (**Commit** y **Push**).

> Si después de editar no aparece nada, casi siempre falta o sobra una coma. Pegá el contenido en https://jsonlint.com y te marca la línea exacta.

---

## Paso 7 · Drops

La sección **Drops** muestra dos cosas:

**1. Recién llegados (automático).** Cada día el recolector anota cuándo apareció cada prenda por primera vez. Las de los últimos 7 días llevan la etiqueta **NUEVO** y tienen su propio filtro y orden ("Más nuevos"). Arranca vacío: el catálogo del primer día cuenta como base, y los nuevos se empiezan a ver desde la segunda actualización.

**2. Drops anunciados (lo cargás vos).** Las marcas anuncian sus drops en Instagram, y eso no se puede leer de forma automática. Hay dos formas de cargarlos:
- Las marcas te avisan con el formulario **"Avisanos tu próximo drop"** de la página. Llega al Google Form **"Percha - sugerencias y drops"** (pestaña Respuestas, Tipo = drops).
- Ves un anuncio en Instagram y lo cargás vos.

Para publicarlo, abrí `sitio/drops.json` y agregá un bloque dentro de `"drops": [ ]`:

```json
"drops": [
  { "marca": "bomba-project", "nombre": "Drop de verano", "fecha": "2027-01-10T19:00", "link": "https://www.instagram.com/p/XXXX/", "imagen": "", "descripcion": "Jorts y musculosas nuevas." }
]
```

| Campo | Qué poner |
|---|---|
| `marca` | El `slug` de la marca en `marcas.json`. |
| `fecha` | Año-mes-día, `T`, y la hora de Argentina. |
| `link` | El post que lo anuncia o la tienda. |
| `imagen` | Opcional: el link a una foto. Sin foto, la tarjeta queda más chica. |

Con varios drops, separalos con una coma. La página muestra la cuenta regresiva y, cuando llega la hora, cambia a **"¡Ya salió!"**. A los 3 días el drop se oculta solo. Subí el cambio con GitHub Desktop (**Commit** y **Push**).

---

## Cosas a tener en cuenta

- **Precios y stock** se actualizan una vez por día. Puede pasar que una prenda se agote antes de la próxima actualización; la tienda oficial siempre tiene el dato final.
- **Las fotos se ven desde los servidores de cada tienda**: no se copian. Si una tienda cambia una foto, cambia sola en Percha.
- **Avisales a las marcas.** Percha les manda visitas gratis, así que a la mayoría le va a encantar. Si alguna pide salir, se borra de `marcas.json` y listo.
- **Las categorías se deducen del nombre de cada prenda** y, si no alcanza, de la sección de la tienda. Si ves una prenda mal clasificada, avisale a Claude con el nombre y se ajusta la regla.
