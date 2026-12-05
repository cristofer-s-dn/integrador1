# RKA — Sistema de Gestión de Inventario de Grifería

Documento técnico descriptivo del proyecto **RKA (`rka-integrador1`)**, orientado a servir como base para la redacción de un informe académico o técnico. Incluye la descripción funcional del sistema, su arquitectura de software, el modelo de datos y el detalle de las tecnologías empleadas.

---

## 1. ¿De qué trata el proyecto?

**RKA** es una aplicación web integral diseñada para la **gestión de inventario, control de almacén (kárdex), seguimiento de ventas y administración operativa** de una empresa comercializadora de grifería, accesorios de plomería y tuberías (`RKA - Grifería`, configurada para operaciones en Perú con moneda `PEN / S/`).

El sistema resuelve la necesidad de centralizar el control de existencias en tiempo real, evitar quiebres de stock mediante alertas tempranas, registrar la trazabilidad de cada entrada y salida de mercadería, administrar proveedores, clientes y colaboradores por roles, y generar reportes analíticos exportables.

### Módulos funcionales principales

| Módulo | Archivo / Ruta | Descripción funcional |
| :--- | :--- | :--- |
| **Control de Acceso (Auth Guard)** | `index.html`, `auth/login.html`, `auth/recuperar-contrasena.html` | Verifica si existe una sesión activa (TTL de 24 horas). Permite iniciar sesión con usuario o correo institucional (`@rkal.com`) y recuperar contraseña mediante pregunta de seguridad. |
| **Dashboard** | `pages/dashboard.html` | Panel principal con KPIs en tiempo real (total de productos, entradas acumuladas, salidas acumuladas y productos con stock bajo), últimos 5 movimientos, alertas de reabastecimiento y gráficos estadísticos. |
| **Productos** | `pages/productos.html` | Gestión CRUD completa de artículos/SKUs: código, nombre, descripción, categoría, proveedor, stock actual, stock mínimo y precio. |
| **Inventario** | `pages/inventario.html` | Vista consolidada de existencias con filtros por categoría, estado y búsqueda. Calcula automáticamente el estado del producto (`Disponible`, `Stock Bajo`, `Agotado`). |
| **Categorías** | `pages/categorias.html` | Administración del catálogo de categorías de productos (ej. Griferías, Accesorios, Tuberías). |
| **Movimientos (Kárdex)** | `pages/movimientos.html` | Registro e historial de **entradas** y **salidas** de almacén con motivo, observación, fecha/hora y usuario responsable, actualizando el stock disponible. |
| **Ventas** | `pages/ventas.html` | Control de salidas asociadas a ventas, cálculo de KPIs de facturación (hoy, últimos 7 días con porcentaje de avance frente a la semana anterior, y acumulado mensual) y filtros por fecha/método/estado. |
| **Proveedores y Clientes** | `pages/proveedores.html`, `pages/clientes.html` | Directorio CRUD de proveedores (nombre, RUC, teléfono, correo, dirección) y clientes. |
| **Reportes** | `pages/reportes.html` | Generador de reportes con 4 vistas: *Ventas por categoría*, *Valoración de inventario*, *Kárdex de movimientos* y *Ranking de productos más vendidos*. Incluye gráficos interactivos y exportación a CSV/Excel. |
| **Configuración y Usuarios/Roles** | `pages/configuracion.html` | Parámetros de la empresa y administración de colaboradores en PostgreSQL con asignación de roles (`Administrador`, `Vendedor`, `Jefe General`, `Jefa de Tienda`, `Subjefe de Tienda`, `Personal de Almacén`), generación automática de correo institucional y validación de DNI/CE/RUC. |

---

## 2. Arquitectura del Sistema

El proyecto implementa una **arquitectura Cliente–Servidor en 3 Capas (Presentación, Lógica/API REST y Datos)** combinada con un esquema de **persistencia híbrida (Offline-First / Caché Local + Sincronización con Base de Datos)**.

