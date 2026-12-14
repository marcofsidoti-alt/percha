// Servidor mínimo para ver la página en tu compu (http://localhost:8080). No hace falta instalar nada.
const http = require("http"), fs = require("fs"), path = require("path");
const raiz = path.join(__dirname, "sitio");
const tipos = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".xml": "application/xml", ".txt": "text/plain", ".png": "image/png", ".jpg": "image/jpeg", ".webp": "image/webp" };
const puerto = Number(process.env.PORT) || 8080;
http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split("?")[0]);
  if (p.endsWith("/")) p += "index.html";
  const f = path.normalize(path.join(raiz, p));
  if (!f.startsWith(raiz)) { res.writeHead(403); return res.end(); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404); return res.end("No encontrado"); }
    res.writeHead(200, { "Content-Type": tipos[path.extname(f)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(data);
  });
}).listen(puerto, () => console.log("Percha andando en http://localhost:" + puerto + "  (cerrá esta ventana para apagarla)"));
