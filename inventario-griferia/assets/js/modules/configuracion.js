import { AppCore } from "../core/app-core.js";
import { LayoutManager } from "../core/layout.js";
import { AuthService } from "../auth/auth-core.js";
import { Validations } from "../core/validations.js";
import { getCsrfToken } from "../core/csrf.js";
import { IndustrialToast, IndustrialDialog } from "../core/industrial-ui.js";

(function initConfiguracionModule() {
  const appCore = new AppCore();
  const layoutManager = new LayoutManager();
  const authService = new AuthService();

  appCore.initAuthGuard();
  layoutManager.init();

  let appData = AppCore.loadAppData();
  AppCore.loadSampleDataIfEmpty(appData);

  const btnGuardarCambios = document.getElementById("btnGuardarCambios");
  const usuariosTableBody = document.getElementById("usuariosTableBody");
  const btnNuevoUsuario = document.getElementById("btnNuevoUsuario");
  const modalUsuario = document.getElementById("modalUsuario");
  const modalUsuarioCerrar = document.getElementById("modalUsuarioCerrar");
  const btnCancelarUsuario = document.getElementById("btnCancelarUsuario");
  const formUsuario = document.getElementById("formUsuario");
  const selectTipoDocumento = document.getElementById("selectTipoDocumento");
  const inputNumDocumento = document.getElementById("inputNumDocumento");
  const inputNombres = document.getElementById("inputNombres");
  const inputApellidos = document.getElementById("inputApellidos");
  const inputNacionalidad = document.getElementById("inputNacionalidad");
  const inputEmailUsuario = document.getElementById("inputEmailUsuario");
  const inputPasswordGenerada = document.getElementById("inputPasswordGenerada");
  const btnCopiarPassword = document.getElementById("btnCopiarPassword");

  // Longitudes máximas por tipo de documento
  const DOC_LIMITES = { dni: 8, ce: 9, ruc: 11 };

  // Base de datos simulada de respaldo (se usa si no hay token o falla la API)
  const DNI_MOCK = {
    "87654321": { nombres: "Carlos", apellidos: "Mendoza Ruiz", nacionalidad: "Peruana" },
    "45678912": { nombres: "María", apellidos: "Torres Díaz", nacionalidad: "Peruana" },
    "12345678": { nombres: "Jorge", apellidos: "Paredes Luna", nacionalidad: "Peruana" },
    "76543210": { nombres: "Lucía", apellidos: "Ramírez Vega", nacionalidad: "Peruana" },
    "99887766": { nombres: "Andrés", apellidos: "Quispe Huanca", nacionalidad: "Peruana" },
  };

  // API de DNI / Carnet de Extranjería (api.apis.net.pe)
  // Crea tu token gratis en https://apis.net.pe y reemplázalo aquí:
  const API_TOKEN_DEFAULT = "";

  let modoEdicion = false;
  let indiceEdicion = -1;

  function openUsuarioModal(indice = -1) {
    modoEdicion = indice >= 0;
    indiceEdicion = indice;
    formUsuario?.reset();

    const modalTitle = document.getElementById("modalUsuarioTitulo");
    const submitText = formUsuario?.querySelector('button[type="submit"] .btn-text');

    if (modoEdicion) {
      const u = USUARIOS_EJEMPLO[indice];
      if (!u) return;
      if (selectTipoDocumento) selectTipoDocumento.value = u.tipoDocumento || "dni";
      if (inputNumDocumento) inputNumDocumento.value = u.numDocumento || "";
      if (inputNombres) inputNombres.value = u.nombres || "";
      if (inputApellidos) inputApellidos.value = u.apellidos || "";
      if (inputNacionalidad) inputNacionalidad.value = u.nacionalidad || "";
      const selectRol = document.getElementById("selectRolUsuario");
      if (selectRol) selectRol.value = u.rol || selectRol.value;
      actualizarCredenciales();
      if (modalTitle) modalTitle.textContent = "Editar Usuario";
      if (submitText) submitText.textContent = "Guardar Cambios";
    } else {
      actualizarCredenciales();
      if (modalTitle) modalTitle.textContent = "Nuevo Usuario";
      if (submitText) submitText.textContent = "Crear Usuario";
    }

    modalUsuario?.classList.add("is-open");
    document.body.classList.add("overflow-hidden");
    setTimeout(() => inputNombres?.focus(), 100);
  }

  function closeUsuarioModal() {
    modalUsuario?.classList.remove("is-open");
    document.body.classList.remove("overflow-hidden");
  }

  function generarUsuario(nombres, apellidos) {
    const base = `${nombres}.${apellidos}`
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "")
      .replace(/[^a-z0-9.]/g, "");
    return base || "usuario";
  }

  // Normaliza tildes/ñ -> ascii
  function normalizar(texto) {
    return (texto || "")
      .toString()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .trim();
  }

  // Primer token (palabra) de un texto
  function primeraPalabra(texto) {
    return normalizar(texto).split(/\s+/)[0] || "";
  }

  // Correo: inicial del primer nombre + primer apellido + @rkal.com
  // Sergio Rodríguez -> s.rodriguez@rkal.com
  function generarCorreo(nombres, apellidos) {
    const inicial = primeraPalabra(nombres).charAt(0);
    const primerApellido = primeraPalabra(apellidos);
    if (!inicial || !primerApellido) return "";
    return `${inicial}.${primerApellido}@rkal.com`;
  }

  // Contraseña: primerapellido.primernombre_año (minúsculas)
  // Sergio Rodríguez (2026) -> rodriguez.sergio_2026
  function generarContrasenaAuto(nombres, apellidos) {
    const primerApellido = primeraPalabra(apellidos);
    const primerNombre = primeraPalabra(nombres);
    if (!primerApellido || !primerNombre) return "";
    const anio = new Date().getFullYear();
    return `${primerApellido}.${primerNombre}_${anio}`;
  }

  // Inicial del primer nombre + apellidos completos: "R. Rubio Naupari"
  function nombreCorto(nombres, apellidos) {
    const inicial = primeraPalabra(nombres).charAt(0).toUpperCase();
    const apellidosLimpios = (apellidos || "").trim().replace(/\s+/g, " ");
    if (!inicial || !apellidosLimpios) return `${nombres} ${apellidos}`.trim();
    return `${inicial}. ${apellidosLimpios}`;
  }

  // Generación en tiempo real del correo y la contraseña
  function actualizarCredenciales() {
    const nombres = inputNombres?.value || "";
    const apellidos = inputApellidos?.value || "";
    const correo = generarCorreo(nombres, apellidos);
    const password = generarContrasenaAuto(nombres, apellidos);

    if (inputEmailUsuario) inputEmailUsuario.value = correo;
    if (inputPasswordGenerada) inputPasswordGenerada.value = password;
  }

  async function consultarApiDocumento(tipo, numero, token) {
    const baseUrl = tipo === "dni"
      ? `https://api.apis.net.pe/v1/dni?numero=${encodeURIComponent(numero)}`
      : `https://api.apis.net.pe/v1/ce?numero=${encodeURIComponent(numero)}`;

    const headers = {};
    if (token) headers["Authorization"] = `Bearer ${token}`;

    const resp = await fetch(baseUrl, { headers });
    if (!resp.ok) throw new Error(`Error ${resp.status}`);
    const data = await resp.json();

    // Normalizar respuesta de la API
    const nombres = data.nombres || data.nombre || "";
    const apellidos = [data.apellidoPaterno, data.apellidoMaterno].filter(Boolean).join(" ") || data.apellidos || "";
    const nacionalidad = data.nacionalidad || (tipo === "dni" ? "Peruana" : "Extranjero");

    return { nombres, apellidos, nacionalidad };
  }

  inputNumDocumento?.addEventListener("input", async () => {
    const tipo = selectTipoDocumento?.value;
    const maxLen = DOC_LIMITES[tipo] || 8;
    let num = inputNumDocumento.value.replace(/\D/g, "");
    if (num.length > maxLen) num = num.slice(0, maxLen);
    inputNumDocumento.value = num;
    const token = API_TOKEN_DEFAULT;

    if (tipo === "dni" && num.length === 8 && token) {
      try {
        const d = await consultarApiDocumento("dni", num, token);
        inputNombres.value = d.nombres;
        inputApellidos.value = d.apellidos;
        inputNacionalidad.value = d.nacionalidad;
        actualizarCredenciales();
        return;
      } catch (err) {
        console.warn("API DNI no disponible:", err.message);
      }
    }

    if (tipo === "ce" && num.length >= 7 && token) {
      try {
        const d = await consultarApiDocumento("ce", num, token);
        inputNombres.value = d.nombres;
        inputApellidos.value = d.apellidos;
        inputNacionalidad.value = d.nacionalidad;
        actualizarCredenciales();
        return;
      } catch (err) {
        console.warn("API Carnet no disponible:", err.message);
      }
    }

    // Fallback: base local de ejemplo
    if (tipo === "dni" && DNI_MOCK[num]) {
      const d = DNI_MOCK[num];
      inputNombres.value = d.nombres;
      inputApellidos.value = d.apellidos;
      inputNacionalidad.value = d.nacionalidad;
      actualizarCredenciales();
    }
  });

  selectTipoDocumento?.addEventListener("change", () => {
    const tipo = selectTipoDocumento.value;
    const maxLen = DOC_LIMITES[tipo] || 8;
    inputNumDocumento.maxLength = maxLen;
    inputNumDocumento.value = inputNumDocumento.value.replace(/\D/g, "").slice(0, maxLen);
    const placeholders = {
      dni: "8 dígitos",
      ce: "9 dígitos",
      ruc: "11 dígitos",
    };
    inputNumDocumento.placeholder = placeholders[tipo] || "Número de documento";
  });

  // Generación en tiempo real al escribir nombres / apellidos
  inputNombres?.addEventListener("input", actualizarCredenciales);
  inputApellidos?.addEventListener("input", actualizarCredenciales);

  // Copiar contraseña generada
  btnCopiarPassword?.addEventListener("click", () => {
    const valor = inputPasswordGenerada?.value;
    if (!valor) return;
    if (navigator.clipboard) {
      navigator.clipboard.writeText(valor).then(() => {
        btnCopiarPassword.innerHTML = '<i class="bi bi-check"></i>';
        setTimeout(() => {
          btnCopiarPassword.innerHTML = '<i class="bi bi-clipboard"></i>';
        }, 1500);
      });
    }
  });

  // ---------------------------------------------------------------
  // Sincronización con PostgreSQL  ->  API /api/usuarios
  // ---------------------------------------------------------------
  const API_USUARIOS = "/api/usuarios";

  /** Fila de la API -> modelo que consume la tabla / la card de detalle. */
  function modeloDesdeApi(u) {
    return {
      id: u.id,
      nombre: nombreCorto(u.nombres, u.apellidos),
      nombres: u.nombres || "",
      apellidos: u.apellidos || "",
      email: u.email || "",
      rol: u.rol || "",
      estado: u.estado || "Activo",
      tipoDocumento: u.tipoDocumento || "dni",
      numDocumento: u.numDocumento || "",
      nacionalidad: u.nacionalidad || "Peruana",
      usuario: u.usuario || "",
      contrasena: u.contrasena || "",
      creadoEn: u.creadoEn || "",
      ultimoAcceso: u.ultimoAcceso
        ? AppCore.formatDateTime(u.ultimoAcceso)
        : "Nunca ha iniciado sesión",
    };
  }

  /** Modelo del formulario -> cuerpo JSON de la API. */
  function payloadUsuario(d) {
    return {
      nombres: d.nombres,
      apellidos: d.apellidos,
      tipoDocumento: d.tipoDocumento,
      numDocumento: d.numDocumento,
      nacionalidad: d.nacionalidad,
      email: d.email,
      usuario: d.usuario,
      contrasena: d.contrasena,
      rol: d.rol,
      estado: d.estado || "Activo",
    };
  }

  async function apiUsuarios(url, opciones = {}) {
    const method = (opciones.method || "GET").toUpperCase();
    const headers = {
      "Content-Type": "application/json",
      ...opciones.headers,
    };
    if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
      headers["X-CSRF-Token"] = await getCsrfToken();
    }

    const resp = await fetch(url, {
      ...opciones,
      method,
      headers,
    });
    const body = await resp.json().catch(() => ({}));
    if (!resp.ok) throw new Error(body.error || `Error ${resp.status}`);
    return body;
  }

  /** Copia los usuarios de la BD a la caché local de AuthService (respaldo). */
  function sincronizarCachetLocal(lista) {
    const users = authService.getUsers();
    lista.forEach((u) => {
      const idx = users.findIndex(
        (x) =>
          (x.correo || "").toLowerCase() === (u.email || "").toLowerCase() ||
          x.usuario === u.usuario ||
          String(x.id) === String(u.id)
      );
      const registro = {
        id: u.id != null ? String(u.id) : AppCore.generateId(),
        usuario: u.usuario,
        nombre: `${u.nombres} ${u.apellidos}`.trim(),
        correo: u.email,
        contrasena: u.contrasena,
        rol: u.rol,
        tipoDocumento: u.tipoDocumento,
        numDocumento: u.numDocumento,
        nacionalidad: u.nacionalidad,
        preguntaSeguridad: "¿Color favorito?",
        respuestaSeguridad: "azul",
        _api: u.id != null,
        actualizadoEn: new Date().toISOString(),
      };
      if (idx >= 0) users[idx] = { ...users[idx], ...registro };
      else users.push(registro);
    });
    authService.saveUsers(users);
  }

  /** Carga la tabla directamente desde PostgreSQL. */
  async function cargarUsuariosDesdeApi() {
    try {
      const rows = await apiUsuarios(API_USUARIOS);
      if (!Array.isArray(rows) || !rows.length) return false;
      const lista = rows.map(modeloDesdeApi);
      USUARIOS_EJEMPLO.length = 0;
      lista.forEach((u) => USUARIOS_EJEMPLO.push(u));
      renderUsuarios();
      sincronizarCachetLocal(lista);
      authService.depurarUsuariosApi(rows); // quita de la caché local a los dados de baja
      return true;
    } catch (err) {
      console.warn("No se pudieron leer los usuarios de PostgreSQL:", err.message);
      return false;
    }
  }

  formUsuario?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const formData = new FormData(formUsuario);
    const nombres = (formData.get("nombres") || "").trim();
    const apellidos = (formData.get("apellidos") || "").trim();
    const nacionalidad = (formData.get("nacionalidad") || "").trim();
    const rol = formData.get("rol");
    const email = (formData.get("email") || "").trim();
    const numDocumento = (formData.get("numDocumento") || "").trim();

    const numError = Validations.firstError([
      [Validations.required(nombres, 3), "Los nombres son obligatorios (mínimo 3 caracteres)."],
      [Validations.required(apellidos, 3), "Los apellidos son obligatorios (mínimo 3 caracteres)."],
      [Validations.required(numDocumento, 1), "El número de documento es obligatorio."],
      [
        formData.get("tipoDocumento") === "dni"
          ? Validations.isDNI(numDocumento)
          : formData.get("tipoDocumento") === "ce"
          ? Validations.isCarnetExtranjeria(numDocumento)
          : /^\d{11}$/.test(numDocumento),
        formData.get("tipoDocumento") === "dni"
          ? "El DNI debe tener exactamente 8 dígitos numéricos."
          : formData.get("tipoDocumento") === "ce"
          ? "El Carnet de Extranjería debe tener exactamente 9 dígitos numéricos."
          : "El RUC debe tener exactamente 11 dígitos numéricos.",
      ],
    ]);
    if (numError) {
      IndustrialToast.warning(numError);
      return;
    }

    const usuario = generarUsuario(nombres, apellidos);
    const contrasena = generarContrasenaAuto(nombres, apellidos);
    const correoGenerado = generarCorreo(nombres, apellidos);
    const correoFinal = correoGenerado || `${usuario}@rkal.com`;

    // ---------------- MODO EDICIÓN ----------------
    if (modoEdicion && indiceEdicion >= 0) {
      const previo = USUARIOS_EJEMPLO[indiceEdicion];
      const users = authService.getUsers();

      // Username: conservar el existente salvo que cambie el nombre/apellido
      const usernameBase = generarUsuario(nombres, apellidos);
      const cambioNombre =
        (previo.nombres || "").trim() !== nombres ||
        (previo.apellidos || "").trim() !== apellidos;
      let usuarioFinal = previo.usuario || usernameBase;
      if (!previo.usuario || cambioNombre) {
        usuarioFinal = usernameBase;
        let i = 1;
        while (users.some((u) => u.usuario === usuarioFinal && u.usuario !== previo.usuario)) {
          usuarioFinal = `${usernameBase}${i}`;
          i++;
        }
      }

      USUARIOS_EJEMPLO[indiceEdicion] = {
        ...previo,
        nombre: nombreCorto(nombres, apellidos),
        nombres,
        apellidos,
        email: correoFinal,
        rol,
        tipoDocumento: formData.get("tipoDocumento"),
        numDocumento,
        nacionalidad,
        usuario: usuarioFinal,
        contrasena: previo.contrasena || contrasena,
      };

      // Actualizar también el registro en AuthService si existe
      const idx = users.findIndex((u) => u.usuario === previo.usuario);
      if (idx >= 0) {
        users[idx] = {
          ...users[idx],
          usuario: usuarioFinal,
          nombre: `${nombres} ${apellidos}`,
          correo: correoFinal,
          rol,
          tipoDocumento: formData.get("tipoDocumento"),
          numDocumento,
          nacionalidad,
          actualizadoEn: new Date().toISOString(),
        };
        authService.saveUsers(users);
      }

      // Persistir en PostgreSQL
      let guardadoBd = false;
      if (previo.id != null) {
        try {
          await apiUsuarios(`${API_USUARIOS}/${previo.id}`, {
            method: "PUT",
            body: JSON.stringify(payloadUsuario(USUARIOS_EJEMPLO[indiceEdicion])),
          });
          guardadoBd = true;
        } catch (err) {
          console.warn("No se pudo actualizar en PostgreSQL:", err.message);
        }
      }
      // Mantener la caché local de inicio de sesión al día
      sincronizarCachetLocal([USUARIOS_EJEMPLO[indiceEdicion]]);

      renderUsuarios();
      // Refrescar la card de detalle si está abierta sobre este usuario
      if (modalDetalle?.classList.contains("is-open")) {
        abrirDetalleUsuario(USUARIOS_EJEMPLO[indiceEdicion], indiceEdicion);
      }
      closeUsuarioModal();
      IndustrialToast.success(`Usuario ${USUARIOS_EJEMPLO[indiceEdicion].nombre} actualizado correctamente.`);
      return;
    }

    // ---------------- MODO CREACIÓN ----------------
    const users = authService.getUsers();
    // Evitar usuario duplicado
    let usuarioFinal = usuario;
    let i = 1;
    while (users.some((u) => u.usuario === usuarioFinal)) {
      usuarioFinal = `${usuario}${i}`;
      i++;
    }

    users.push({
      id: AppCore.generateId(),
      usuario: usuarioFinal,
      nombre: `${nombres} ${apellidos}`,
      correo: correoFinal,
      contrasena,
      preguntaSeguridad: "¿Color favorito?",
      respuestaSeguridad: "azul",
      rol,
      tipoDocumento: formData.get("tipoDocumento"),
      numDocumento,
      nacionalidad,
      creadoEn: new Date().toISOString(),
      actualizadoEn: new Date().toISOString(),
    });
    authService.saveUsers(users);

    // Refrescar la tabla de usuarios mostrada (y persistir en PostgreSQL)
    const nuevoRegistro = {
      id: null,
      nombre: nombreCorto(nombres, apellidos),
      nombres,
      apellidos,
      email: correoFinal,
      rol,
      estado: "Activo",
      tipoDocumento: formData.get("tipoDocumento"),
      numDocumento,
      nacionalidad,
      usuario: usuarioFinal,
      contrasena,
      creadoEn: new Date().toISOString(),
      ultimoAcceso: "Nunca ha iniciado sesión",
    };

    let guardadoBd = false;
    try {
      const creado = await apiUsuarios(API_USUARIOS, {
        method: "POST",
        body: JSON.stringify(payloadUsuario(nuevoRegistro)),
      });
      nuevoRegistro.id = creado.id;
      if (creado.creadoEn) nuevoRegistro.creadoEn = creado.creadoEn;
      guardadoBd = true;
    } catch (err) {
      console.warn("No se pudo crear el usuario en PostgreSQL:", err.message);
    }

    USUARIOS_EJEMPLO.push(nuevoRegistro);
    sincronizarCachetLocal([nuevoRegistro]);
    renderUsuarios();

    closeUsuarioModal();
    IndustrialDialog.alert({
      title: "Colaborador Registrado",
      message: "El usuario ha sido registrado exitosamente en el sistema.",
      details: {
        "Colaborador": nombreCorto(nombres, apellidos),
        "Usuario": usuarioFinal,
        "Correo Institucional": correoFinal,
        "Contraseña Provisional": contrasena,
        "Rol Asignado": rol,
      },
    });
  });

  const USUARIOS_EJEMPLO = [
    {
      nombre: "R. Rubio Naupari",
      nombres: "Ricardo",
      apellidos: "Rubio Naupari",
      email: "r.rubio@rkal.com",
      rol: "Jefe General",
      estado: "Activo",
      tipoDocumento: "dni",
      numDocumento: "45218793",
      nacionalidad: "Peruana",
      usuario: "r.rubio",
      contrasena: "rubio.ricardo_2026",
      creadoEn: "2024-03-12",
      ultimoAcceso: "Hoy, 08:42 a. m.",
    },
    {
      nombre: "S. Rodríguez Vílchez",
      nombres: "Sofía",
      apellidos: "Rodríguez Vílchez",
      email: "s.rodriguez@rkal.com",
      rol: "Jefa de Tienda",
      estado: "Activo",
      tipoDocumento: "dni",
      numDocumento: "76321458",
      nacionalidad: "Peruana",
      usuario: "s.rodriguez",
      contrasena: "rodriguez.sofia_2026",
      creadoEn: "2024-06-01",
      ultimoAcceso: "Hoy, 09:15 a. m.",
    },
    {
      nombre: "F. Herrera Quispe",
      nombres: "Franco",
      apellidos: "Herrera Quispe",
      email: "f.herrera@rkal.com",
      rol: "Subjefe de Tienda",
      estado: "Activo",
      tipoDocumento: "dni",
      numDocumento: "48903217",
      nacionalidad: "Peruana",
      usuario: "f.herrera",
      contrasena: "herrera.franco_2026",
      creadoEn: "2025-01-20",
      ultimoAcceso: "Ayer, 06:30 p. m.",
    },
    {
      nombre: "M. Juarez Torrealva",
      nombres: "Miguel",
      apellidos: "Juarez Torrealva",
      email: "m.juarez@rkal.com",
      rol: "Personal de Almacén",
      estado: "Activo",
      tipoDocumento: "dni",
      numDocumento: "70154892",
      nacionalidad: "Peruana",
      usuario: "m.juarez",
      contrasena: "juarez.miguel_2026",
      creadoEn: "2025-08-05",
      ultimoAcceso: "Hoy, 07:58 a. m.",
    },
  ];

  // ---------------------------------------------------------------
  // Modal de detalle del usuario (card centrada)
  // ---------------------------------------------------------------
  const modalDetalle = document.getElementById("modalDetalleUsuario");
  const modalDetalleCerrar = document.getElementById("modalDetalleCerrar");
  const btnCopiarCredenciales = document.getElementById("btnCopiarCredenciales");
  let usuarioDetalleActual = null;
  let indiceDetalle = -1;

  const DOC_LABELS = { dni: "DNI", ce: "CE", ruc: "RUC" };

  function setText(id, valor) {
    const el = document.getElementById(id);
    if (el) el.textContent = valor || "—";
  }

  function abrirDetalleUsuario(usuario, indice = -1) {
    if (!modalDetalle || !usuario) return;
    usuarioDetalleActual = usuario;
    indiceDetalle = indice;

    const iniciales = (usuario.nombre || "?").replace(/[^A-Za-zÁÉÍÓÚÑáéíóúñ ]/g, "")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p.charAt(0).toUpperCase())
      .join("");

    setText("detalleAvatar", iniciales || "?");
    setText("detalleNombre", usuario.nombre);
    setText("detalleEmail", usuario.email);
    setText("detalleTipoDoc", DOC_LABELS[usuario.tipoDocumento] || "DNI");
    setText("detalleNumDoc", usuario.numDocumento);
    setText("detalleNombres", usuario.nombres);
    setText("detalleApellidos", usuario.apellidos);
    setText("detalleNacionalidad", usuario.nacionalidad);
    setText("detalleRol", usuario.rol);
    setText("detalleUsuario", usuario.usuario);
    setText("detallePassword", usuario.contrasena);
    setText("detalleCorreo", usuario.email);
    setText("detalleFecha", usuario.creadoEn ? AppCore.formatDate(usuario.creadoEn) : "—");
    setText("detalleUltimoAcceso", usuario.ultimoAcceso || "Sin registros");

    const badge = document.getElementById("detalleEstado");
    if (badge) {
      const activo = (usuario.estado || "Activo") === "Activo";
      badge.textContent = usuario.estado || "Activo";
      badge.className = `badge ${activo ? "badge--success" : "badge--danger"}`;
    }

    modalDetalle.classList.add("is-open");
    document.body.classList.add("overflow-hidden");
  }

  function cerrarDetalleUsuario() {
    modalDetalle?.classList.remove("is-open");
    document.body.classList.remove("overflow-hidden");
    usuarioDetalleActual = null;
    indiceDetalle = -1;
  }

  modalDetalleCerrar?.addEventListener("click", cerrarDetalleUsuario);

  modalDetalle?.addEventListener("click", (e) => {
    if (e.target === modalDetalle) cerrarDetalleUsuario();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && modalDetalle?.classList.contains("is-open")) {
      cerrarDetalleUsuario();
    }
  });

  // ---------------- EDITAR ----------------
  const btnEditarUsuario = document.getElementById("btnEditarUsuario");

  btnEditarUsuario?.addEventListener("click", () => {
    if (indiceDetalle < 0) return;
    const indice = indiceDetalle;
    cerrarDetalleUsuario();
    openUsuarioModal(indice);
  });

  // ---------------- ELIMINAR ----------------
  const btnEliminarUsuario = document.getElementById("btnEliminarUsuario");

  async function eliminarUsuarioActual() {
    if (indiceDetalle < 0) return;
    const u = USUARIOS_EJEMPLO[indiceDetalle];
    if (!u) return;

    const confirmado = await IndustrialDialog.confirm({
      title: "Eliminar Colaborador",
      message: "¿Está seguro de que desea eliminar a este colaborador? Esta acción no se puede deshacer.",
      confirmText: "Eliminar Usuario",
      confirmVariant: "danger",
      details: {
        "Colaborador": u.nombre,
        "Correo Institucional": u.email,
        "Rol Asignado": u.rol,
        "Usuario": u.usuario || "N/A",
      },
    });
    if (!confirmado) return;

    let eliminadoBd = false;
    if (u.id != null) {
      try {
        await apiUsuarios(`${API_USUARIOS}/${u.id}`, { method: "DELETE" });
        eliminadoBd = true;
      } catch (err) {
        const continuar = await IndustrialDialog.confirm({
          title: "Aviso de Sincronización",
          message: `No se pudo sincronizar la eliminación con el servidor (${err.message}). ¿Desea eliminar el registro localmente?`,
          confirmText: "Eliminar Localmente",
          confirmVariant: "danger",
        });
        if (!continuar) return;
      }
    }

    USUARIOS_EJEMPLO.splice(indiceDetalle, 1);

    // Quitar también del AuthService
    const users = authService.getUsers();
    const idx = users.findIndex(
      (x) => x.usuario === u.usuario || x.correo === u.email
    );
    if (idx >= 0) {
      users.splice(idx, 1);
      authService.saveUsers(users);
    }

    renderUsuarios();
    cerrarDetalleUsuario();
    IndustrialToast.success(
      `Colaborador ${u.nombre} eliminado correctamente.`
    );
  }

  btnEliminarUsuario?.addEventListener("click", eliminarUsuarioActual);

  btnCopiarCredenciales?.addEventListener("click", () => {
    if (!usuarioDetalleActual) return;
    const texto =
      `Colaborador: ${usuarioDetalleActual.nombre}\n` +
      `Correo: ${usuarioDetalleActual.email}\n` +
      `Usuario: ${usuarioDetalleActual.usuario}\n` +
      `Contraseña: ${usuarioDetalleActual.contrasena}\n` +
      `Rol: ${usuarioDetalleActual.rol}`;
    navigator.clipboard?.writeText(texto).then(() => {
      btnCopiarCredenciales.innerHTML = '<i class="bi bi-check2"></i> Copiado';
      setTimeout(() => {
        btnCopiarCredenciales.innerHTML = '<i class="bi bi-clipboard-check"></i> Copiar Credenciales';
      }, 1500);
    });
  });

  function renderUsuarios() {
    if (!usuariosTableBody) return;
    usuariosTableBody.innerHTML = USUARIOS_EJEMPLO.map(
      (u, i) => `
      <tr class="usuario-row" data-index="${i}" tabindex="0" role="button" aria-label="Ver detalle de ${u.nombre}">
        <td class="text-left"><strong>${u.nombre}</strong><br /><small class="text-muted">${u.email}</small></td>
        <td class="text-left">${u.rol}</td>
        <td class="text-center"><span class="badge ${u.estado === "Activo" ? "badge--success" : "badge--danger"}">${u.estado}</span></td>
      </tr>`
    ).join("");
  }

  // Clic o Enter en una fila abre el detalle
  usuariosTableBody?.addEventListener("click", (e) => {
    const fila = e.target.closest(".usuario-row");
    if (!fila) return;
    const i = Number(fila.dataset.index);
    abrirDetalleUsuario(USUARIOS_EJEMPLO[i], i);
  });

  usuariosTableBody?.addEventListener("keydown", (e) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    const fila = e.target.closest(".usuario-row");
    if (!fila) return;
    e.preventDefault();
    const i = Number(fila.dataset.index);
    abrirDetalleUsuario(USUARIOS_EJEMPLO[i], i);
  });

  function loadConfig() {
    const config = appData.configuracion || {};
    if (document.getElementById("inputNombreEmpresa")) document.getElementById("inputNombreEmpresa").value = config.nombreEmpresa || "";
    if (document.getElementById("inputRuc")) document.getElementById("inputRuc").value = config.ruc || "";
    if (document.getElementById("inputDireccionEmpresa")) document.getElementById("inputDireccionEmpresa").value = config.direccion || "";
    if (document.getElementById("inputTelefonoEmpresa")) document.getElementById("inputTelefonoEmpresa").value = config.telefono || "";
    if (config.monedaBase && document.getElementById("inputMonedaBase")) document.getElementById("inputMonedaBase").value = config.monedaBase;
    if (config.iva && document.getElementById("inputIva")) document.getElementById("inputIva").value = config.iva;
    if (config.stockMinimoGlobal && document.getElementById("inputStockMinimoGlobal")) document.getElementById("inputStockMinimoGlobal").value = config.stockMinimoGlobal;
    if (config.formatoSku && document.getElementById("inputFormatoSku")) document.getElementById("inputFormatoSku").value = config.formatoSku;
  }

  btnGuardarCambios?.addEventListener("click", () => {
    const cfgError = Validations.firstError([
      [Validations.required(document.getElementById("inputNombreEmpresa").value.trim(), 3), "La Razón Social es obligatoria (mínimo 3 caracteres)."],
      [!document.getElementById("inputRuc").value.trim() || /^[0-9.\-]{9,13}$/.test(document.getElementById("inputRuc").value.trim()), "El NIT / Identificación debe tener entre 9 y 13 dígitos."],
      [Validations.isNonNegativeInt(parseFloat(document.getElementById("inputIva").value) ) || Validations.required(document.getElementById("inputIva").value), "El impuesto IVA debe ser un número válido."],
      [Validations.isNonNegativeInt(parseInt(document.getElementById("inputStockMinimoGlobal").value)) || parseInt(document.getElementById("inputStockMinimoGlobal").value) >= 0, "El stock mínimo debe ser un número mayor o igual a 0."],
    ]);
    if (cfgError) {
      IndustrialToast.warning(cfgError);
      return;
    }

    appData.configuracion = {
      nombreEmpresa: document.getElementById("inputNombreEmpresa").value.trim(),
      ruc: document.getElementById("inputRuc").value.trim(),
      direccion: document.getElementById("inputDireccionEmpresa").value.trim(),
      telefono: document.getElementById("inputTelefonoEmpresa").value.trim(),
      email: appData.configuracion?.email || "",
      ciudad: appData.configuracion?.ciudad || "",
      web: appData.configuracion?.web || "",
      monedaBase: document.getElementById("inputMonedaBase").value.trim(),
      iva: document.getElementById("inputIva").value.trim(),
      stockMinimoGlobal: document.getElementById("inputStockMinimoGlobal").value.trim(),
      formatoSku: document.getElementById("inputFormatoSku").value.trim(),
    };
    AppCore.saveAppData(appData);
    IndustrialToast.success("Configuración del sistema guardada correctamente.");
  });

  btnNuevoUsuario?.addEventListener("click", openUsuarioModal);
  modalUsuarioCerrar?.addEventListener("click", closeUsuarioModal);
  btnCancelarUsuario?.addEventListener("click", closeUsuarioModal);

  renderUsuarios();
  cargarUsuariosDesdeApi(); // la tabla se refresca con los datos de PostgreSQL
  loadConfig();
})();
