/* ============================================================
   CONFIGURACIÓN DE PERCHA
   Completá estos datos siguiendo la GUIA-PASO-A-PASO.md.
   Mientras estén vacíos, la página funciona igual:
   - sin GA_ID no se cuentan visitas ni clics.
   - sin Supabase, las estrellas se guardan solo en tu navegador.
   ============================================================ */
window.PERCHA_CONFIG = {
  // Google Analytics 4: el "ID de medición", empieza con G- (ej: "G-AB12CD34EF")
  GA_ID: "G-5RV7TF4H2Q",

  // Formularios: las respuestas llegan al Google Form "Percha - sugerencias y drops"
  // (forms.google.com > pestaña Respuestas). Los números "entry." son los IDs de cada pregunta.
  FORMS: {
    sugerencias: {
      url: "https://docs.google.com/forms/d/e/1FAIpQLSeJ-rth_BkYe1AkZfnh5-bX317yCqWRkGDcph16i3Rh6sQ5jA/formResponse",
      campos: { _tipo: "entry.247251874", marca: "entry.815627342", link: "entry.1040394836", estilo: "entry.175174807", comentario: "entry.1867418735", email: "entry.201740407" }
    },
    drops: {
      url: "https://docs.google.com/forms/d/e/1FAIpQLSeJ-rth_BkYe1AkZfnh5-bX317yCqWRkGDcph16i3Rh6sQ5jA/formResponse",
      campos: { _tipo: "entry.247251874", marca: "entry.815627342", drop: "entry.1199395272", fecha: "entry.1851492679", link: "entry.1040394836", email: "entry.201740407" }
    }
  },

  // Supabase: Project Settings > API (o "Connect")
  SUPABASE_URL: "",       // ej: "https://abcdefgh.supabase.co"
  SUPABASE_ANON_KEY: ""   // la clave pública "anon" o "publishable". NUNCA la "service_role" ni la "secret".
};
