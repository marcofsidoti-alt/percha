# Percha · Guía paso a paso

Percha es un buscador de ropa: junta las prendas de todas las marcas, con foto, precio y talles en stock. Un programa (el **recolector**) recorre las tiendas una vez por día y guarda todo en `sitio/productos.json`. La página lee ese archivo.

| Archivo o carpeta | Para qué sirve |
|---|---|
| `sitio/` | **La página.** Es lo que se publica. |
| `sitio/marcas.json` | La lista de marcas. Acá agregás y editás marcas. |
| `sitio/productos.json` | Las prendas. **No se edita a mano**: lo genera el recolector. |
| `sitio/config.js` | Acá pegás los códigos de Google Analytics y Supabase. |
| `scraper/scrape.js` | El recolector. |
| `.github/workflows/` | La orden para que GitHub corra el recolector todos los días. |
| `actualizar-ahora.bat` | Corre el recolector en tu compu (tarda unos 10 minutos). |
| `ver-local.bat` | Doble clic para ver la página en tu compu. |
| `supabase.sql` | El código que se pega en Supabase para las estrellas. |

Seguí los pasos en orden. Todo es gratis.

---

## Paso 1 · Ver la página en tu compu

Hacé doble clic en **`ver-local.bat`**. Se abre el navegador en `http://localhost:8080`. Para apagarla, cerrá la ventana negra.

Para traer precios y stock nuevos a mano, hacé doble clic en **`actualizar-ahora.bat`** y esperá a que diga "Total".

> Si abrís `index.html` con doble clic, no aparecen las prendas: el navegador no deja leer los archivos de datos así. Usá siempre `ver-local.bat`.

---

## Paso 2 · Publicarla con actualización automática (15 minutos, una sola vez)

Se usan dos servicios gratis:
- **GitHub** guarda la página y corre el recolector **todos los días a las 6 de la mañana**.
- **Netlify** la publica, y cada vez que GitHub trae precios nuevos la actualiza sola.

### 2.1 · Subir la carpeta a GitHub

1. Creá una cuenta en **https://github.com/signup**.
2. Instalá **GitHub Desktop** desde **https://desktop.github.com** e iniciá sesión con esa cuenta.
3. En GitHub Desktop: **File → Add local repository** y elegí la carpeta **`pagina percha`** (la del escritorio, entera). Va a decir que no es un repositorio: tocá **create a repository** y después **Create repository**.
4. Arriba, tocá **Publish repository**. Podés dejarlo como **privado** (Keep this code private) y tocá **Publish**.

### 2.2 · Prender la actualización diaria

5. Entrá a tu repositorio en **github.com**. En la pestaña **Actions**, si aparece un botón verde para habilitar los workflows, tocalo.
6. A la izquierda, entrá a **Actualizar productos → Run workflow → Run workflow**. Así lo probás sin esperar al día siguiente. Tarda unos 10 minutos y cuando termina aparece con una tilde verde.

Desde ahí corre solo todos los días. Si alguna vez sale una cruz roja, entrá y fijate qué tienda falló. Si una tienda falla, la página conserva sus prendas del día anterior.

### 2.3 · Publicarla en Netlify

7. Entrá a **https://app.netlify.com/signup** y registrate **con tu cuenta de GitHub**.
8. Tocá **Add new project → Import an existing project → GitHub**, autorizá y elegí el repositorio `pagina percha`.
9. No cambies nada: el archivo `netlify.toml` ya le dice que publique la carpeta `sitio`. Tocá **Deploy**.
10. Te da una dirección del tipo `https://nombre-raro-123.netlify.app`. Para cambiarla: **Project configuration → General → Change project name** y poné, por ejemplo, `percha-ar`. Queda `https://percha-ar.netlify.app`. Anotá esa dirección: es **tu dominio**.

### 2.4 · Activar el formulario de sugerencias

11. En Netlify, entrá a **Forms → Enable form detection**. Después andá a **Deploys → Trigger deploy → Deploy project** para que lo detecte.
12. Para recibir un email con cada sugerencia: **Project configuration → Notifications → Emails → Add notification → Form submission notification** y poné tu email.

Las sugerencias se ven en **Forms → sugerencias** y los drops que avisan las marcas en **Forms → drops**. El plan gratis permite **100 envíos por mes** entre los dos.

> **Cada vez que cambies algo** (marcas, config, lo que sea): en GitHub Desktop escribí un resumen abajo a la izquierda (por ejemplo, "Agrego marca X"), tocá **Commit to main** y después **Push origin**. Netlify publica el cambio en un minuto.
>
> **Antes de cambiar algo**, tocá **Fetch origin / Pull** en GitHub Desktop: así bajás los precios que trajo el robot ese día y no se pisan.

---

## Paso 3 · Google Analytics: visitas y clics

