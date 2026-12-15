/* Percha · recolector de productos
   Recorre las tiendas de marcas.json y genera sitio/productos.json con foto, nombre, precio y talles en stock.
   Uso:  node scraper/scrape.js            (todas las marcas)
         node scraper/scrape.js napoli     (solo una, para probar)
   Necesita Node 18 o más nuevo. No usa dependencias. */
"use strict";
const fs = require("fs");
const path = require("path");

const RAIZ = path.join(__dirname, "..");
const SITIO = path.join(RAIZ, "sitio");
const UA = "Mozilla/5.0 (compatible; PerchaBot/1.0; directorio de marcas argentinas)";
const PAUSA_MS = 900;          // pausa entre pedidos a una misma tienda (para no cargarla)
const MAX_PAGINAS = 60;

const dormir = (ms) => new Promise((r) => setTimeout(r, ms));
const decodeHTML = (s) => String(s || "")
  .replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&aacute;/g, "á").replace(/&eacute;/g, "é").replace(/&iacute;/g, "í").replace(/&oacute;/g, "ó").replace(/&uacute;/g, "ú").replace(/&ntilde;/g, "ñ")
  .replace(/&Aacute;/g, "Á").replace(/&Eacute;/g, "É").replace(/&Iacute;/g, "Í").replace(/&Oacute;/g, "Ó").replace(/&Uacute;/g, "Ú").replace(/&Ntilde;/g, "Ñ")
  .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&");
const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const limpio = (s) => decodeHTML(s).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

async function traer(url, intentos = 3, ua = UA) {
  for (let i = 1; i <= intentos; i++) {
    try {
      const r = await fetch(url, { headers: { "User-Agent": ua, "Accept-Language": "es-AR,es;q=0.9" }, redirect: "follow", signal: AbortSignal.timeout(25000) });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error("HTTP " + r.status);
      return await r.text();
    } catch (e) {
      if (i === intentos) throw e;
      await dormir(1500 * i);
    }
  }
}

/* ---------- Categorías por nombre del producto ---------- */
const REGLAS = [
  ["excluir", /\b(gift ?card\d*|tarjeta de regalo|giftcard\d*|sticker|perfume|fragancia|body splash|vela|deco|cuadro|mascara|caja|kaiba box|packaging|envio|bolsa de regalo)\b/],
  ["accesorios", /\b(cinto|cintur[oó]n|belt|gorra|gorro|cap|beanie|bucket|collar|cadena|chain|chains|anillo|ring|aros?|pulsera|brazalete|bolso|cartera|mochila|bag|tote|ri[nñ]onera|medias|socks|lentes|anteojos|llavero|bufanda|pa[nñ]uelo|arn[eé]s|harness|choker|billetera|bandana|guantes|accesorio|necklace|bracelet|crossbag|bandolera|cuello|faja|lona|pareo)s?\b/],
  ["vestidos", /\b(vestido|pollera|falda|dress|skirt|skort|mini ?falda)s?\b/],
  ["shorts", /\b(short|jort|bermuda|boardshort|shorts)s?\b/],
  ["camperas", /\b(campera|jacket|chaqueta|parka|puffer|rompevientos?|windbreaker|bomber|chaleco|vest|blazer|trench|abrigo|tapado|saco|saquito|capita|capa|piloto|anorak|overshirt|sobrecamisa|coach|traje|ambo)e?s?\b/],
  ["buzos", /\b(buzo|hoodie|microhoodie|crew ?-?neck|zip|sweater|sweatshirt|sweat|crewneck|cardigan|polar|sudadera|canguro|half ?zip|quarter ?zip|tejido|pullover|knit)s?\b/],
  ["tops", /\b(top|body|bodys|bodie|corset|corse|crop|blusa|strapless|halter|bustier|bralette)s?\b/],
  ["camisas", /\b(camisa|shirt|polo|chomba|guayabera)s?\b/],
  ["remeras", /\b(remera|tee|t-?shirt|camiseta|jersey|longsleeve|long sleeve|musculosa|tank|baby ?tee|manga larga|manga corta|waffle)s?\b/],
  ["pantalones", /\b(pantal[oó]n|pantalones|jean|jeans|denim|cargo|jogging|jogger|baggy|capri|balloon|trouser|pants|calza|wide ?leg|chupin|oxford|palazzo|carpenter|pant|barrel|sweatpant|trackpant)s?\b/],
  ["vestidos", /\bmini\b/],
  ["excluir", /\b(zapatilla|sneaker|zapato|bota|sandalia|ojota|calzado|loafer|mocasin|boxer|slip|bombacha|corpi[nñ]o|malla|bikini|traje de ba[nñ]o)s?\b/]
];
function categoria(nombre, marca) {
  if (marca.estilo === "accesorios") return "accesorios";
  let n = norm(nombre).replace(/t-shirt/g, "tshirt-remera");
  n = n.replace(/\bbody ?chains?\b/g, "chain");
  for (const [cat, re] of REGLAS) if (re.test(n)) return cat;
  return "otros";
}

