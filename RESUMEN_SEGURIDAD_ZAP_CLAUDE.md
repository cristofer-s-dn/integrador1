# Prompt y Resumen Técnico para Claude — Remediación de Alertas OWASP ZAP (RKA)

> **Instrucción para Claude:**  
> Utiliza la información técnica y los resultados verificados de este documento para redactar e integrar en mi informe la sección de **Seguridad Web y Remediación de Vulnerabilidades (OWASP ZAP)**. Redáctalo con tono formal de informe técnico/académico, manteniendo exactamente las rutas de archivos, cabeceras HTTP, directivas CSP, algoritmos SRI y resultados de verificación aquí documentados. No inventes métricas ni pruebas no realizadas.

---

## 1. Contexto de la Remediación

Sobre la aplicación web **RKA — Sistema de Gestión de Inventario de Grifería** (arquitectura Express.js + PostgreSQL + HTML/CSS/JavaScript modular), se realizó un **escaneo pasivo de seguridad con OWASP ZAP** en el que se identificaron **7 alertas** relacionadas con:

1. Ausencia de cabecera **Content-Security-Policy (CSP)** y falta de directivas sin respaldo (*fallback*).
2. Ausencia de cabecera **`X-Content-Type-Options: nosniff`**.
3. Ausencia de protección **Anti-Clickjacking** (`X-Frame-Options` y `frame-ancestors`).
4. Divulgación de tecnología del servidor mediante la cabecera **`X-Powered-By: Express`**.
5. Carga de recursos externos sin **Subresource Integrity (SRI)** (`bootstrap-icons@1.11.3` desde jsDelivr).
6. Dependencia externa de **Google Fonts (`fonts.googleapis.com`)**, cuyo CSS dinámico impide aplicar un hash SRI fijo.
7. Riesgo de exposición de datos sensibles en la URL al no declarar explícitamente **`method="POST"`** en los formularios HTML.

---

## 2. Cambios Implementados

### 2.1. Configuración de Cabeceras HTTP de Seguridad con `helmet` (Express)

- **Dependencia instalada**: Se instaló `helmet` (`^8.3.0`) en `inventario-griferia/backend/package.json`.
- **Archivo modificado**: `inventario-griferia/backend/src/app.js`.
- **Ubicación del middleware**: Se deshabilitó explícitamente `X-Powered-By` (`app.disable("x-powered-by")`) y se registró `helmet(...)` **antes** de `cors()`, `express.json()`, `express.static(...)` y cualquier ruta `/api/*`, asegurando cobertura en todas las respuestas (`/`, `/auth/*`, `/pages/*`, `/api/*`, `/robots.txt` y `/sitemap.xml`).
- **Manejador 404 personalizado**: Se añadió un middleware final `app.use((req, res) => res.status(404).type("text/plain").send("Not Found"))` en `app.js` para evitar que el `finalhandler` por defecto de Express sobrescriba la cabecera `Content-Security-Policy` con `default-src 'none'` en rutas inexistentes como `/robots.txt` y `/sitemap.xml`.
- **Cabeceras aplicadas**:
  - Eliminación de `X-Powered-By`.
  - `X-Content-Type-Options: nosniff`.
  - `X-Frame-Options: SAMEORIGIN`.
  - `Content-Security-Policy` explícita (`useDefaults: false`) con las directivas:
    - `default-src 'self'`
    - `script-src 'self'`
    - `style-src 'self' https://cdn.jsdelivr.net`
    - `font-src 'self' https://cdn.jsdelivr.net`
    - `img-src 'self' data:`
    - `connect-src 'self'`
    - `frame-ancestors 'none'`
    - `form-action 'self'`
    - `base-uri 'self'`

### 2.2. Cumplimiento estricto de CSP (`script-src 'self'`, `style-src 'self'`, `img-src 'self' data:`)

Para cumplir con la política CSP sin usar `'unsafe-inline'` ni cargar scripts o imágenes desde orígenes no autorizados:

- **Eliminación de `<script>` y `<style>` en línea**:
  - `inventario-griferia/index.html`: Se extrajo el bloque `<style>` a `inventario-griferia/assets/css/loader.css` y el `<script type="module">` a `inventario-griferia/assets/js/core/index-redirect.js`.
  - `inventario-griferia/docs/ejemplo-validacion.html`: Se extrajo el bloque `<style>` y atributos `style="..."` a `inventario-griferia/assets/css/ejemplo-validacion.css`, y el `<script type="module">` a `inventario-griferia/assets/js/modules/ejemplo-validacion.js`.
- **Eliminación de atributos `style="..."` en HTML y plantillas JS**:
  - Se añadieron clases utilitarias en `inventario-griferia/assets/css/utilities.css` (`.no-underline`, `.align-self-center`, `.btn-group-inline`, `.col-w-100` a `.col-w-220`) y se reemplazaron todos los `style="..."` en `inventario-griferia/pages/*.html`, `inventario-griferia/assets/js/modules/dashboard.js` e `inventario-griferia/assets/js/modules/inventario.js`.
  - En `inventario-griferia/pages/reportes.html` y `inventario-griferia/assets/js/modules/reportes.js`, la visibilidad de vistas se controla únicamente mediante la clase `.is-active` definida en `reportes.css`, eliminando `style="display: none;"`.