### Crear la cuenta

1. Entrá a **https://analytics.google.com** con tu cuenta de Google y tocá **Empezar a medir**.
2. **Nombre de la cuenta:** `Percha`. Siguiente.
3. **Nombre de la propiedad:** `Percha`. **Zona horaria:** Argentina. **Moneda:** Peso argentino. Siguiente.
4. Completá el rubro y el tamaño como quieras. En objetivos, elegí **Comprender el tráfico web**. Aceptá las condiciones.
5. **Plataforma:** **Web**. **URL:** tu dominio de Netlify (`percha-ar.netlify.app`). **Nombre:** `Percha web`. Tocá **Crear flujo**.
6. Copiá el **ID de medición**, que empieza con `G-` (por ejemplo, `G-AB12CD34EF`).

### Conectarla a la página

7. Abrí `sitio/config.js` con el Bloc de notas y pegá el ID entre las comillas:
   ```js
   GA_ID: "G-AB12CD34EF",
   ```
8. Guardá y subí el cambio con GitHub Desktop (**Commit** y **Push**, como en el paso 2).

### Que se vean la marca, la prenda y el talle (importante, hacelo una sola vez)

9. En Analytics: **Administrar** (el engranaje, abajo a la izquierda) → **Definiciones personalizadas** → **Crear dimensión personalizada**.
10. Creá estas, todas con **Alcance: Evento**:

| Nombre de la dimensión | Parámetro del evento |
|---|---|
| `Marca` | `marca` |
| `Producto` | `producto` |
| `Prenda` | `prenda` |
| `Talle` | `talle` |

> Los datos se registran **desde que creás la dimensión**. Por eso conviene hacerlo el primer día.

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

## Paso 5 · Prepararla para aparecer en Google

### 5.1 · Poner tu dominio

Abrí `sitio/robots.txt` y `sitio/sitemap.xml` con el Bloc de notas. Reemplazá `TU-DOMINIO` por tu dirección, sin `https://`. Por ejemplo: `percha-ar.netlify.app`. Guardá y subí el cambio con GitHub Desktop (**Commit** y **Push**).

### 5.2 · Google Search Console

1. Entrá a **https://search.google.com/search-console** con la **misma cuenta de Google que usaste en Analytics**.
2. **Agregar propiedad → Prefijo de la URL** y pegá `https://percha-ar.netlify.app/` (la tuya).
3. En la verificación, elegí **Google Analytics**. Como ya instalaste Analytics en el paso 3, se verifica solo.
4. En el menú, entrá a **Sitemaps**, escribí `sitemap.xml` y tocá **Enviar**.
5. Arriba, en **Inspección de URLs**, pegá tu dirección y tocá **Solicitar indexación**.

Google tarda **entre unos días y un par de semanas** en mostrarla. Lo que más ayuda a aparecer:
- **Compartir el link** en tu Instagram, en TikTok y en grupos. Cada visita y cada link hacia la página suman.
- **Sumar marcas seguido.** Las páginas que se actualizan posicionan mejor.
- Más adelante, un dominio propio como `percha.com.ar` (en NIC Argentina sale barato por año). Se conecta en Netlify desde **Domain management**.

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

**¿La tienda es Tiendanube?** Casi todas las marcas argentinas lo son (abajo de todo de su página dice "Tiendanube" o "Nuvemshop"). Si es Tiendanube, el recolector la lee sola. Si usa otro sistema, como Rotten Future o Vangu, hace falta escribirle un lector propio: pedíselo a Claude.

El **orden de las marcas** en el archivo es el orden en que se mezclan en "Destacadas". Por eso Bomba Project va primera.

4. Guardá y hacé doble clic en `actualizar-ahora.bat` para traer sus prendas. Probá con `ver-local.bat` y subí el cambio con GitHub Desktop (**Commit** y **Push**).

> Si después de editar no aparece nada, casi siempre falta o sobra una coma. Pegá el contenido en https://jsonlint.com y te marca la línea exacta.

---

## Paso 7 · Drops

La sección **Drops** muestra dos cosas:

**1. Recién llegados (automático).** Cada día el recolector anota cuándo apareció cada prenda por primera vez. Las de los últimos 7 días llevan la etiqueta **NUEVO** y tienen su propio filtro y orden ("Más nuevos"). Arranca vacío: el catálogo del primer día cuenta como base, y los nuevos se empiezan a ver desde la segunda actualización.

**2. Drops anunciados (lo cargás vos).** Las marcas anuncian sus drops en Instagram, y eso no se puede leer de forma automática. Hay dos formas de cargarlos:
- Las marcas te avisan con el formulario **"Avisanos tu próximo drop"** de la página. Llega a Netlify, en **Forms → drops**, y por email si activaste la notificación del paso 2.4.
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