/* ---------- Talles ---------- */
const RE_TALLE = /^(xxs|xs|s|m|l|xl|xxl|xxxl|2xl|3xl|4xl|5xl|u|uni|unico|talle unico|tu|t\.u\.?|one size|os|s\/m|m\/l|l\/xl|xs\/s|\d{1,2}|t\d|talle \w{1,4}|\d{2}\/\d{2})$/;
// "0 / S" o "1 / M" (número de talle de la marca + letra): se queda con la parte que es talle, priorizando la letra
function parteTalle(v) {
  const t = String(v ?? "").trim();
  if (!/\s\/\s/.test(t)) return t;
  const partes = t.split(/\s+\/\s+/);
  return partes.find((p) => /^[a-z]/i.test(p) && RE_TALLE.test(norm(p))) || partes.find((p) => RE_TALLE.test(norm(p))) || t;
}
function normalizarTalle(v) {
  let t = norm(parteTalle(v)).trim().replace(/^talle\s+/, "");
  if (/^(u|uni|unico|tu|t\.u\.?|one size|os)$/.test(t)) return "Único";
  t = t.toUpperCase().replace(/^2XL$/, "XXL").replace(/^3XL$/, "XXXL").replace(/^T(\d)$/, "$1");
  return t;
}
function esTalle(v) { return RE_TALLE.test(norm(parteTalle(v)).trim()); }

/* De una lista de variantes de Tiendanube saca los talles con stock */
function tallesDeVariantes(vars) {
  if (!vars.length) return { talles: [], hayStock: false };
  const opciones = ["option0", "option1", "option2"];
  // la opción que es "talle" es la que tiene más valores con pinta de talle
  let mejor = null, mejorPuntos = 0;
  for (const o of opciones) {
    const vals = vars.map((v) => v[o]).filter((x) => x != null && x !== "");
    if (!vals.length) continue;
    const pts = vals.filter(esTalle).length / vals.length;
    if (pts > mejorPuntos) { mejorPuntos = pts; mejor = o; }
  }
  const disponible = (v) => v.available !== false && (v.stock == null || v.stock > 0);
  const hayStock = vars.some(disponible);
  if (!mejor || mejorPuntos < 0.6) return { talles: hayStock ? ["Único"] : [], hayStock };
  const set = new Set(vars.filter(disponible).map((v) => normalizarTalle(v[mejor])));
  return { talles: [...set], hayStock };
}

/* ---------- Tiendanube ---------- */
function tilesTiendanube(html, base) {
  const out = [];
  const re = /<div[^>]*class="[^"]*js-item-product[^"]*"[^>]*>/g;
  const inicios = [];
  let m;
  while ((m = re.exec(html))) inicios.push(m.index);
  for (let i = 0; i < inicios.length; i++) {
    const bloque = html.slice(inicios[i], inicios[i + 1] || inicios[i] + 20000);
    const abre = bloque.slice(0, bloque.indexOf(">") + 1);
    const id = (abre.match(/data-product-id="(\d+)"/) || [])[1];
    if (!id) continue;
    let vars = [];
    const dv = bloque.match(/data-variants="([^"]*)"/) || bloque.match(/data-variants='([^']*)'/);
    if (dv) { try { vars = JSON.parse(decodeHTML(dv[1])); } catch {} }
    const href = (bloque.match(/href="((?:https?:)?\/\/[^"]*\/productos\/[^"]+|\/productos\/[^"]+)"/) || [])[1];
    let nombre = (bloque.match(/class="[^"]*js-item-name[^"]*"[^>]*>([\s\S]*?)<\/(?:div|h\d|a|p|span)>/) || [])[1];
    if (!nombre) nombre = (bloque.match(/<a[^>]*href="[^"]*\/productos\/[^"]*"[^>]*title="([^"]+)"/) || [])[1];
    if (!nombre) nombre = (bloque.match(/<img[^>]*alt="([^"]+)"/) || [])[1];
    let img = (vars[0] && vars[0].image_url) || "";
    if (!img) {
      const ss = (bloque.match(/data-srcset="([^"]+)"/) || bloque.match(/srcset="([^"]+)"/) || [])[1];
      if (ss) img = ss.split(",").map((x) => x.trim().split(" ")[0]).pop();
      else img = (bloque.match(/<img[^>]*(?:data-src|src)="([^"]+mitiendanube[^"]+)"/) || [])[1] || "";
    }
    const precioTile = (bloque.match(/data-product-price="(\d+)"/) || [])[1];
    out.push({ id, vars, href, nombre: limpio(nombre), img, precioTile: precioTile ? +precioTile / 100 : null });
  }
  return out;
}
const absoluta = (u, base) => { try { return new URL(u.startsWith("//") ? "https:" + u : u, base).href; } catch { return ""; } };
const imagenTamano = (u) => u.replace(/-(\d+)-(\d+)\.(webp|jpg|jpeg|png)$/i, "-640-0.$3");

