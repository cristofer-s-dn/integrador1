const express = require("express");
const helmet = require("helmet");
const fs = require("fs");
const path = require("path");
require("dotenv").config();

const { createCsrfToken, csrfProtection } = require("./middleware/csrf");
const categoriasRoutes = require("./routes/categorias.routes");
const productosRoutes = require("./routes/productos.routes");
const proveedoresRoutes = require("./routes/proveedores.routes");
const clientesRoutes = require("./routes/clientes.routes");
const movimientosRoutes = require("./routes/movimientos.routes");
const usuariosRoutes = require("./routes/usuarios.routes");
const syncRoutes = require("./routes/sync.routes");

const app = express();

// Cabeceras HTTP de seguridad (OWASP ZAP) aplicadas antes de rutas y estáticos
app.disable("x-powered-by");
app.use(
  helmet({
    xFrameOptions: { action: "sameorigin" },
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "https://cdn.jsdelivr.net"],
        fontSrc: ["'self'", "https://cdn.jsdelivr.net"],
        imgSrc: ["'self'", "data:"],
        connectSrc: ["'self'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        baseUri: ["'self'"],
      },
    },
  })
);

app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.get("/api/csrf-token", (req, res) => {
  res.set("Cache-Control", "no-store");
  res.json({ csrfToken: createCsrfToken(req, res) });
});

app.use(csrfProtection);

const frontendRoot = path.resolve(__dirname, "..", "..");

// Inject a session-bound token into every HTML form that submits with POST.
app.get(/\.html$/i, (req, res, next) => {
  let requestedPath;
  try {
    requestedPath = decodeURIComponent(req.path);
  } catch (err) {
    return res.status(400).type("text/plain").send("Invalid path");
  }

  const filePath = path.resolve(frontendRoot, `.${requestedPath}`);
  const relativePath = path.relative(frontendRoot, filePath);
  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    return res.status(403).type("text/plain").send("Forbidden");
  }

  fs.readFile(filePath, "utf8", (err, html) => {
    if (err) {
      if (err.code === "ENOENT" || err.code === "EISDIR") return next();
      return next(err);
    }

    const csrfToken = createCsrfToken(req, res);
    const protectedHtml = html.replace(
      /(<form\b(?=[^>]*\bmethod\s*=\s*(?:"post"|'post'|post(?:\s|>)))[^>]*>)/gi,
      (formTag) => `${formTag}\n<input type="hidden" name="csrf_token" value="${csrfToken}">`
    );
    res.set("Cache-Control", "no-store");
    res.type("html").send(protectedHtml);
  });
});

// Serve the frontend (project directory, one level above backend).
app.use(express.static(frontendRoot));

// Rutas API
app.use("/api/categorias", categoriasRoutes);
app.use("/api/productos", productosRoutes);
app.use("/api/proveedores", proveedoresRoutes);
app.use("/api/clientes", clientesRoutes);
app.use("/api/movimientos", movimientosRoutes);
app.use("/api/usuarios", usuariosRoutes);
app.use("/api/sync", syncRoutes);

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", service: "RKA API" });
});

// Evitar que el finalhandler por defecto de Express sobrescriba CSP con "default-src 'none'" en 404 (/robots.txt, /sitemap.xml)
app.use((req, res) => {
  res.status(404).type("text/plain").send("Not Found");
});

module.exports = app;