```mermaid
flowchart TB
    subgraph Client["Capa de Presentación (Frontend - Navegador)"]
        HTML["Páginas HTML5 (auth/, pages/)"]
        CSS["Sistema de Diseño CSS3 Modular (variables, layout, components)"]
        JSMod["Módulos ES6 por Pantalla (dashboard, productos, ventas, reportes...)"]
        Core["Núcleo JS (AppCore, LayoutManager, AuthService, StorageService, InputGuard, IndustrialUI)"]
        LS[("localStorage\n(rkal_inventory_v2::*)")]
    end

    subgraph Server["Capa de Lógica y API REST (Backend - Node.js + Express)"]
        Express["Servidor Express (src/app.js, src/server.js :3000)"]
        Static["Middleware de Archivos Estáticos"]
        Routes["Rutas REST (/api/productos, /api/categorias, /api/movimientos,\n/api/proveedores, /api/clientes, /api/usuarios, /api/sync, /api/health)"]
    end

    subgraph DB["Capa de Datos (PostgreSQL)"]
        PG[("Base de Datos Relacional\nrkal_inventario (15 tablas)")]
    end

    HTML --> JSMod
    CSS --> HTML
    JSMod --> Core
    Core <--> LS
    Core -- "fetch() JSON (HTTP/REST)" --> Routes
    Express --> Static
    Express --> Routes
    Routes -- "pg.Pool (SQL / Transacciones)" --> PG
```

### Descripción por capas

#### A. Capa de Presentación (Frontend)
Construida sin frameworks SPA pesados, utilizando **HTML5 multipágina** y **JavaScript modular nativo (ES Modules)** organizados bajo el principio de separación de responsabilidades:
- **Núcleo compartido (`assets/js/core/`)**:
  - `layout.js` (`LayoutManager`): Controla el sidebar colapsable/responsivo, la barra superior, el menú de perfil de usuario, la búsqueda global y la navegación por secciones.
  - `app-core.js` (`AppCore`): Centraliza utilidades (formateo de moneda `PEN`, fechas `es-PE`, generación de IDs, exportación CSV con BOM UTF-8), cálculo de estados de stock y el mecanismo de sincronización con el backend.
  - `storage-service.js` (`StorageService`): Encapsula el acceso a `localStorage` bajo el prefijo `rkal_inventory_v2::`.
  - `industrial-ui.js` (`IndustrialToast`, `IndustrialDialog`): Sistema propio de notificaciones *toast* y modales de confirmación basados en `Promise`, reemplazando `alert()` y `confirm()` nativos del navegador.
  - `input-guard.js` y `validations.js`: Guardián global de validación en tiempo real (`keydown`, `input`, `paste`, `drop`, `submit`) mediante atributos `data-type` (`string`, `int`, `double`, `email`, `phone`, `code`, etc.) y reglas de negocio (DNI de 8 dígitos, Carnet de Extranjería de 9 dígitos).
- **Estilos (`assets/css/`)**: Arquitectura CSS modular basada en *Design Tokens* (`variables.css`), estilos base (`base.css`), grilla y estructura (`layout.css`), componentes reutilizables (`components.css`), utilidades (`utilities.css`) y hojas específicas (`auth.css`, `ventas.css`, `reportes.css`).