async function leerFicha(url) {
  const html = await traer(url);
  if (!html) return { vars: [], migas: [] };
  let vars = [];
  const dv = html.match(/data-variants="([^"]*)"/) || html.match(/data-variants='([^']*)'/);
  if (dv) { try { vars = JSON.parse(decodeHTML(dv[1])); } catch {} }
  const bc = (html.match(/class="[^"]*breadcrumbs?[^"]*"[^>]*>([\s\S]*?)<\/(?:div|nav|ol|ul)>/) || [])[1] || "";
  const migas = [...bc.matchAll(/<a[^>]*>([\s\S]*?)<\/a>/g)].map((m) => limpio(m[1])).filter((x) => x && !/^(inicio|home)$/i.test(x));
  return { vars, migas };
}

async function scrapTiendanube(marca) {
  const base = new URL(marca.tienda).origin;
  const vistos = new Map();
  for (let p = 1; p <= MAX_PAGINAS; p++) {
    const url = p === 1 ? `${base}/productos/` : `${base}/productos/page/${p}/`;
    const html = await traer(url);
    if (!html) break;
    const tiles = tilesTiendanube(html, base);
    let nuevos = 0;
    for (const t of tiles) if (!vistos.has(t.id)) { vistos.set(t.id, t); nuevos++; }
    if (!nuevos) break;
    await dormir(PAUSA_MS);
  }
  const productos = [];
  for (const t of vistos.values()) {
    const necesitaFicha = !t.vars.length || categoria(t.nombre, marca) === "otros";
    if (necesitaFicha && t.href && (!t.vars.length || tallesDeVariantes(t.vars).hayStock)) {
      const ficha = await leerFicha(absoluta(t.href, base));
      if (!t.vars.length) t.vars = ficha.vars;
      t.migas = ficha.migas;
      await dormir(PAUSA_MS);
    }
    productos.push(armar(marca, t, base));
  }
  return productos.filter((p) => p && p.s);
}

function armar(marca, t, base) {
  if (!t.nombre || !t.href) return null;
  let cat = categoria(t.nombre, marca);
  if (cat === "otros" && t.migas) for (const miga of [...t.migas].reverse()) { const c = categoria(miga, marca); if (c !== "otros") { cat = c; break; } }
  if (cat === "excluir") return null;
  const { talles, hayStock } = tallesDeVariantes(t.vars);
  const disp = t.vars.filter((v) => v.available !== false && (v.stock == null || v.stock > 0));
  const conPrecio = (disp.length ? disp : t.vars).filter((v) => v.price_number);
  let precio = conPrecio.length ? Math.min(...conPrecio.map((v) => v.price_number)) : t.precioTile;
  const v0 = conPrecio.find((v) => v.price_number === precio) || {};
  const antes = v0.compare_at_price_number && v0.compare_at_price_number > precio ? v0.compare_at_price_number : null;
  if (!precio) return null;
  const nombre = t.nombre.replace(/\s*\|\|\s*/g, " · ").replace(/\s+/g, " ").trim();
  return {
    id: marca.slug + "-" + t.id,
    m: marca.slug,
    n: nombre,
    u: absoluta(t.href, base),
    i: t.img ? imagenTamano(absoluta(t.img, base)) : "",
    p: Math.round(precio),
    a: antes ? Math.round(antes) : null,
    c: cat,
    t: talles,
    s: t.vars.length ? hayStock : true
  };
}

