/* Percha · buscador de ropa. Lee marcas.json + productos.json y arma todo. */
(() => {
  "use strict";
  const CFG = window.PERCHA_CONFIG || {};
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = (s) => String(s ?? "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
  // Para quién es cada prenda: "mujer", "hombre" o "unisex".
  // Si la marca es solo de mujer u hombre, manda la marca; en las unisex se mira el tipo de prenda y el nombre.
  const RE_MUJER = /\b(vestido|pollera|falda|skort|body|bodys|bodie|corset|corse|bralette|bustier|strapless|halter|blusa|crop|baby ?tee|babytee|minifalda|bikini|calza|mujer|dama|woman|women|womens|girls?)s?\b/;
  const RE_HOMBRE = /\b(hombre|caballero|men|mens|boxers?)\b/;
  function genero(p, m) {
    if (m.publico === "mujer" || m.publico === "hombre") return m.publico;
    if (p.c === "vestidos" || p.c === "tops") return "mujer";
    const n = norm(p.n);
    if (p.c === "accesorios") return /\b(cartera|bandolera de mujer)s?\b/.test(n) ? "mujer" : "unisex";
    if (RE_MUJER.test(n)) return "mujer";
    if (RE_HOMBRE.test(n)) return "hombre";
    return "unisex";
  }
  const pesos = (n) => "$" + Math.round(n).toLocaleString("es-AR");
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} }
  };
  const POR_PAGINA = 48;
  const ORDEN_TALLES = ["XXS", "XS", "S", "S/M", "M", "M/L", "L", "L/XL", "XL", "XXL", "XXXL", "4XL", "5XL", "Único"];
  // palabras extra para que el buscador entienda sinónimos
  const ALIAS = {
    camperas: "campera camperas abrigo jacket chaqueta parka puffer bomber rompeviento chaleco blazer",
    buzos: "buzo buzos hoodie hoodies sweater zip canguro polar sudadera",
    remeras: "remera remeras tee tshirt camiseta jersey musculosa",
    camisas: "camisa camisas polo chomba",
    pantalones: "pantalon pantalones jean jeans denim cargo jogging baggy capri",
    shorts: "short shorts jort jorts bermuda bermudas",
    tops: "top tops body bodys blusa crop corset",
    vestidos: "vestido vestidos pollera polleras falda",
    accesorios: "accesorio accesorios cinturon cinto cadena collar anillo gorra bolso"
  };

  /* ---------- Analytics (Google Analytics 4) ---------- */
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  if (CFG.GA_ID) {
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(CFG.GA_ID);
    document.head.appendChild(s);
    gtag("js", new Date());
    gtag("config", CFG.GA_ID);
  }
  const evento = (nombre, params) => { if (CFG.GA_ID) gtag("event", nombre, params); };

  /* ---------- Valoraciones de marcas (Supabase o local) ---------- */
  const SB = CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY ? CFG.SUPABASE_URL.replace(/\/+$/, "") : "";
  const sbHeaders = () => {
    const h = { apikey: CFG.SUPABASE_ANON_KEY, "Content-Type": "application/json" };
    if (CFG.SUPABASE_ANON_KEY.startsWith("eyJ")) h.Authorization = "Bearer " + CFG.SUPABASE_ANON_KEY;
    return h;
  };
  let promedios = {};
  const misVotos = store.get("percha_votos", {});
  async function cargarPromedios() {
    if (!SB) return;
    try {
      const r = await fetch(SB + "/rest/v1/promedios?select=marca,promedio,cantidad", { headers: sbHeaders() });
      if (!r.ok) throw new Error(r.status);
      promedios = Object.fromEntries((await r.json()).map((f) => [f.marca, { promedio: Number(f.promedio), cantidad: Number(f.cantidad) }]));
    } catch (e) { console.warn("[Percha] No se pudieron leer las valoraciones:", e); }
  }
  async function votar(slug, estrellas) {
    if (misVotos[slug]) return false;
    misVotos[slug] = estrellas;
    store.set("percha_votos", misVotos);
    const p = promedios[slug] || { promedio: 0, cantidad: 0 };
    promedios[slug] = { promedio: (p.promedio * p.cantidad + estrellas) / (p.cantidad + 1), cantidad: p.cantidad + 1 };
    evento("valoracion", { marca: MARCA[slug]?.nombre || slug, estrellas });
    if (SB) {
      try { await fetch(SB + "/rest/v1/valoraciones", { method: "POST", headers: { ...sbHeaders(), Prefer: "return=minimal" }, body: JSON.stringify({ marca: slug, estrellas }) }); }
      catch (e) { console.warn("[Percha] No se pudo guardar la valoración:", e); }
    }
    return true;
  }

  /* ---------- Datos ---------- */
  let DATA = { marcas: [], estilos: {}, prendas: {} };
  let PRODS = [];
  let MARCA = {};
  let actualizado = null;

  const estado = { q: "", cats: new Set(), talles: new Set(), marcas: new Set(), para: "", estilos: new Set(), min: "", max: "", ofertas: false, nuevos: false, orden: "mix" };
  const DIAS_NUEVO = 7;
  let INICIO = {}, DROPS = [];
  let mostrar = POR_PAGINA;

  /* ---------- URL <-> estado ---------- */
  function leerURL() {
    const p = new URLSearchParams(location.search);
    const lista = (k) => (p.get(k) || "").split(",").map((x) => x.trim()).filter(Boolean);
    estado.q = p.get("q") || "";
    estado.cats = new Set(lista("prenda").filter((c) => DATA.prendas[c]));
    estado.talles = new Set(lista("talle"));
    estado.marcas = new Set(lista("marca").filter((m) => MARCA[m]));
    estado.para = ["mujer", "hombre"].includes(p.get("para")) ? p.get("para") : "";
    estado.estilos = new Set(lista("estilo").filter((e) => DATA.estilos[e]));
    estado.min = /^\d+$/.test(p.get("min") || "") ? p.get("min") : "";
    estado.max = /^\d+$/.test(p.get("max") || "") ? p.get("max") : "";
    estado.ofertas = p.get("ofertas") === "1";
    estado.nuevos = p.get("nuevos") === "1";
    estado.orden = ["mix", "precio-asc", "precio-desc", "descuento", "nuevos"].includes(p.get("orden")) ? p.get("orden") : "mix";
  }
  function escribirURL() {
    const p = new URLSearchParams();
    if (estado.q) p.set("q", estado.q);
    if (estado.cats.size) p.set("prenda", [...estado.cats].join(","));
    if (estado.talles.size) p.set("talle", [...estado.talles].join(","));
    if (estado.marcas.size) p.set("marca", [...estado.marcas].join(","));
    if (estado.para) p.set("para", estado.para);
    if (estado.estilos.size) p.set("estilo", [...estado.estilos].join(","));
    if (estado.min) p.set("min", estado.min);
    if (estado.max) p.set("max", estado.max);
    if (estado.ofertas) p.set("ofertas", "1");
    if (estado.nuevos) p.set("nuevos", "1");
    if (estado.orden !== "mix") p.set("orden", estado.orden);
    const qs = p.toString().replace(/%2C/g, ",");
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
  }

  /* ---------- Filtrado con conteos (facetas) ---------- */
  function pasa(p, sin) {
    const m = MARCA[p.m];
    if (sin !== "cats" && estado.cats.size && !estado.cats.has(p.c)) return false;
    if (sin !== "talles" && estado.talles.size && !p._tt.some((t) => estado.talles.has(t))) return false;
    if (sin !== "marcas" && estado.marcas.size && !estado.marcas.has(p.m)) return false;
    if (sin !== "para" && estado.para && p._g !== estado.para && p._g !== "unisex") return false;
    if (sin !== "estilos" && estado.estilos.size && !estado.estilos.has(m.estilo)) return false;
    if (sin !== "ofertas" && estado.ofertas && !p.a) return false;
    if (sin !== "nuevos" && estado.nuevos && !p._nuevo) return false;
    if (sin !== "precio") {
      if (estado.min && p.p < +estado.min) return false;
      if (estado.max && p.p > +estado.max) return false;
    }
    if (estado.q) {
      const toks = norm(estado.q).split(/\s+/).filter(Boolean);
      if (!toks.every((t) => p._txt.includes(t))) return false;
    }
    return true;
  }
  function contar(campo, clave) {
    const c = {};
    for (const p of PRODS) {
      if (!pasa(p, campo)) continue;
      const vals = clave(p);
      for (const v of Array.isArray(vals) ? vals : [vals]) c[v] = (c[v] || 0) + 1;
    }
    return c;
  }

  function ordenar(lista) {
    if (estado.orden === "precio-asc") return lista.sort((a, b) => a.p - b.p);
    if (estado.orden === "precio-desc") return lista.sort((a, b) => b.p - a.p);
    if (estado.orden === "nuevos") return lista.sort((a, b) => (b.f || "").localeCompare(a.f || "") || (b._nuevo - a._nuevo));
    if (estado.orden === "descuento") return lista.sort((a, b) => (b._off || 0) - (a._off || 0) || a.p - b.p);
    // "Destacadas": intercala marcas (una prenda de cada una, en el orden de marcas.json) para que no salga todo de la misma
    const porMarca = new Map(DATA.marcas.map((m) => [m.slug, []]));
    lista.forEach((p) => porMarca.get(p.m)?.push(p));
    const colas = [...porMarca.values()].filter((x) => x.length);
    const out = [];
    for (let i = 0; out.length < lista.length; i++) for (const c of colas) if (c[i]) out.push(c[i]);
    return out;
  }

  /* ---------- Render ---------- */
  const ICON_ARROW = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M3 11 11 3M5 3h6v6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  const ICON_STAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 2.8 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z"/></svg>';
  const ICON_IG = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.3" cy="6.7" r="1.2" fill="currentColor"/></svg>';

  const ordenTalle = (a, b) => {
    const ia = ORDEN_TALLES.indexOf(a), ib = ORDEN_TALLES.indexOf(b);
    if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    return (parseFloat(a) || 0) - (parseFloat(b) || 0) || a.localeCompare(b);
  };

  function prodHTML(p, i) {
    const m = MARCA[p.m];
    const talles = [...p.t].sort(ordenTalle).map((t) => `<span${t.split("/").some((x) => estado.talles.has(x)) ? ' class="si"' : ""}>${esc(t)}</span>`).join("");
    return `<a class="prod" href="${esc(p.u)}" target="_blank" rel="noopener" data-id="${esc(p.id)}" style="animation-delay:${(i % POR_PAGINA) * 12}ms">
      <div class="prod__img">
        ${p.i ? `<img src="${esc(p.i)}" alt="${esc(p.n)}" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}
        ${p._off ? `<span class="prod__off">-${p._off}%</span>` : ""}
        ${p._nuevo ? `<span class="prod__nuevo">Nuevo</span>` : ""}
        <span class="prod__ir"><span>Ver en ${esc(m.nombre)}</span>${ICON_ARROW}</span>
      </div>
      <div class="prod__body">
        <span class="prod__marca">${esc(m.nombre)}</span>
        <h3 class="prod__n">${esc(p.n)}</h3>
        <div class="prod__p"><b>${pesos(p.p)}</b>${p.a ? `<s>${pesos(p.a)}</s>` : ""}</div>
        ${talles ? `<div class="prod__t" aria-label="Talles con stock">${talles}</div>` : ""}
      </div>
    </a>`;
  }

  function filtrosHTML() {
    const cCats = contar("cats", (p) => p.c);
    const cTalles = contar("talles", (p) => p._tt);
    const cMarcas = contar("marcas", (p) => p.m);
    const cPara = contar("para", (p) => p._g);
    const cEst = contar("estilos", (p) => MARCA[p.m].estilo);
    const cOf = contar("ofertas", (p) => (p.a ? "si" : "no"));
    const cNu = contar("nuevos", (p) => (p._nuevo ? "si" : "no"));

    const opc = (grupo, valor, texto, n, marcado, tipo = "checkbox") =>
      `<label class="fopc${n ? "" : " cero"}"><input type="${tipo}" name="${grupo}" value="${esc(valor)}"${marcado ? " checked" : ""}><span>${esc(texto)}</span><small>${n || 0}</small></label>`;

    const cats = Object.entries(DATA.prendas).map(([k, v]) => opc("cats", k, v, cCats[k], estado.cats.has(k))).join("");

    const todos = Object.keys(cTalles).concat([...estado.talles]).filter((v, i, a) => a.indexOf(v) === i);
    const letras = todos.filter((t) => ORDEN_TALLES.includes(t)).sort(ordenTalle);
    const numeros = todos.filter((t) => !ORDEN_TALLES.includes(t)).sort(ordenTalle);
    const bt = (t) => `<button type="button" class="talle" data-talle="${esc(t)}" aria-pressed="${estado.talles.has(t)}" title="${cTalles[t] || 0} prendas"${!cTalles[t] && !estado.talles.has(t) ? " disabled" : ""}>${esc(t)}</button>`;
    const talles = letras.map(bt).join("") + (numeros.length ? `<p class="talles__sub">Numéricos (jeans y otros)</p>` + numeros.map(bt).join("") : "");

    const marcasOrd = DATA.marcas.filter((m) => PRODS.some((p) => p.m === m.slug)).sort((a, b) => (cMarcas[b.slug] || 0) - (cMarcas[a.slug] || 0) || a.nombre.localeCompare(b.nombre));
    const abierto = filtrosHTML.marcasAbiertas || estado.marcas.size > 0;
    const visibles = abierto ? marcasOrd : marcasOrd.slice(0, 7);
    const marcas = visibles.map((m) => opc("marcas", m.slug, m.nombre, cMarcas[m.slug], estado.marcas.has(m.slug))).join("") +
      (!abierto && marcasOrd.length > 7 ? `<button type="button" class="mas-opc" id="mas-marcas">Ver las ${marcasOrd.length} marcas</button>` : "");

    const para = opc("para", "", "Todos", (cPara.mujer || 0) + (cPara.hombre || 0) + (cPara.unisex || 0), !estado.para, "radio") +
      opc("para", "mujer", "Mujer", (cPara.mujer || 0) + (cPara.unisex || 0), estado.para === "mujer", "radio") +
      opc("para", "hombre", "Hombre", (cPara.hombre || 0) + (cPara.unisex || 0), estado.para === "hombre", "radio");

    const estilos = Object.entries(DATA.estilos).map(([k, v]) => opc("estilos", k, v.nombre, cEst[k], estado.estilos.has(k))).join("");

    return `
      <div class="fgrupo"><label class="switch">Solo ofertas <small>(${cOf.si || 0})</small><input type="checkbox" id="f-ofertas"${estado.ofertas ? " checked" : ""}></label>
      <label class="switch" style="margin-top:10px">Recién llegados <small>(${cNu.si || 0})</small><input type="checkbox" id="f-nuevos"${estado.nuevos ? " checked" : ""}></label></div>
      <div class="fgrupo"><h3>Talle con stock</h3><div class="talles">${talles || "<small>—</small>"}</div></div>
      <div class="fgrupo"><h3>Prenda</h3>${cats}</div>
      <div class="fgrupo"><h3>Precio</h3><div class="precio"><input type="number" inputmode="numeric" min="0" step="1000" id="f-min" placeholder="Mínimo" value="${esc(estado.min)}" aria-label="Precio mínimo"><span>–</span><input type="number" inputmode="numeric" min="0" step="1000" id="f-max" placeholder="Máximo" value="${esc(estado.max)}" aria-label="Precio máximo"></div></div>
      <div class="fgrupo"><h3>Marca</h3>${marcas}</div>
      <div class="fgrupo"><h3>Para</h3>${para}</div>
      <div class="fgrupo"><h3>Estilo</h3>${estilos}</div>`;
  }

  function activosHTML() {
    const ch = (tipo, valor, texto) => `<button type="button" class="chipx" data-quitar="${tipo}" data-valor="${esc(valor)}" aria-label="Quitar filtro ${esc(texto)}">${esc(texto)}</button>`;
    const out = [];
    if (estado.q) out.push(ch("q", "", `“${estado.q}”`));
    estado.cats.forEach((c) => out.push(ch("cats", c, DATA.prendas[c])));
    estado.talles.forEach((t) => out.push(ch("talles", t, "Talle " + t)));
    estado.marcas.forEach((m) => out.push(ch("marcas", m, MARCA[m].nombre)));
    if (estado.para) out.push(ch("para", "", estado.para === "mujer" ? "Mujer" : "Hombre"));
    estado.estilos.forEach((e) => out.push(ch("estilos", e, DATA.estilos[e].nombre)));
    if (estado.min || estado.max) out.push(ch("precio", "", `${estado.min ? pesos(estado.min) : "$0"} – ${estado.max ? pesos(estado.max) : "más"}`));
    if (estado.ofertas) out.push(ch("ofertas", "", "Ofertas"));
    if (estado.nuevos) out.push(ch("nuevos", "", "Recién llegados"));
    return out;
  }

  function render({ filtros = true, reset = true } = {}) {
    if (reset) mostrar = POR_PAGINA;
    // Con "Mujer" u "Hombre": primero lo que es de ese lado y después, separado, lo unisex
    let lista, corte = -1;
    if (estado.para) {
      const todos = PRODS.filter((p) => pasa(p));
      const propios = ordenar(todos.filter((p) => p._g === estado.para));
      const unisex = ordenar(todos.filter((p) => p._g !== estado.para));
      lista = propios.concat(unisex);
      if (propios.length && unisex.length) corte = propios.length;
    } else lista = ordenar(PRODS.filter((p) => pasa(p)));
    const tarjetas = lista.slice(0, mostrar).map(prodHTML);
    if (corte >= 0 && corte < tarjetas.length) tarjetas.splice(corte, 0, `<div class="grid__sep"><b>También unisex</b><span>De marcas unisex, sirven para cualquiera.</span></div>`);
    $("#grid").innerHTML = tarjetas.join("");
    $("#vacio").hidden = lista.length > 0;
    $("#ver-mas").hidden = lista.length <= mostrar;
    $("#ver-mas").textContent = `Ver más prendas (${lista.length - mostrar} más)`;
    $("#contador").textContent = `${lista.length.toLocaleString("es-AR")} ${lista.length === 1 ? "prenda" : "prendas"}`;
    const act = activosHTML();
    $("#activos").innerHTML = act.join("");
    const nf = act.filter((x) => !x.includes('data-quitar="q"')).length;
    $("#n-filtros").hidden = !nf;
    $("#n-filtros").textContent = nf;
    $("#ver-resultados").textContent = `Ver ${lista.length.toLocaleString("es-AR")} prendas`;
    $("#orden").value = estado.orden;
    if ($("#q").value !== estado.q && document.activeElement !== $("#q")) $("#q").value = estado.q;
    const cCats = contar("cats", (p) => p.c);
    $$("#cats .cat").forEach((b) => {
      const k = b.dataset.cat;
      b.setAttribute("aria-pressed", String(estado.cats.size === 1 && estado.cats.has(k)));
      if (k) b.querySelector("small").textContent = cCats[k] || 0;
    });
    if (filtros) {
      const body = $("#filtros-body"), sc = body.scrollTop, foco = document.activeElement?.id;
      body.innerHTML = filtrosHTML();
      body.scrollTop = sc;
      if (foco && (foco === "f-min" || foco === "f-max")) $("#" + foco)?.focus();
    }
    const buscando = !!(estado.q || estado.cats.size || estado.talles.size || estado.marcas.size || estado.para || estado.estilos.size || estado.min || estado.max || estado.ofertas || estado.nuevos);
    const antes = document.body.classList.contains("buscando");
    document.body.classList.toggle("buscando", buscando);
    if (buscando !== antes) scrollTo({ top: 0, behavior: "auto" });
    $("#res-t").textContent = !buscando ? "Todas las prendas"
      : estado.q ? `“${estado.q}”`
      : estado.ofertas ? "Ofertas"
      : estado.nuevos ? "Recién llegados"
      : estado.marcas.size === 1 ? MARCA[[...estado.marcas][0]].nombre
      : estado.cats.size === 1 ? DATA.prendas[[...estado.cats][0]]
      : estado.estilos.size === 1 ? DATA.estilos[[...estado.estilos][0]].nombre
      : estado.para ? (estado.para === "mujer" ? "Mujer" : "Hombre")
      : "Resultados";
    escribirURL();
  }

  /* ---------- Marcas ---------- */
  function starsHTML(m) {
    const p = promedios[m.slug], voto = misVotos[m.slug], llenas = voto || Math.round(p?.promedio || 0);
    let btns = "";
    for (let i = 1; i <= 5; i++) btns += `<button type="button" class="star${i <= llenas ? " on" : ""}" data-v="${i}" aria-label="Darle ${i} ${i === 1 ? "estrella" : "estrellas"} a ${esc(m.nombre)}"${voto ? " disabled" : ""}>${ICON_STAR}</button>`;
    const txt = p && p.cantidad ? `${p.promedio.toFixed(1).replace(".", ",")} · ${p.cantidad} ${p.cantidad === 1 ? "voto" : "votos"}` : voto ? "¡Gracias!" : "Sin votos";
    return `<div class="stars" data-slug="${esc(m.slug)}"><div class="stars__btns${voto ? " votado" : ""}" role="group" aria-label="Valorar ${esc(m.nombre)}">${btns}</div><span class="stars__txt">${txt}</span></div>`;
  }
  function marcasHTML() {
    const n = {};
    PRODS.forEach((p) => (n[p.m] = (n[p.m] || 0) + 1));
    $("#marcas-n").textContent = `${DATA.marcas.length} marcas`;
    $("#mgrid").innerHTML = DATA.marcas.map((m) => {
      const est = DATA.estilos[m.estilo] || { nombre: m.estilo, color: "#141414", tinta: "#fff" };
      const publico = { mujer: "Mujer", hombre: "Hombre", unisex: "Unisex" }[m.publico] || m.publico;
      return `<article class="mcard">
        <div class="mcard__top">
          <div class="mono" style="background:${esc(est.color)};color:${esc(est.tinta)}" aria-hidden="true">${esc(m.nombre.trim().charAt(0))}</div>
          <div><h3 class="mcard__name">${esc(m.nombre)}</h3>
          <div class="mcard__meta"><span class="tag">${esc(est.nombre)}</span>${m.publico === m.estilo ? "" : `<span class="tag">${esc(publico)}</span>`}</div></div>
        </div>
        <p class="mcard__desc">${esc(m.descripcion)}</p>
        <div class="mcard__foot">${starsHTML(m)}
          <div class="mcard__acc">
            ${m.instagram ? `<a class="ig" href="https://www.instagram.com/${encodeURIComponent(m.instagram)}/" target="_blank" rel="noopener" aria-label="Instagram de ${esc(m.nombre)}" data-ig="${esc(m.slug)}">${ICON_IG}</a>` : ""}
            ${n[m.slug] ? `<button type="button" class="btn" data-ver-marca="${esc(m.slug)}">Ver ${n[m.slug]} prendas</button>` : m.tienda ? `<a class="btn" href="${esc(m.tienda)}" target="_blank" rel="noopener" data-tienda="${esc(m.slug)}">Ir a la tienda ${ICON_ARROW}</a>` : ""}
          </div>
        </div>
      </article>`;
    }).join("");
  }

  /* ---------- Filtros en celular (panel lateral) ---------- */
  function abrirFiltros(si) {
    $("#filtros").classList.toggle("abierto", si);
    $("#velo").hidden = !si;
    document.body.classList.toggle("bloqueado", si);
    if (si) $("#cerrar-filtros").focus(); else $("#abrir-filtros").focus({ preventScroll: true });
  }
  const irAResultados = () => {
    const r = $("#resultados").getBoundingClientRect().top;
    if (r < 0 || r > innerHeight * 0.6) $("#resultados").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  };
  const limpiarSinRender = () => Object.assign(estado, { q: "", cats: new Set(), talles: new Set(), marcas: new Set(), para: "", estilos: new Set(), min: "", max: "", ofertas: false, nuevos: false });

  /* ---------- Eventos ---------- */
  function conectar() {
    $("#cats").innerHTML = Object.entries(DATA.prendas).map(([k, v]) => `<button type="button" class="cat" data-cat="${esc(k)}">${icono(k)}<span>${esc(v)}</span><small></small></button>`).join("");
    $("#cats").addEventListener("click", (e) => {
      const b = e.target.closest(".cat"); if (!b) return;
      const k = b.dataset.cat;
      estado.cats = k && !(estado.cats.size === 1 && estado.cats.has(k)) ? new Set([k]) : new Set();
      if (k) evento("filtro_prenda", { prenda: DATA.prendas[k] });
      render(); irAResultados();
    });

    let tq;
    $("#q").addEventListener("input", (e) => {
      clearTimeout(tq);
      tq = setTimeout(() => {
        estado.q = e.target.value.trim(); render();
        if (estado.q.length > 1) evento("search", { search_term: estado.q });
      }, 180);
    });
    $("#q").addEventListener("keydown", (e) => { if (e.key === "Enter") { e.preventDefault(); irAResultados(); e.target.blur(); } });

    const body = $("#filtros-body");
    body.addEventListener("change", (e) => {
      const t = e.target;
      if (t.name === "cats" || t.name === "marcas" || t.name === "estilos") {
        const set = estado[t.name];
        t.checked ? set.add(t.value) : set.delete(t.value);
        if (t.name === "marcas" && t.checked) evento("filtro_marca", { marca: MARCA[t.value].nombre });
      } else if (t.name === "para") estado.para = t.value;
      else if (t.id === "f-ofertas") estado.ofertas = t.checked;
      else if (t.id === "f-nuevos") estado.nuevos = t.checked;
      else if (t.id === "f-min" || t.id === "f-max") {
        const v = Math.max(0, Math.round(+t.value || 0));
        estado[t.id === "f-min" ? "min" : "max"] = v ? String(v) : "";
      } else return;
      render();
    });
    body.addEventListener("click", (e) => {
      const tb = e.target.closest(".talle");
      if (tb) {
        const t = tb.dataset.talle;
        estado.talles.has(t) ? estado.talles.delete(t) : estado.talles.add(t);
        if (estado.talles.has(t)) evento("filtro_talle", { talle: t });
        render(); return;
      }
      if (e.target.id === "mas-marcas") { filtrosHTML.marcasAbiertas = true; render({ reset: false }); }
    });

    $("#activos").addEventListener("click", (e) => {
      const b = e.target.closest("[data-quitar]"); if (!b) return;
      const { quitar: k, valor: v } = b.dataset;
      if (k === "q") { estado.q = ""; $("#q").value = ""; }
      else if (k === "para") estado.para = "";
      else if (k === "precio") { estado.min = ""; estado.max = ""; }
      else if (k === "ofertas") estado.ofertas = false;
      else if (k === "nuevos") estado.nuevos = false;
      else estado[k].delete(v);
      render();
    });
    const limpiar = () => { limpiarSinRender(); $("#q").value = ""; render(); };
    $("#limpiar").addEventListener("click", limpiar);
    $("#vacio-limpiar").addEventListener("click", limpiar);
    $("#orden").addEventListener("change", (e) => { estado.orden = e.target.value; render({ filtros: false }); });
    $("#ver-mas").addEventListener("click", () => { mostrar += POR_PAGINA; render({ filtros: false, reset: false }); });

    $("#abrir-filtros").addEventListener("click", () => abrirFiltros(true));
    $("#cerrar-filtros").addEventListener("click", () => abrirFiltros(false));
    $("#ver-resultados").addEventListener("click", () => { abrirFiltros(false); irAResultados(); });
    $("#velo").addEventListener("click", () => abrirFiltros(false));
    document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#filtros").classList.contains("abierto")) abrirFiltros(false); });

    $("#ver-nuevos").addEventListener("click", verNuevos);
    $("#drops-grid").addEventListener("click", (e) => {
      if (e.target.closest("#card-nuevos")) { verNuevos(); return; }
      const d = e.target.closest("[data-drop]");
      if (d) evento("click_drop", { marca: MARCA[d.dataset.drop].nombre, link_url: d.href, outbound: true });
    });
    $$("[data-ir='ofertas']").forEach((el) => el.addEventListener("click", (e) => { e.preventDefault(); accion("ofertas"); }));
    // portada: mosaico, cinta de marcas y marcas destacadas
    document.addEventListener("click", (e) => {
      const t = e.target.closest("[data-accion]");
      if (t) { e.preventDefault(); accion(t.dataset.accion); }
    });
    $("#fila-ofertas").addEventListener("click", (e) => {
      const a = e.target.closest(".prod"); if (!a) return;
      const p = PRODS.find((x) => x.id === a.dataset.id); if (!p) return;
      evento("click_tienda", { marca: MARCA[p.m].nombre, producto: p.n, prenda: DATA.prendas[p.c] || p.c, precio: p.p, link_url: p.u, outbound: true });
    });

    // Clic en una prenda -> evento con marca y producto
    $("#grid").addEventListener("click", (e) => {
      const a = e.target.closest(".prod"); if (!a) return;
      const p = PRODS.find((x) => x.id === a.dataset.id); if (!p) return;
      evento("click_tienda", { marca: MARCA[p.m].nombre, producto: p.n, prenda: DATA.prendas[p.c] || p.c, precio: p.p, link_url: p.u, outbound: true });
    });

    // Marcas: ver prendas, Instagram, tienda, estrellas
    $("#mgrid").addEventListener("click", async (e) => {
      const vm = e.target.closest("[data-ver-marca]");
      if (vm) { limpiarSinRender(); $("#q").value = ""; estado.marcas = new Set([vm.dataset.verMarca]); render(); $("#resultados").scrollIntoView(); return; }
      const ig = e.target.closest("[data-ig]");
      if (ig) { evento("click_instagram", { marca: MARCA[ig.dataset.ig].nombre }); return; }
      const ti = e.target.closest("[data-tienda]");
      if (ti) { evento("click_tienda", { marca: MARCA[ti.dataset.tienda].nombre, producto: "(tienda)", link_url: ti.href, outbound: true }); return; }
      const s = e.target.closest(".star");
      if (s && !s.disabled) {
        const box = s.closest(".stars"), slug = box.dataset.slug;
        if (await votar(slug, Number(s.dataset.v))) {
          box.outerHTML = starsHTML(MARCA[slug]);
          const t = $(`.stars[data-slug="${CSS.escape(slug)}"] .stars__txt`);
          if (t) t.textContent = "¡Gracias por votar!";
        }
      }
    });
  }

  /* ---------- Portada (estilo HardGamers) ---------- */
  const ICONOS = {
    camperas: '<path d="M18 6h12l3 3 7 4 2 9-5 2v18H11V24l-5-2 2-9 7-4z M24 6v36 M18 6l6 6 6-6 M17 30h4 M27 30h4"/>',
    buzos: '<path d="M16 9c2-3 5-4 8-4s6 1 8 4l8 5 3 12-5 2-2-6v20H12V22l-2 6-5-2 3-12z M18 9c1 5 3 8 6 8s5-3 6-8 M20 31h8v6h-8z"/>',
    remeras: '<path d="M18 7l-11 6 3 8 5-2v22h18V19l5 2 3-8-11-6c-1 3-3 5-6 5s-5-2-6-5z"/>',
    camisas: '<path d="M18 7l-10 5 1 12 5-1v19h20V23l5 1 1-12-10-5 M18 7l6 7 6-7 M24 14v28 M22 20h4 M22 27h4 M22 34h4 M18 7l-2 8 8-1 M30 7l2 8-8-1"/>',
    pantalones: '<path d="M14 6h20l3 36h-9l-4-24-4 24h-9z M14 11h20 M24 6v12"/>',
    shorts: '<path d="M12 12h24l3 20-11 3-4-12-4 12-11-3z M12 17h24 M24 12v11"/>',
    tops: '<path d="M18 6v7c0 2-4 4-4 9v20h20V22c0-5-4-7-4-9V6 M18 13c2 3 10 3 12 0"/>',
    vestidos: '<path d="M19 5v8l-3 6 4 4-9 19h26l-9-19 4-4-3-6V5 M19 13h10 M20 23h8"/>',
    accesorios: '<path d="M10 28c0-9 6-16 14-16s14 7 14 16 M6 30c0-1 1-2 2-2h32c3 0 4 2 4 3s-1 3-4 3H8c-1 0-2-1-2-2z M24 12v-3"/>'
  };
  const icono = (k) => `<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICONOS[k] || ""}</svg>`;
  // elección "al azar" pero fija durante el día (cambia cada día)
  const semilla = Number(new Date().toISOString().slice(0, 10).replace(/-/g, ""));
  const elegir = (lista, n = 0) => lista.length ? lista[(semilla * 31 + n * 17) % lista.length] : null;
  const conFoto = (f) => PRODS.filter((p) => p.i && f(p));

  function homeHTML() {
    const nMarcas = new Set(PRODS.map((p) => p.m)).size;
    const destacada = DATA.marcas.find((m) => m.destacada && PRODS.some((p) => p.m === m.slug)) || DATA.marcas[0];
    const maxOff = Math.max(0, ...PRODS.map((p) => p._off || 0));
    const fotoMain = elegir(conFoto((p) => MARCA[p.m].estilo === "premium" || p.c === "buzos"), 1);
    const fotoOf = elegir(conFoto((p) => p._off >= 20 && p.c !== "accesorios"), 2);
    const fotoDest = elegir(conFoto((p) => p.m === destacada.slug && p.c !== "accesorios"), 3);
    const fotoMujer = elegir(conFoto((p) => MARCA[p.m].estilo === "mujer" && p.c !== "accesorios"), 4);
    const fotoAcc = elegir(conFoto((p) => p.c === "accesorios"), 5);
    const fotoStreet = elegir(conFoto((p) => MARCA[p.m].estilo === "streetwear" && p.m !== destacada.slug && p.c !== "accesorios"), 6);
    const bg = (p) => (p ? `<img class="tile__bg" src="${esc(p.i)}" alt="" loading="eager" referrerpolicy="no-referrer" onerror="this.remove()">` : "");
    const tile = (cls, accion, p, k, t, sub, btn, extra = "") =>
      `<button type="button" class="tile ${cls}" data-accion="${esc(accion)}">${bg(p)}${extra}<p class="tile__k">${esc(k)}</p><h2 class="tile__t">${esc(t)}</h2>${sub ? `<p class="tile__sub">${esc(sub)}</p>` : ""}<span class="tile__btn">${esc(btn)}</span></button>`;
    $("#bento").innerHTML = `
      <div class="tile tile--main">${bg(fotoMain)}
        <div class="tile__txt">
          <p class="tile__logo">PERCHA</p>
          <h1 class="tile__h1">El buscador de ropa argentina</h1>
          <p class="tile__p">${PRODS.length.toLocaleString("es-AR")} prendas en stock de ${nMarcas} marcas. Buscá la prenda y tu talle en todas las tiendas a la vez, y comprá directo en la oficial.</p>
        </div>
      </div>
      ${tile("tile--a", "ofertas", fotoOf, "Ofertas", maxOff ? `Hasta ${maxOff}% OFF` : "Ofertas", "Precios rebajados en todas las marcas", "Ver ofertas", maxOff ? `<span class="tile__off">-${maxOff}%</span>` : "")}
      ${tile("tile--alto", "marca:" + destacada.slug, fotoDest, "Marca destacada", destacada.nombre, destacada.descripcion.split(".")[0] + ".", "Ver sus prendas")}
      ${tile("tile--b", "para:mujer", fotoMujer, "Mujer", "Ropa para salir", "Vestidos, tops, bodys y denim", "Explorar")}
      ${tile("tile--c", "cat:accesorios", fotoAcc, "Accesorios", "Cadenas, cintos y más", "Lo que termina el look", "Explorar")}
      ${tile("tile--d", "estilo:streetwear", fotoStreet, "Streetwear", "Drops y hoodies", "Lo más buscado del under", "Explorar")}`;

    const nombres = DATA.marcas.filter((m) => PRODS.some((p) => p.m === m.slug)).map((m) => `<button type="button" data-accion="marca:${esc(m.slug)}" tabindex="-1">${esc(m.nombre)}</button>`).join("");
    $("#cinta").innerHTML = nombres + nombres;

    // Ofertas: las de mayor descuento, máximo 2 por marca para que haya variedad
    const porMarca = {};
    const ofertas = PRODS.filter((p) => p._off && p.i && p.c !== "accesorios").sort((a, b) => b._off - a._off)
      .filter((p) => (porMarca[p.m] = (porMarca[p.m] || 0) + 1) <= 2).slice(0, 8);
    $("#fila-ofertas").innerHTML = ofertas.map(prodHTML).join("");
    $("#fila-ofertas").closest(".fila").hidden = !ofertas.length;

    // Marcas destacadas (las 3 primeras destacadas con prendas)
    const dest = DATA.marcas.filter((m) => m.destacada && PRODS.some((p) => p.m === m.slug)).slice(0, 3);
    const n = {};
    PRODS.forEach((p) => (n[p.m] = (n[p.m] || 0) + 1));
    $("#destacadas").innerHTML = dest.map((m, i) => {
      const f = elegir(conFoto((p) => p.m === m.slug && p.c !== "accesorios"), 10 + i);
      return `<button type="button" class="dcard" data-accion="marca:${esc(m.slug)}">${f ? `<img src="${esc(f.i)}" alt="" loading="lazy" referrerpolicy="no-referrer" onerror="this.remove()">` : ""}
        <span class="dcard__k">Tienda oficial</span>
        <span class="dcard__f"><span><span class="dcard__n">${esc(m.nombre)}</span><span class="dcard__c">${n[m.slug]} prendas en stock</span></span>
        <span class="dcard__arrow">${ICON_ARROW}</span></span>
      </button>`;
    }).join("");
  }

  // Acciones de la portada: data-accion="ofertas" | "marca:slug" | "para:mujer" | "cat:x" | "estilo:x"
  function accion(a) {
    limpiarSinRender(); $("#q").value = "";
    const [tipo, valor] = a.split(":");
    if (tipo === "ofertas") { estado.ofertas = true; estado.orden = "descuento"; }
    else if (tipo === "marca") estado.marcas = new Set([valor]);
    else if (tipo === "para") estado.para = valor;
    else if (tipo === "cat") estado.cats = new Set([valor]);
    else if (tipo === "estilo") estado.estilos = new Set([valor]);
    evento("click_portada", { destino: a });
    render();
  }

  /* ---------- Drops ---------- */
  // "2027-01-10T19:00" se toma como hora de Argentina (UTC-3)
  const fechaDrop = (s) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(s) ? s : s + (s.length <= 10 ? "T00:00" : "") + "-03:00");
  function dropsHTML() {
    const ahora = Date.now();
    const lista = DROPS.filter((d) => MARCA[d.marca] && d.fecha && !isNaN(fechaDrop(d.fecha)) && fechaDrop(d.fecha) > ahora - 3 * 864e5)
      .sort((a, b) => fechaDrop(a.fecha) - fechaDrop(b.fecha));
    const nNuevos = PRODS.filter((p) => p._nuevo).length;
    const cards = lista.map((d) => {
      const m = MARCA[d.marca], est = DATA.estilos[m.estilo] || {}, f = fechaDrop(d.fecha);
      const fechaTxt = f.toLocaleString("es-AR", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" });
      return `<a class="drop" href="${esc(d.link || m.tienda)}" target="_blank" rel="noopener" data-drop="${esc(m.slug)}">
        <div class="drop__img${d.imagen ? "" : " drop__img--sin"}"${d.imagen ? ` style="background-image:url('${esc(d.imagen)}')"` : ""}><div class="mono" style="background:${esc(est.color)};color:${esc(est.tinta)}" aria-hidden="true">${esc(m.nombre.charAt(0))}</div></div>
        <div class="drop__body">
          <span class="drop__marca">${esc(m.nombre)}</span>
          <h3 class="drop__n">${esc(d.nombre || "Nuevo drop")}</h3>
          ${d.descripcion ? `<p class="drop__d">${esc(d.descripcion)}</p>` : ""}
          <span class="drop__fecha">${esc(fechaTxt)} hs</span>
          <div class="drop__cuenta" data-fecha="${f.getTime()}" aria-live="off"></div>
        </div>
      </a>`;
    });
    if (nNuevos) cards.push(`<button type="button" class="drop drop--nuevos" id="card-nuevos"><b>${nNuevos}</b><span>prendas nuevas en los últimos ${DIAS_NUEVO} días</span><span class="link" style="color:inherit">Ver recién llegados →</span></button>`);
    $("#drops-grid").innerHTML = cards.join("");
    $("#drops-p").textContent = lista.length
      ? `${lista.length} ${lista.length === 1 ? "drop anunciado" : "drops anunciados"}. Activá el recordatorio en el Instagram de la marca para no perdértelo.`
      : "Todavía no hay drops anunciados. Mientras tanto, mirá lo que acaba de entrar a las tiendas.";
    $("#ver-nuevos").hidden = !nNuevos;
    tic();
  }
  function tic() {
    $$(".drop__cuenta").forEach((el) => {
      const ms = +el.dataset.fecha - Date.now();
      if (ms <= 0) { if (!el.dataset.ya) { el.dataset.ya = 1; el.innerHTML = '<span class="drop__ya" style="background:var(--acc);color:#fff">¡Ya salió! Ver drop →</span>'; } return; }
      const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, mi = Math.floor(ms / 6e4) % 60, se = Math.floor(ms / 1e3) % 60;
      const pad = (n) => String(n).padStart(2, "0");
      el.innerHTML = (d ? `<span>${d}<small>d</small></span>` : "") + `<span>${pad(h)}<small>h</small></span><span>${pad(mi)}<small>m</small></span><span>${pad(se)}<small>s</small></span>`;
    });
  }
  const verNuevos = () => { limpiarSinRender(); $("#q").value = ""; estado.nuevos = true; estado.orden = "nuevos"; render(); $("#resultados").scrollIntoView(); };

  /* ---------- Formularios (respuestas a un Google Form, ver config.js) ---------- */
  function formulario(f, ok, nombreEvento) {
    const msg = $(".form__msg", f);
    const gf = (CFG.FORMS || {})[f.getAttribute("name")];
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!f.reportValidity()) return;
      const btn = $("button[type=submit]", f);
      if (f["no-completar"] && f["no-completar"].value) { f.reset(); msg.className = "form__msg ok"; msg.textContent = ok; return; }
      if (!gf || !gf.url) { msg.className = "form__msg err"; msg.textContent = "El formulario todavía no está conectado."; return; }
      btn.disabled = true; msg.className = "form__msg"; msg.textContent = "Enviando…";
      try {
        const datos = new URLSearchParams();
        for (const [campo, entry] of Object.entries(gf.campos)) {
          const v = campo === "_tipo" ? f.getAttribute("name") : (f[campo] && f[campo].value.trim());
          if (v) datos.append(entry, v);
        }
        await fetch(gf.url, { method: "POST", mode: "no-cors", body: datos });
        evento(nombreEvento, { marca: f.marca.value.trim() });
        f.reset(); msg.className = "form__msg ok"; msg.textContent = ok;
      } catch {
        msg.className = "form__msg err"; msg.textContent = "No se pudo enviar. Probá de nuevo en un rato.";
      } finally { btn.disabled = false; }
    });
  }

  function haceCuanto(iso) {
    const h = (Date.now() - new Date(iso)) / 36e5;
    if (!isFinite(h)) return "";
    if (h < 1) return "hace menos de una hora";
    if (h < 24) return `hace ${Math.round(h)} ${Math.round(h) === 1 ? "hora" : "horas"}`;
    const d = Math.round(h / 24);
    return `hace ${d} ${d === 1 ? "día" : "días"}`;
  }

  /* ---------- Inicio ---------- */
  async function init() {
    formulario($("#form"), "¡Gracias! La vamos a revisar.", "sugerencia_enviada");
    formulario($("#form-drop"), "¡Listo! Lo revisamos y lo publicamos.", "drop_avisado");
    try {
      const [rm, rp, rd] = await Promise.all([fetch("marcas.json", { cache: "no-cache" }), fetch("productos.json", { cache: "no-cache" }), fetch("drops.json", { cache: "no-cache" }).catch(() => null)]);
      try { DROPS = rd && rd.ok ? (await rd.json()).drops || [] : []; } catch { DROPS = []; }
      if (!rm.ok || !rp.ok) throw new Error(rm.status + "/" + rp.status);
      DATA = await rm.json();
      const prods = await rp.json();
      actualizado = prods.actualizado;
      INICIO = prods.inicio || {};
      const limite = new Date(Date.now() - DIAS_NUEVO * 864e5).toISOString().slice(0, 10);
      MARCA = Object.fromEntries(DATA.marcas.map((m) => [m.slug, m]));
      PRODS = prods.productos.filter((p) => MARCA[p.m] && DATA.prendas[p.c]).map((p) => ({
        ...p,
        _off: p.a ? Math.round((1 - p.p / p.a) * 100) : 0,
        _g: genero(p, MARCA[p.m]),
        _tt: [...new Set(p.t.flatMap((t) => t.split("/")))], // "M/L" cuenta como M y como L
        _nuevo: !!(p.f && p.f >= limite && p.f > (INICIO[p.m] || "")), // apareció en los últimos días (y no es el catálogo inicial)
        _txt: norm([p.n, MARCA[p.m].nombre, DATA.prendas[p.c], ALIAS[p.c] || "", DATA.estilos[MARCA[p.m].estilo]?.nombre || ""].join(" "))
      }));
    } catch (e) {
      console.error("[Percha] No se pudieron cargar los datos", e);
      $("#contador").textContent = "No se pudieron cargar las prendas";
      $("#grid").innerHTML = `<p class="vacio">${location.protocol === "file:" ? "Abrí la página con <b>ver-local.bat</b>: el navegador no deja leer los datos con doble clic." : "Probá recargar la página en un rato."}</p>`;
      return;
    }
    const nMarcas = new Set(PRODS.map((p) => p.m)).size;
    if ($("#intro-p")) $("#intro-p").textContent = `${PRODS.length.toLocaleString("es-AR")} prendas en stock de ${nMarcas} marcas argentinas. Elegí la prenda y tu talle: te mostramos lo que hay en todas las tiendas y comprás directo en la oficial.`;
    if (actualizado) $("#actualizado").textContent = `Precios y stock actualizados ${haceCuanto(actualizado)}`;
    leerURL();
    conectar();
    homeHTML();
    render();
    marcasHTML();
    dropsHTML();
    setInterval(tic, 1000);
    await cargarPromedios();
    if (SB) marcasHTML();
  }
  init();
})();
