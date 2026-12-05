const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const path = require("path");
require("dotenv").config();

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

app.use(cors());
app.use(express.json());

// Servir el frontend estático (carpeta del proyecto, un nivel arriba de backend)
app.use(express.static(path.join(__dirname, "..", "..")));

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
