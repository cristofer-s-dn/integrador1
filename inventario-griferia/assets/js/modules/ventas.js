import { AppCore } from "../core/app-core.js";
import { LayoutManager } from "../core/layout.js";
import { AuthService } from "../auth/auth-core.js";
import { Validations } from "../core/validations.js";
import { IndustrialToast } from "../core/industrial-ui.js";

(function initVentasModule() {
  const appCore = new AppCore();
  const layoutManager = new LayoutManager();
  const authService = new AuthService();

  appCore.initAuthGuard();
  layoutManager.init();

  let appData = AppCore.loadAppData();
  AppCore.loadSampleDataIfEmpty(appData);

  const ventasHoyEl = document.getElementById("ventasHoy");
  const ventasHoyHintEl = document.getElementById("ventasHoyHint");
  const ventasSemanaEl = document.getElementById("ventasSemana");
  const ventasSemanaHintEl = document.getElementById("ventasSemanaHint");
  const ventasMesEl = document.getElementById("ventasMes");
  const ventasMesHintEl = document.getElementById("ventasMesHint");
  const tbody = document.getElementById("ventasTableBody");
  const searchInput = document.getElementById("searchVenta");
  const filterFecha = document.getElementById("filterFecha");
  const filterMetodo = document.getElementById("filterMetodo");
  const filterEstado = document.getElementById("filterEstado");
  const btnNuevaVenta = document.getElementById("btnNuevaVenta");
  const modalVenta = document.getElementById("modalVenta");
  const modalVentaCerrar = document.getElementById("modalVentaCerrar");
  const btnCancelarVenta = document.getElementById("btnCancelarVenta");
  const formVenta = document.getElementById("formVenta");
  const selectProductoVenta = document.getElementById("selectProductoVenta");

  // ---------------------------------------------------------------
  // Derivación de ventas desde movimientos de salida + productos
  // ---------------------------------------------------------------
  function getVentas() {
    return (appData.movimientos || [])
      .filter((m) => m.tipo === "salida")
      .map((m) => {
        const producto = (appData.productos || []).find((p) => String(p.id) === String(m.productoId));
        const precio = Number(producto?.precio ?? producto?.precio_venta ?? producto?.precioVenta ?? 0);
        const cantidad = Number(m.cantidad) || 0;
        return {
          id: m.id,
          fecha: m.fecha,
          producto: producto?.nombre || "N/A",
          cantidad,
          monto: cantidad * precio,
          cliente: m.cliente || "Cliente General",
          metodoPago: m.metodoPago || "Efectivo",
          estado: m.estado || "Completado",
        };
      })
      .sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  }

  function getReferenceDate(ventas) {
    const now = new Date();
    const mesActualInicio = new Date(now.getFullYear(), now.getMonth(), 1);
    const mesActualFin = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const hasCurrentMonth = ventas.some((v) => {
      const f = new Date(v.fecha);
      return !Number.isNaN(f.getTime()) && f >= mesActualInicio && f < mesActualFin;
    });
    if (!hasCurrentMonth && ventas.length > 0) {
      const latest = new Date(ventas[0].fecha);
      if (!Number.isNaN(latest.getTime())) {
        return { refDate: latest, isFallback: true };
      }
    }
    return { refDate: now, isFallback: false };
  }

  // ---------------------------------------------------------------
  // KPIs calculados desde datos reales
  // ---------------------------------------------------------------
  function calcularKPIs(ventas) {
    const { refDate, isFallback } = getReferenceDate(ventas);
    const diaInicio = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
    const diaFin = new Date(diaInicio);
    diaFin.setDate(diaFin.getDate() + 1);

    const semanaInicio = new Date(diaInicio);
    semanaInicio.setDate(semanaInicio.getDate() - 6);
    const semanaAnteriorInicio = new Date(semanaInicio);
    semanaAnteriorInicio.setDate(semanaAnteriorInicio.getDate() - 7);

    const mesInicio = new Date(refDate.getFullYear(), refDate.getMonth(), 1);
    const mesFin = new Date(refDate.getFullYear(), refDate.getMonth() + 1, 1);

    const ventasHoy = ventas.filter((v) => {
      const f = new Date(v.fecha);
      return !Number.isNaN(f.getTime()) && f >= diaInicio && f < diaFin;
    });
    const ventasSemana = ventas.filter((v) => {
      const f = new Date(v.fecha);
      return !Number.isNaN(f.getTime()) && f >= semanaInicio && f < diaFin;
    });
    const ventasMes = ventas.filter((v) => {
      const f = new Date(v.fecha);
      return !Number.isNaN(f.getTime()) && f >= mesInicio && f < mesFin;
    });

    const sumHoy = ventasHoy.reduce((s, v) => s + v.monto, 0);
    const sumSemana = ventasSemana.reduce((s, v) => s + v.monto, 0);
    const sumMes = ventasMes.reduce((s, v) => s + v.monto, 0);

    const sumSemanaAnterior = ventas
      .filter((v) => {
        const f = new Date(v.fecha);
        return !Number.isNaN(f.getTime()) && f >= semanaAnteriorInicio && f < semanaInicio;
      })
      .reduce((s, v) => s + v.monto, 0);
    const avance = sumSemanaAnterior > 0
      ? ((sumSemana - sumSemanaAnterior) / sumSemanaAnterior) * 100
      : (sumSemana > 0 ? 100 : 0);

    return {
      sumHoy,
      countHoy: ventasHoy.length,
      sumSemana,
      avance,
      sumMes,
      countMes: ventasMes.length,
      refDate,
      isFallback,
    };
  }

  function renderKPIs(ventas) {
    const kpis = calcularKPIs(ventas);
    const refFechaTexto = kpis.refDate.toLocaleDateString("es-PE");
    const refMesTexto = kpis.refDate.toLocaleString("es-PE", { month: "long", year: "numeric" });

    if (ventasHoyEl) ventasHoyEl.textContent = AppCore.formatCurrency(kpis.sumHoy);
    if (ventasHoyHintEl) {
      const base = `${kpis.countHoy} transaccione${kpis.countHoy === 1 ? "" : "s"}`;
      ventasHoyHintEl.textContent = kpis.isFallback ? `${base} (últ. jornada: ${refFechaTexto})` : base;
    }
    if (ventasSemanaEl) ventasSemanaEl.textContent = AppCore.formatCurrency(kpis.sumSemana);
    if (ventasSemanaHintEl) {
      const signo = kpis.avance >= 0 ? "+" : "";
      const base = `${signo}${kpis.avance.toFixed(1)}% de avance`;
      ventasSemanaHintEl.textContent = kpis.isFallback ? `${base} (al ${refFechaTexto})` : base;
    }
    if (ventasMesEl) ventasMesEl.textContent = AppCore.formatCurrency(kpis.sumMes);
    if (ventasMesHintEl) {
      ventasMesHintEl.textContent = kpis.countMes > 0
        ? `${refMesTexto} · ${kpis.countMes} transaccione${kpis.countMes === 1 ? "" : "s"}`
        : "Progreso de metas de facturación";
    }
  }

  // ---------------------------------------------------------------
  // Tabla con filtros
  // ---------------------------------------------------------------
  function getVentasFiltradas() {
    const term = (searchInput?.value || "").trim().toLowerCase();
    const fecha = filterFecha?.value || "todos";
    const metodo = filterMetodo?.value || "todos";
    const estado = filterEstado?.value || "todos";

    const ventas = getVentas();
    const { refDate } = getReferenceDate(ventas);
    const hoy = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
    const finDia = new Date(hoy);
    finDia.setDate(finDia.getDate() + 1);
    const semana = new Date(hoy);
    semana.setDate(semana.getDate() - 6);
    const mes = new Date(refDate.getFullYear(), refDate.getMonth(), 1);
    const finMes = new Date(refDate.getFullYear(), refDate.getMonth() + 1, 1);

    return ventas.filter((v) => {
      if (term) {
        const hay = `${v.id} ${v.cliente} ${v.producto}`.toLowerCase();
        if (!hay.includes(term)) return false;
      }
      if (fecha !== "todos") {
        const f = new Date(v.fecha);
        if (Number.isNaN(f.getTime())) return false;
        if (fecha === "hoy" && (f < hoy || f >= finDia)) return false;
        if (fecha === "semana" && (f < semana || f >= finDia)) return false;
        if (fecha === "mes" && (f < mes || f >= finMes)) return false;
      }
      if (metodo !== "todos" && v.metodoPago !== metodo) return false;
      if (estado !== "todos" && v.estado !== estado) return false;
      return true;
    });
  }

  function renderTabla() {
    if (!tbody) return;
    const ventas = getVentasFiltradas();

    if (ventas.length === 0) {
      tbody.innerHTML = `
        <tr><td colspan="8">
          <div class="empty-state">
            <i class="bi bi-cart-x empty-state__icon"></i>
            <p class="empty-state__text">No hay ventas registradas</p>
          </div>
        </td></tr>`;
      return;
    }

    tbody.innerHTML = ventas
      .map((v) => {
        const estadoClass = v.estado === "Completado" ? "badge--success" : "badge--warning";
        const estadoLabel = v.estado === "Completado" ? "Completado" : "Pendiente";
        return `
          <tr>
            <td class="text-center font-mono font-semibold text-muted">#${v.id}</td>
            <td class="text-center font-mono text-muted">${AppCore.formatDate(v.fecha)}</td>
            <td class="text-left font-medium text-slate-900">${v.cliente}</td>
            <td class="text-left">${v.producto}</td>
            <td class="text-right font-mono tabular-nums font-semibold">${v.cantidad}</td>
            <td class="text-right font-mono tabular-nums font-semibold text-primary">${AppCore.formatCurrency(v.monto)}</td>
            <td class="text-center">${v.metodoPago}</td>
            <td class="text-center"><span class="badge ${estadoClass}">${estadoLabel}</span></td>
          </tr>`;
      })
      .join("");
  }

  // ---------------------------------------------------------------
  // Modal Nueva Venta
  // ---------------------------------------------------------------
  function populateProductos() {
    if (!selectProductoVenta) return;
    selectProductoVenta.innerHTML =
      '<option value="">Seleccionar producto</option>' +
      appData.productos
        .map((p) => `<option value="${p.id}">${p.nombre} (Stock: ${p.stock ?? 0})</option>`)
        .join("");
  }

  function openModal() {
    populateProductos();
    formVenta?.reset();
    modalVenta?.classList.add("is-open");
    document.body.classList.add("overflow-hidden");
  }

  function closeModal() {
    modalVenta?.classList.remove("is-open");
    document.body.classList.remove("overflow-hidden");
  }

  formVenta?.addEventListener("submit", (e) => {
    e.preventDefault();
    const formData = new FormData(formVenta);
    const productoId = formData.get("productoId");
    const cantidad = parseInt(formData.get("cantidad"), 10);
    const motivo = (formData.get("motivo") || "Venta").trim();

    const producto = appData.productos.find((p) => String(p.id) === String(productoId));
    const error = Validations.firstError([
      [Boolean(producto), "Selecciona un producto válido."],
      [Validations.isPositiveInt(formData.get("cantidad")), "La cantidad debe ser un número entero mayor a 0."],
    ]);
    if (error) {
      IndustrialToast.error(error);
      return;
    }
    if (cantidad > (producto.stock || 0)) {
      IndustrialToast.warning("No hay suficiente stock para realizar la venta.");
      return;
    }

    producto.stock = (Number(producto.stock) || 0) - cantidad;

    const currentUser = authService.getCurrentUser();
    appData.movimientos.push({
      id: AppCore.generateId(),
      fecha: new Date().toISOString(),
      tipo: "salida",
      productoId,
      cantidad,
      motivo: motivo || "Venta",
      usuario: currentUser?.usuario || currentUser?.nombre || "Administrador",
    });

    AppCore.saveAppData(appData);
    closeModal();
    IndustrialToast.success("Venta registrada y stock actualizado correctamente.");
    renderKPIs(getVentas());
    renderTabla();
    populateProductos();
    document.dispatchEvent(new CustomEvent("dataUpdated"));
  });

  // ---------------------------------------------------------------
  // Eventos
  // ---------------------------------------------------------------
  searchInput?.addEventListener("input", renderTabla);
  filterFecha?.addEventListener("change", renderTabla);
  filterMetodo?.addEventListener("change", renderTabla);
  filterEstado?.addEventListener("change", renderTabla);
  btnNuevaVenta?.addEventListener("click", openModal);
  modalVentaCerrar?.addEventListener("click", closeModal);
  btnCancelarVenta?.addEventListener("click", closeModal);

  document.addEventListener("dataUpdated", () => {
    appData = AppCore.getStoredAppData();
    renderKPIs(getVentas());
    renderTabla();
    populateProductos();
  });

  // ---------------------------------------------------------------
  // Inicialización
  // ---------------------------------------------------------------
  renderKPIs(getVentas());
  renderTabla();
})();