- **Alojamiento local de Chart.js**:
  - Se descargó `chart.umd.min.js` (Chart.js v4.4.7) en `inventario-griferia/assets/js/vendor/chart.umd.min.js` y se actualizaron `pages/dashboard.html` y `pages/reportes.html` para cargarlo desde `'self'`.
- **Avatares compatibles con `img-src 'self' data:`**:
  - Se reemplazó el servicio externo `https://ui-avatars.com/api/...` en `inventario-griferia/assets/js/core/layout.js` y en las 10 vistas `inventario-griferia/pages/*.html` por avatares SVG generados dinámicamente en formato `data:image/svg+xml;charset=UTF-8,...`.

### 2.3. Subresource Integrity (SRI) y Fuente Inter Alojada Localmente

- **Bootstrap Icons (`cdn.jsdelivr.net`) con SRI**:
  - En todos los archivos HTML que cargan `https://cdn.jsdelivr.net/npm/bootstrap-icons@1.11.3/font/bootstrap-icons.min.css` (`auth/login.html`, `auth/recuperar-contrasena.html`, `docs/ejemplo-validacion.html` y `pages/*.html`), se agregaron `crossorigin="anonymous"` y el atributo `integrity` verificado contra el digest SHA-384 real del recurso publicado en el CDN:
    - `integrity="sha384-XGjxtQfXaH2tnPFa9x+ruJTuLE3Aa6LhHSWRr1XeTyhezb4abCG4ccI5AkVDxqC+"`
    - *(Nota técnica: se verificó criptográficamente el archivo CSS real descargado desde jsDelivr con Node `crypto` SHA-384 para garantizar que no ocurra rechazo SRI en el navegador).*
- **Alojamiento local de la fuente tipográfica Inter**:
  - Se descargaron los archivos `.woff2` de la fuente **Inter** (pesos `400`, `500`, `600`, `700` y `800`) en `inventario-griferia/assets/fonts/inter-latin-*-normal.woff2`.
  - Se declararon las reglas `@font-face` locales en `inventario-griferia/assets/css/base.css`.
  - Se eliminaron todos los enlaces externos hacia `https://fonts.googleapis.com` y `https://fonts.gstatic.com` de las 14 páginas HTML del proyecto.

### 2.4. Prevención de Exposición de Datos Sensibles en URL (`method="POST"`)

- Se agregó explícitamente `method="POST"` en todos los formularios `<form>` del sistema, incluyendo:
  - `inventario-griferia/auth/login.html` (`#loginForm`).
  - `inventario-griferia/auth/recuperar-contrasena.html` (`#formBuscarCuenta`, `#formVerificarIdentidad`, `#formNuevaContrasena`).
  - `inventario-griferia/docs/ejemplo-validacion.html` (`#formDemo`).
  - Todas las vistas operativas en `inventario-griferia/pages/*.html`.
- Se verificó en `assets/js/auth/login.js`, `assets/js/auth/recuperar-contrasena.js`, `assets/js/auth/auth-core.js` y `assets/js/modules/configuracion.js` que los datos sensibles (`usuario`, `contrasena`, `identificador`, `nuevaContrasena`, `confirmarContrasena`, `numDocumento`) nunca se concatenan como parámetros query string en URLs de petición ni navegación, enviándose en el cuerpo JSON (`body`) de las peticiones `POST` (por ejemplo, `POST /api/usuarios/login`).

---

## 3. Verificación Realizada

1. **Auditoría estática automatizada** sobre todos los archivos `.html` y `.js` del repositorio (excluyendo `node_modules` y `vendor`):
   - `0` bloques `<script>` o `<style>` en línea.
   - `0` atributos `style="..."` en HTML o plantillas JS.
   - `0` enlaces a `fonts.googleapis.com`, `fonts.gstatic.com` o `ui-avatars.com`.
   - `0` formularios `<form>` sin `method="POST"`.
   - `100%` de enlaces a `bootstrap-icons@1.11.3` con atributos `integrity` y `crossorigin="anonymous"`.
2. **Pruebas HTTP contra el servidor Express activo (`http://localhost:3000`)**:
   - Todas las rutas evaluadas (`/`, `/index.html`, `/auth/login.html`, `/auth/recuperar-contrasena.html`, `/pages/dashboard.html`, `/pages/reportes.html`, `/assets/css/base.css`, `/assets/css/loader.css`, `/assets/js/core/index-redirect.js`, `/assets/js/vendor/chart.umd.min.js`, `/assets/fonts/inter-latin-400-normal.woff2`, `/robots.txt`, `/sitemap.xml` y `/api/health`) devolvieron las cabeceras esperadas (`X-Powered-By` ausente, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN` y la política `Content-Security-Policy` completa, incluso en respuestas `404`).
   - Se comprobó la autenticación `POST /api/usuarios/login` enviando credenciales en el cuerpo JSON (`200 OK`).
   - *(Nota: la inspección automatizada en vivo mediante Chrome DevTools MCP no pudo conectarse por no estar habilitado el puerto de depuración remota de Chrome en el entorno; se recomienda abrir `http://localhost:3000` en el navegador y re-ejecutar el escaneo pasivo en OWASP ZAP para confirmar 0 alertas en la herramienta).*