/* ---------- utilidades JSON embebido ---------- */
function extraerBloque(str, desde) {
  // devuelve el texto de un array u objeto JSON balanceado que empieza en "desde"
  const abre = str[desde], cierra = abre === "[" ? "]" : "}";
  let nivel = 0, enTexto = false;
  for (let i = desde; i < str.length; i++) {
    const c = str[i];
    if (enTexto) { if (c === "\\") i++; else if (c === '"') enTexto = false; continue; }
    if (c === '"') enTexto = true;
    else if (c === abre) nivel++;
    else if (c === cierra && --nivel === 0) return str.slice(desde, i + 1);
  }
  return null;
}
// Next.js guarda los datos como textos JS dentro de push("..."): se decodifican y se unen
const desescapar = (h) => {
  const partes = [];
  for (const m of h.matchAll(/push\((?:\[1,)?("(?:[^"\\]|\\.)*")/g)) { try { partes.push(JSON.parse(m[1])); } catch {} }
  return partes.join("");
};
const listaVariantes = (vars, opcionTalle) => vars.map((v) => ({ option0: opcionTalle(v), stock: v.stock, available: v.available !== false && (v.stock == null || v.stock > 0), price_number: v.price, compare_at_price_number: v.compareAtPrice || null }));

/* ---------- Rotten Future (Tiendanube headless) ---------- */
async function scrapRotten(marca) {
  const base = new URL(marca.tienda).origin;
  const xml = await traer(base + "/sitemap.xml");
  const urls = [...new Set([...xml.matchAll(/<loc>([^<]+\/producto\/[^<]+)<\/loc>/g)].map((m) => m[1].trim()))];
  const productos = [];
  for (const url of urls) {
    await dormir(PAUSA_MS);
    let html;
    try { html = await traer(url); } catch { continue; }
    if (!html) continue;
    const h = desescapar(html);
    const slug = url.split("/producto/")[1].replace(/\/$/, "");
    const i = h.indexOf('"handle":"' + slug + '","name"');
    if (i < 0) continue;
    const ini = h.lastIndexOf("{", i);
    const bloque = extraerBloque(h, ini);
    let prod; try { prod = JSON.parse(bloque); } catch { continue; }
    const vars = listaVariantes(prod.variants || [], (v) => (v.options || [])[0]);
    const img = (prod.images || []).sort((a, b) => (a.position || 0) - (b.position || 0))[0];
    productos.push(armar(marca, { id: String(prod.id), vars, href: url, nombre: limpio(prod.name), img: img ? img.src : "", precioTile: null }, base));
  }
  return productos.filter((p) => p && p.s);
}

/* ---------- Vangu (tienda propia) ---------- */
async function scrapVangu(marca) {
  const base = new URL(marca.tienda).origin;
  const h = desescapar(await traer(base + "/catalogo"));
  const i = h.indexOf('"products":[');
  if (i < 0) throw new Error("no encontré el catálogo");
  const lista = JSON.parse(extraerBloque(h, i + 11).replace(/"\$undefined"/g, "null"));
  return lista.filter((p) => p.active !== false).map((p) => {
    const vars = (p.variants || []).map((v) => ({ option0: v.size, stock: v.stock, available: v.stock > 0, price_number: p.price, compare_at_price_number: p.compareAtPrice || null }));
    const nombre = limpio(p.name) + (p.category && !norm(p.name).includes(norm(p.category).slice(0, 5)) ? "" : "");
    return armar(marca, { id: String(p.id), vars, href: base + "/productos/" + p.slug, nombre, img: p.image ? base + p.image : "", precioTile: p.price, migas: [p.category, p.garmentType].filter(Boolean) }, base);
  }).filter((p) => p && p.s);
}

/* ---------- WooCommerce (API pública de la tienda: /wp-json/wc/store/v1) ---------- */
async function wooTodo(base, extra) {
  const out = [];
  for (let p = 1; p <= 30; p++) {
    // algunas tiendas WordPress cortan (HTTP 520) los pedidos cuyo User-Agent empieza con "Mozilla": se usa uno igual de identificable sin ese prefijo
    const txt = await traer(`${base}/wp-json/wc/store/v1/products?per_page=100&page=${p}${extra}`, 3, "PerchaBot/1.0 (+https://percha-arg.github.io/)");
    const lista = txt ? JSON.parse(txt) : [];
    out.push(...lista);
    if (lista.length < 100) break;
    await dormir(PAUSA_MS);
  }
  return out;
}
const wooPrecio = (pr, campo) => { const v = +(pr && pr[campo]); return v ? v / 10 ** (pr.currency_minor_unit || 0) : null; };
async function scrapWoo(marca) {
  const base = new URL(marca.tienda).origin;
  const prods = await wooTodo(base, "");
  const variantes = await wooTodo(base, "&type=variation");
  const porPadre = new Map();
  for (const v of variantes) {
    // "Talle: S", "Tamaño: L", "Talle Zip Up: M" → se queda con lo que va después de los dos puntos
    const talle = String(v.variation || "").split(",")[0].split(":").pop().trim().replace(/^(XXS|XS|S|M|L|XL|XXL|XXXL)-\d+$/i, "$1");
    if (!porPadre.has(v.parent)) porPadre.set(v.parent, []);
    porPadre.get(v.parent).push({ option0: talle, available: v.is_in_stock, price_number: wooPrecio(v.prices, "price"), compare_at_price_number: wooPrecio(v.prices, "regular_price") });
  }
  return prods.map((p) => {
    const precio = wooPrecio(p.prices, "price"), antes = wooPrecio(p.prices, "regular_price");
    const vars = porPadre.get(p.id) || [{ option0: "Único", available: p.is_in_stock, price_number: precio, compare_at_price_number: antes }];
    const img = (p.images || [])[0];
    return armar(marca, { id: String(p.id), vars, href: p.permalink, nombre: limpio(p.name), img: img ? (((img.srcset || "").match(/(\S+) 591w/) || [])[1] || img.thumbnail || img.src) : "", precioTile: precio, migas: (p.categories || []).map((c) => limpio(c.name)) }, base);
  }).filter((p) => p && p.s);
}

/* ---------- Ejecución ---------- */
const RECOLECTORES = { tiendanube: scrapTiendanube, rotten: scrapRotten, vangu: scrapVangu, woo: scrapWoo };

async function main() {
  const datos = JSON.parse(fs.readFileSync(path.join(SITIO, "marcas.json"), "utf8"));
  const solo = process.argv[2];
  const salida = path.join(SITIO, "productos.json");
  let previo = { productos: [] };
  try { previo = JSON.parse(fs.readFileSync(salida, "utf8")); } catch {}
  const resultado = [];
  const informe = [];
  for (const marca of datos.marcas) {
    if (solo && marca.slug !== solo) continue;
    const tipo = marca.plataforma || "tiendanube";
    const fn = RECOLECTORES[tipo];
    if (!marca.tienda || !fn) { informe.push(`- ${marca.nombre}: sin recolector (${tipo})`); continue; }
    const t0 = Date.now();
    try {
      const prods = await fn(marca);
      resultado.push(...prods);
      const cats = {};
      prods.forEach((p) => (cats[p.c] = (cats[p.c] || 0) + 1));
      informe.push(`- ${marca.nombre}: ${prods.length} productos (${prods.filter((p) => p.s).length} con stock) en ${((Date.now() - t0) / 1000).toFixed(0)}s · ${JSON.stringify(cats)}`);
    } catch (e) {
      // si una tienda falla, se conservan sus productos de la corrida anterior
      const viejos = previo.productos.filter((p) => p.m === marca.slug);
      resultado.push(...viejos);
      informe.push(`- ${marca.nombre}: ERROR (${e.message}); se mantienen ${viejos.length} productos anteriores`);
    }
  }
  if (solo) {
    // corrida parcial: se reemplaza solo esa marca
    const resto = previo.productos.filter((p) => p.m !== solo);
    resultado.unshift(...resto);
  }
  // "Recién llegado": se guarda el día en que cada prenda apareció por primera vez (f).
  // La primera vez que se recolecta una marca, todo su catálogo queda como "base" (inicio) y no cuenta como nuevo.
  const hoy = new Date().toISOString().slice(0, 10);
  const vistoAntes = new Map((previo.productos || []).map((p) => [p.id, p.f]));
  const inicio = { ...(previo.inicio || {}) };
  for (const p of resultado) {
    if (!inicio[p.m]) inicio[p.m] = hoy;
    p.f = vistoAntes.get(p.id) || p.f || hoy;
  }
  const out = { actualizado: new Date().toISOString(), inicio, productos: resultado };
  fs.writeFileSync(salida, JSON.stringify(out));
  console.log(informe.join("\n"));
  console.log(`\nTotal: ${resultado.length} productos → ${path.relative(RAIZ, salida)} (${(fs.statSync(salida).size / 1024).toFixed(0)} KB)`);
}
if (require.main === module) main().catch((e) => { console.error(e); process.exit(1); });
module.exports = { categoria };