#### B. Capa de Lógica y API REST (Backend)
Implementada en **Node.js con Express** (`inventario-griferia/backend/`):
- `src/server.js`: Punto de entrada que inicializa el servidor HTTP en el puerto configurable (`PORT=3000` por defecto).
- `src/app.js`: Configura `cors`, `express.json()`, sirve los archivos estáticos del frontend (`express.static`) desde la raíz de `inventario-griferia/` y monta los enrutadores bajo el prefijo `/api`.
- `src/config/db.js`: Gestiona el pool de conexiones hacia PostgreSQL mediante `pg.Pool` y variables de entorno (`.env`).
- **Endpoints REST (`src/routes/`)**:
  - `/api/health`: Estado del servicio.
  - `/api/categorias`, `/api/productos`, `/api/proveedores`, `/api/clientes`: Endpoints CRUD completos sobre PostgreSQL.
  - `/api/movimientos`: Listado con `JOIN` a productos, tipos y motivos; registro de movimientos dentro de una **transacción SQL (`BEGIN`, bloqueo `FOR UPDATE`, `COMMIT`/`ROLLBACK`)** que valida stock suficiente en salidas y actualiza `stock_actual` atómicamente.
  - `/api/usuarios`: CRUD de colaboradores con mapeo de roles UI ↔ BD y endpoint `POST /api/usuarios/login` que valida credenciales, verifica estado activo y actualiza `ultimo_acceso`.
  - `/api/sync`: Endpoint de sincronización total (`GET` para exportar el estado relacional en formato JSON compatible con el frontend; `POST` para persistir lotes completos del frontend en PostgreSQL dentro de una transacción).

#### C. Capa de Datos (Base de Datos Relacional)
Modelada en **PostgreSQL** (`inventario-griferia/database/schema.sql` y `seed_usuarios_auth.sql`) con **15 tablas normalizadas** e índices sobre llaves foráneas y fechas:
- **Seguridad y control de acceso**: `roles`, `permisos`, `rol_permisos`, `usuarios`.
- **Catálogos**: `categorias`, `marcas`, `unidades_medida`.
- **Inventario y terceros**: `productos`, `proveedores`, `producto_proveedor` (relación N:M), `clientes`.
- **Trazabilidad y reportes**: `tipo_movimiento`, `motivo_movimiento`, `movimientos`, `reportes`.

### Estrategia de sincronización y resiliencia (Modo Híbrido)
1. **Carga rápida e hidratación**: Al abrir cualquier módulo, `AppCore.loadAppData()` entrega inmediatamente los datos almacenados en `localStorage` y ejecuta en segundo plano `_hydrateFromDatabase()` (`GET /api/sync`). Si los datos de PostgreSQL difieren de la caché local, actualiza `localStorage` y refresca la vista.
2. **Persistencia dual**: Al guardar cambios (`AppCore.saveAppData()`), la información se persiste en `localStorage` y se envía de forma asíncrona a `POST /api/sync`.
3. **Autenticación con respaldo**: `AuthService.loginConApi()` autentica contra `POST /api/usuarios/login` en PostgreSQL y sincroniza el usuario en caché local; si el backend no está disponible, recurre a la validación local en `localStorage` como modo de respaldo (*fallback*).

---

## 3. Estructura de Directorios

```text
integrador1/
├── package.json                            # Scripts raíz (start / dev hacia el backend)
└── inventario-griferia/
    ├── index.html                          # Punto de entrada y redirección por sesión
    ├── INICIAR-BACKEND.bat                 # Lanzador Windows del servidor Node/Express (:3000)
    ├── INICIAR-SERVIDOR.bat                # Lanzador Windows estático Python (:8000)
    ├── auth/                               # Vistas de login y recuperación de contraseña
    ├── pages/                              # Vistas HTML de cada módulo del sistema
    ├── assets/
    │   ├── css/                            # Hojas de estilo modulares y variables de diseño
    │   └── js/
    │       ├── auth/                       # Lógica de autenticación y sesión
    │       ├── core/                       # Núcleo compartido (API, storage, UI, validaciones)
    │       └── modules/                    # Controladores JS de cada módulo funcional
    ├── database/                           # Scripts SQL (schema.sql, seeds y queries.sql)
    └── backend/
        ├── .env                            # Variables de entorno (DB_HOST, DB_PORT, DB_NAME...)
        ├── package.json                    # Dependencias del servidor API
        └── src/
            ├── server.js                   # Arranque del servidor HTTP
            ├── app.js                      # Configuración de Express y montaje de rutas
            ├── config/db.js                # Pool de conexión PostgreSQL
            └── routes/                     # Controladores REST por entidad y /api/sync
```

---

## 4. Tecnologías Utilizadas

### Frontend (Cliente Web)
| Tecnología | Uso en el proyecto |
| :--- | :--- |
| **HTML5** | Estructura semántica multipágina para autenticación y módulos de gestión. |
| **CSS3 (Vanilla)** | Diseño responsivo con Flexbox, CSS Grid y Custom Properties (`variables.css`), sin dependencia de frameworks CSS externos. |
| **JavaScript (ES6+ Modules)** | Programación orientada a objetos y modular nativa (`import`/`export`) en el navegador sin empaquetadores (*bundlers*). |
| **Chart.js** *(vía jsDelivr CDN)* | Renderizado de gráficos interactivos (evolución mensual de ventas y distribución de valor de inventario en dona). |
| **Bootstrap Icons `1.11.3`** *(vía CDN)* | Iconografía vectorial de interfaz en menús, tarjetas KPI, tablas y notificaciones. |
| **Google Fonts (`Inter`)** | Tipografía principal de la interfaz de usuario. |
| **Web Storage API (`localStorage`)** | Caché local y persistencia de respaldo en el navegador. |
| **Fetch API** | Comunicación HTTP/JSON asíncrona con los endpoints REST del backend. |

### Backend (Servidor y API)
| Tecnología / Paquete | Versión | Uso en el proyecto |
| :--- | :--- | :--- |
| **Node.js** | 18+ (entorno) | Entorno de ejecución JavaScript del lado del servidor. |
| **Express** | `^4.19.2` | Framework web para enrutamiento REST, middlewares y servicio de archivos estáticos. |
| **node-postgres (`pg`)** | `^8.12.0` | Cliente y pool de conexiones (`Pool`) para ejecutar consultas y transacciones en PostgreSQL. |
| **CORS (`cors`)** | `^2.8.5` | Middleware para habilitar intercambio de recursos entre orígenes. |
| **dotenv** | `^16.4.5` | Carga de variables de entorno desde el archivo `.env`. |

### Base de Datos y Herramientas Auxiliares
| Tecnología | Uso en el proyecto |
| :--- | :--- |
| **PostgreSQL** *(14+ recomendado)* | Sistema gestor de base de datos relacional (`rkal_inventario`) con llaves foráneas, restricciones `UNIQUE`, índices y transacciones ACID. |
| **SQL (DDL / DML)** | Definición del esquema (`schema.sql`), carga inicial de catálogos y usuarios (`seed.sql`, `seed_extra.sql`, `seed_usuarios_auth.sql`) y consultas (`queries.sql`). |
| **API externa opcional (`api.apis.net.pe`)** | Consulta de datos de identidad por DNI/CE en el formulario de creación de usuarios (con datos simulados `DNI_MOCK` como respaldo local). |
| **Batch Scripts (`.bat`) / Python `http.server`** | Automatización de arranque local en Windows para el backend (`3000`) o servidor estático (`8000`). |

---

## 5. Puntos clave para adaptar a un informe

- **Enfoque de ingeniería**: Sistema web ligero (*zero-build* en frontend) con separación clara entre vista, lógica modular y persistencia, lo que facilita su mantenimiento y despliegue.
- **Integridad de datos**: Uso de transacciones SQL (`BEGIN` / `FOR UPDATE` / `COMMIT` / `ROLLBACK`) en `/api/movimientos` para garantizar consistencia del inventario ante salidas de stock, junto con validación en tiempo real (`input-guard.js`) en el cliente.
- **Observación técnica (para sección de mejoras futuras o conclusiones)**: En el estado actual del proyecto, las contraseñas en la tabla `usuarios` se comparan en texto plano dentro de `usuarios.routes.js` y el frontend aún mantiene sincronización por reemplazo completo (`/api/sync`) junto a `localStorage`; como líneas de mejora en el informe se pueden proponer el cifrado de contraseñas con `bcrypt`, autenticación basada en tokens (`JWT`) y migración total de los módulos hacia endpoints individuales.
