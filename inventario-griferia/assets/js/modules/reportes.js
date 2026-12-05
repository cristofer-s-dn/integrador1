import { AppCore } from "../core/app-core.js";
import { LayoutManager } from "../core/layout.js";
import { IndustrialToast } from "../core/industrial-ui.js";

(function initReportesModule() {
  const appCore = new AppCore();
  const layoutManager = new LayoutManager();

  appCore.initAuthGuard();
  layoutManager.init();

  let appData = AppCore.loadAppData();
  AppCore.loadSampleDataIfEmpty(appData);

  const filterFechaDesde = document.getElementById("filterFechaDesde");
  const filterFechaHasta = document.getElementById("filterFechaHasta");
  const filterMarca = document.getElementById("filterMarca");
  const btnExportarExcel = document.getElementById("btnExportarExcel");
  const btnExportarPDF = document.getElementById("btnExportarPDF");

  let chartVentasInstance = null;
  let chartInventarioInstance = null;
  let tipoReporteActual = "ventas";

  function getProductPrice(producto) {
    return Number(producto?.precio ?? producto?.precio_venta ?? producto?.precioVenta ?? 0);
  }

  function formatISODate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function initDateDefaults() {
    if (!filterFechaDesde || !filterFechaHasta) return;
    if (filterFechaDesde.value && filterFechaHasta.value) return;

    const fechas = (appData.movimientos || [])
      .map((m) => new Date(m.fecha))
      .filter((d) => !Number.isNaN(d.getTime()))
      .sort((a, b) => a - b);

    const hoy = new Date();
    if (fechas.length > 0) {
      const minDate = fechas[0];
      const maxDate = fechas[fechas.length - 1] > hoy ? fechas[fechas.length - 1] : hoy;
      if (!filterFechaDesde.value) filterFechaDesde.value = formatISODate(minDate);
      if (!filterFechaHasta.value) filterFechaHasta.value = formatISODate(maxDate);
    } else {
      const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
      if (!filterFechaDesde.value) filterFechaDesde.value = formatISODate(inicioMes);
      if (!filterFechaHasta.value) filterFechaHasta.value = formatISODate(hoy);
    }
  }

  function updatePeriodoLabels() {
    const desde = filterFechaDesde?.value;
    const hasta = filterFechaHasta?.value;
    const texto = desde && hasta
      ? `Período del reporte: ${AppCore.formatDate(desde + "T00:00:00")} al ${AppCore.formatDate(hasta + "T00:00:00")}`
      : "Período del reporte: Todos los registros";
    document.querySelectorAll(".reportes-preview__periodo").forEach((el) => {
      el.textContent = texto;
    });
  }

  function getFilteredProductos() {
    const catId = filterMarca?.value || "todas";
    const productos = appData.productos || [];
    if (catId === "todas") return productos;
    return productos.filter((p) => String(p.categoriaId) === String(catId));
  }

  function getFilteredMovimientos(tipo = null) {
    const desdeStr = filterFechaDesde?.value;
    const hastaStr = filterFechaHasta?.value;
    const catId = filterMarca?.value || "todas";

    const desde = desdeStr ? new Date(`${desdeStr}T00:00:00`) : null;
    const hasta = hastaStr ? new Date(`${hastaStr}T23:59:59.999`) : null;
    const productosPermitidos = catId === "todas"
      ? null
      : new Set((appData.productos || []).filter((p) => String(p.categoriaId) === String(catId)).map((p) => String(p.id)));

    return (appData.movimientos || []).filter((mv) => {
      if (tipo && mv.tipo !== tipo) return false;
      if (productosPermitidos && !productosPermitidos.has(String(mv.productoId))) return false;
      const f = new Date(mv.fecha);
      if (Number.isNaN(f.getTime())) return false;
      if (desde && f < desde) return false;
      if (hasta && f > hasta) return false;
      return true;
    });
  }

  // ---------------------------------------------------------------
  // Poblado de categorías en el filtro
  // ---------------------------------------------------------------
  function populateMarcas() {
    if (!filterMarca) return;
    const prev = filterMarca.value || "todas";
    const categorias = appData.categorias || [];
    filterMarca.innerHTML =
      '<option value="todas">Todas</option>' +
      categorias
        .map((c) => `<option value="${c.id}">${c.nombre}</option>`)
        .join("");
    if ([...filterMarca.options].some((o) => o.value === prev)) {
      filterMarca.value = prev;
    }
  }

  // ---------------------------------------------------------------
  // Cambio de tipo de reporte
  // ---------------------------------------------------------------
  function setupReporteCards() {
    const cards = document.querySelectorAll(".reporte-card");
    cards.forEach((card) => {
      card.addEventListener("click", () => {
        cards.forEach((c) => c.classList.remove("reporte-card--active"));
        card.classList.add("reporte-card--active");
        tipoReporteActual = card.dataset.tipo;

        // Ocultar todas las vistas
        document.querySelectorAll(".reporte-vista").forEach((v) => {
          v.classList.remove("is-active");
        });

        // Mostrar la vista seleccionada
        const vista = document.getElementById(`vista${capitalize(tipoReporteActual)}`);
        if (vista) {
          vista.classList.add("is-active");
        }

        // Renderizar contenido según el tipo
        if (tipoReporteActual === "ventas") {
          renderVentas();
        } else if (tipoReporteActual === "inventario") {
          renderInventario();
        } else if (tipoReporteActual === "movimientos") {
          renderMovimientos();
        } else if (tipoReporteActual === "ranking") {
          renderRanking();
        }
      });
    });
  }

  function capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  // ---------------------------------------------------------------
  // REPORTE DE VENTAS
  // ---------------------------------------------------------------
  function getDatosGraficoVentas() {
    const movs = getFilteredMovimientos("salida");
    const hastaRef = filterFechaHasta?.value ? new Date(`${filterFechaHasta.value}T00:00:00`) : new Date();
    const meses = [];
    const labels = [];

    for (let i = 5; i >= 0; i--) {
      const d = new Date(hastaRef.getFullYear(), hastaRef.getMonth() - i, 1);
      meses.push({ year: d.getFullYear(), month: d.getMonth() });
      labels.push(d.toLocaleString("es-ES", { month: "short" }).replace(".", ""));
    }

    const valores = meses.map((m) =>
      movs
        .filter((mv) => {
          const d = new Date(mv.fecha);
          return d.getFullYear() === m.year && d.getMonth() === m.month;
        })
        .reduce((sum, mv) => {
          const producto = (appData.productos || []).find((p) => String(p.id) === String(mv.productoId));
          return sum + (Number(mv.cantidad) || 0) * getProductPrice(producto);
        }, 0)
    );

    return { labels, valores };
  }

  function getDatosTablaVentas() {
    const catFiltro = filterMarca?.value || "todas";
    const categorias = (appData.categorias || []).filter(
      (c) => catFiltro === "todas" || String(c.id) === String(catFiltro)
    );
    const productos = getFilteredProductos();
    const movimientos = getFilteredMovimientos("salida");

    const datos = categorias.map((cat) => {
      const productosCat = productos.filter((p) => String(p.categoriaId) === String(cat.id));
      const movimientosCat = movimientos.filter((mv) => {
        return productosCat.some((p) => String(p.id) === String(mv.productoId));
      });

      const unidades = movimientosCat.reduce((sum, mv) => sum + (Number(mv.cantidad) || 0), 0);
      const ingreso = movimientosCat.reduce((sum, mv) => {
        const producto = productos.find((p) => String(p.id) === String(mv.productoId));
        return sum + (Number(mv.cantidad) || 0) * getProductPrice(producto);
      }, 0);

      return { categoria: cat.nombre, unidades, ingreso, porcentaje: 0 };
    });

    const totalIngreso = datos.reduce((sum, d) => sum + d.ingreso, 0);
    datos.forEach((d) => {
      d.porcentaje = totalIngreso > 0 ? Math.round((d.ingreso / totalIngreso) * 100) : 0;
    });

    return datos.filter((d) => d.unidades > 0);
  }

  function renderVentas() {
    renderGraficoVentas();
    renderTablaVentas();
  }

  function renderGraficoVentas() {
    const canvas = document.getElementById("reportesChartVentas");
    if (!canvas || typeof Chart === "undefined") return;

    const datos = getDatosGraficoVentas();

    if (chartVentasInstance) {
      chartVentasInstance.destroy();
    }

    chartVentasInstance = new Chart(canvas.getContext("2d"), {
      type: "bar",
      data: {
        labels: datos.labels,
        datasets: [{
          label: "Ventas Totales",
          data: datos.valores,
          backgroundColor: "rgba(13, 148, 136, 0.75)",
          borderColor: "#0d9488",
          borderWidth: 1.5,
          borderRadius: 6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (context) => `S/ ${context.parsed.y.toLocaleString("es-PE")}`,
            },
          },
        },
        scales: {
          y: {
            beginAtZero: true,
            ticks: { callback: (value) => `S/ ${value / 1000}k` },
            grid: { color: "rgba(16, 24, 40, 0.05)" },
          },
          x: { grid: { display: false } },
        },
      },
    });
  }

  function renderTablaVentas() {
    const tbody = document.getElementById("reportesTableBodyVentas");
    if (!tbody) return;
    const datos = getDatosTablaVentas();

    if (datos.length === 0) {
      tbody.innerHTML = `<tr><td colspan="4"><div class="empty-state"><i class="bi bi-inbox empty-state__icon"></i><p class="empty-state__text">No hay datos para mostrar</p></div></td></tr>`;
      return;
    }

    tbody.innerHTML = datos.map((d) => `
      <tr>
        <td class="text-left font-medium">${d.categoria}</td>
        <td class="text-right font-mono tabular-nums">${d.unidades}</td>
        <td class="text-right font-mono tabular-nums">${AppCore.formatCurrency(d.ingreso)}</td>
        <td class="text-right font-mono tabular-nums">${d.porcentaje}%</td>
      </tr>`).join("");
  }

  // ---------------------------------------------------------------
  // REPORTE DE INVENTARIO
  // ---------------------------------------------------------------
  function getDatosInventario() {
    const productos = getFilteredProductos();
    const categorias = appData.categorias || [];

    const valorTotal = productos.reduce((sum, p) => {
      const precio = getProductPrice(p);
      const stock = Number(p.stock) || 0;
      return sum + precio * stock;
    }, 0);

    const totalUnidades = productos.reduce((sum, p) => sum + (Number(p.stock) || 0), 0);

    const stockBajo = productos.filter((p) => {
      const stock = Number(p.stock) || 0;
      const min = Number(p.stockMinimo) || 5;
      return stock <= min;
    }).length;

    // Valor por categoría para el gráfico de dona
    const valorPorCategoria = categorias.map((cat) => {
      const productosCat = productos.filter((p) => String(p.categoriaId) === String(cat.id));
      const valor = productosCat.reduce((sum, p) => {
        const precio = getProductPrice(p);
        const stock = Number(p.stock) || 0;
        return sum + precio * stock;
      }, 0);
      return { categoria: cat.nombre, valor };
    }).filter((d) => d.valor > 0);

    return { valorTotal, totalUnidades, stockBajo, valorPorCategoria };
  }

  function getTablaInventario() {
    const productos = getFilteredProductos();
    const categorias = appData.categorias || [];

    return productos.map((p) => {
      const categoria = categorias.find((c) => String(c.id) === String(p.categoriaId));
      const precio = getProductPrice(p);
      const stock = Number(p.stock) || 0;
      const min = Number(p.stockMinimo) || 5;
      const valorizacion = precio * stock;

      let estado, estadoClass;
      if (stock <= 0) {
        estado = "Agotado";
        estadoClass = "badge--danger";
      } else if (stock <= min) {
        estado = "Crítico";
        estadoClass = "badge--danger";
      } else if (stock <= min * 2) {
        estado = "Reorden";
        estadoClass = "badge--warning";
      } else {
        estado = "Óptimo";
        estadoClass = "badge--success";
      }

      return {
        codigo: p.codigo,
        nombre: p.nombre,
        categoria: categoria?.nombre || "N/A",
        stock,
        costoUnitario: precio,
        valorizacion,
        estado,
        estadoClass,
      };
    });
  }

  function renderInventario() {
    renderKPIsInventario();
    renderGraficoInventario();
    renderTablaInventario();
  }

  function renderKPIsInventario() {
    const datos = getDatosInventario();
    const elValor = document.getElementById("invValorTotal");
    const elUnidades = document.getElementById("invTotalUnidades");
    const elStockBajo = document.getElementById("invStockBajo");

    if (elValor) elValor.textContent = AppCore.formatCurrency(datos.valorTotal);
    if (elUnidades) elUnidades.textContent = datos.totalUnidades.toLocaleString("es-PE");
    if (elStockBajo) elStockBajo.textContent = datos.stockBajo;
  }

  function renderGraficoInventario() {
    const canvas = document.getElementById("reportesChartInventario");
    if (!canvas || typeof Chart === "undefined") return;

    const datos = getDatosInventario().valorPorCategoria;

    if (chartInventarioInstance) {
      chartInventarioInstance.destroy();
    }

    const colores = [
      "rgba(13, 148, 136, 0.85)",
      "rgba(16, 185, 129, 0.85)",
      "rgba(13, 110, 253, 0.85)",
      "rgba(245, 158, 11, 0.85)",
      "rgba(139, 92, 246, 0.85)",
      "rgba(239, 68, 68, 0.85)",
    ];

    chartInventarioInstance = new Chart(canvas.getContext("2d"), {
      type: "doughnut",
      data: {
        labels: datos.map((d) => d.categoria),
        datasets: [{
          data: datos.map((d) => d.valor),
          backgroundColor: colores,
          borderWidth: 2,
          borderColor: "#ffffff",
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: {
            position: "right",
            labels: {
              padding: 16,
              usePointStyle: true,
              pointStyle: "circle",
              font: { size: 12 },
            },
          },
          tooltip: {
            callbacks: {
              label: (context) => {
                const total = context.dataset.data.reduce((a, b) => a + b, 0);
                const pct = total > 0 ? Math.round((context.parsed / total) * 100) : 0;
                return ` ${context.label}: S/ ${context.parsed.toLocaleString("es-PE")} (${pct}%)`;
              },
            },
          },
        },
      },
    });
  }

  function renderTablaInventario() {
    const tbody = document.getElementById("reportesTableBodyInventario");
    if (!tbody) return;
    const datos = getTablaInventario();

    if (datos.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7"><div class="empty-state"><i class="bi bi-inbox empty-state__icon"></i><p class="empty-state__text">No hay datos para mostrar</p></div></td></tr>`;
      return;
    }

    tbody.innerHTML = datos.map((d) => `
      <tr>
        <td class="text-center font-mono">${d.codigo}</td>
        <td class="text-left font-medium">${d.nombre}</td>
        <td class="text-left">${d.categoria}</td>
        <td class="text-right font-mono tabular-nums">${d.stock}</td>
        <td class="text-right font-mono tabular-nums">${AppCore.formatCurrency(d.costoUnitario)}</td>
        <td class="text-right font-mono tabular-nums">${AppCore.formatCurrency(d.valorizacion)}</td>
        <td class="text-center"><span class="badge ${d.estadoClass}">${d.estado}</span></td>
      </tr>`).join("");
  }

  // ---------------------------------------------------------------
  // REPORTE DE MOVIMIENTOS
  // ---------------------------------------------------------------
  function getDatosMovimientos() {
    return [...getFilteredMovimientos()]
      .sort((a, b) => new Date(b.fecha) - new Date(a.fecha));
  }

  function renderMovimientos() {
    const tbody = document.getElementById("reportesTableBodyMovimientos");
    if (!tbody) return;

    const movimientos = getDatosMovimientos();

    if (movimientos.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><i class="bi bi-inbox empty-state__icon"></i><p class="empty-state__text">No hay movimientos registrados</p></div></td></tr>`;
      return;
    }

    tbody.innerHTML = movimientos.map((m) => {
      const producto = (appData.productos || []).find((p) => String(p.id) === String(m.productoId));
      const tipoClass = m.tipo === "entrada" ? "badge--success" : "badge--danger";
      const tipoLabel = m.tipo === "entrada" ? "Entrada" : AppCore.capitalize(m.tipo || "Salida");
      return `
        <tr>
          <td class="text-center font-mono">${AppCore.formatDate(m.fecha)}</td>
          <td class="text-center"><span class="badge ${tipoClass}">${tipoLabel}</span></td>
          <td class="text-left font-medium">${producto?.nombre || "N/A"}</td>
          <td class="text-right font-mono tabular-nums">${m.cantidad}</td>
          <td class="text-left">${m.motivo || "-"}</td>
          <td class="text-left">${m.usuario || "Administrador"}</td>
        </tr>`;
    }).join("");
  }

  // ---------------------------------------------------------------
  // REPORTE DE RANKING
  // ---------------------------------------------------------------
  function getDatosRanking() {
    const productos = getFilteredProductos();
    const categorias = appData.categorias || [];
    const movimientos = getFilteredMovimientos("salida");

    return productos.map((p) => {
      const ventas = movimientos.filter((m) => String(m.productoId) === String(p.id));
      const unidades = ventas.reduce((sum, m) => sum + (Number(m.cantidad) || 0), 0);
      const precio = getProductPrice(p);
      const ingreso = ventas.reduce((sum, m) => sum + (Number(m.cantidad) || 0) * precio, 0);
      const categoria = categorias.find((c) => String(c.id) === String(p.categoriaId));
      return {
        codigo: p.codigo,
        nombre: p.nombre,
        categoria: categoria?.nombre || "N/A",
        unidades,
        ingreso,
      };
    }).filter((p) => p.unidades > 0).sort((a, b) => b.unidades - a.unidades);
  }

  function renderRanking() {
    const tbody = document.getElementById("reportesTableBodyRanking");
    if (!tbody) return;

    const ranking = getDatosRanking();

    if (ranking.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6"><div class="empty-state"><i class="bi bi-inbox empty-state__icon"></i><p class="empty-state__text">No hay datos para mostrar</p></div></td></tr>`;
      return;
    }

    tbody.innerHTML = ranking.map((p, i) => `
      <tr>
        <td class="text-center"><span class="badge ${i < 3 ? "badge--success" : "badge--neutral"}">#${i + 1}</span></td>
        <td class="text-center font-mono">${p.codigo}</td>
        <td class="text-left font-medium">${p.nombre}</td>
        <td class="text-left">${p.categoria}</td>
        <td class="text-right font-mono tabular-nums">${p.unidades}</td>
        <td class="text-right font-mono tabular-nums">${AppCore.formatCurrency(p.ingreso)}</td>
      </tr>`).join("");
  }

  // ---------------------------------------------------------------
  // Exportación
  // ---------------------------------------------------------------
  function exportarExcel() {
    let csv = "";
    if (tipoReporteActual === "ventas") {
      csv = "Categoría,Unidades Vendidas,Ingreso Estimado,Porcentaje\n";
      getDatosTablaVentas().forEach((d) => {
        csv += `${AppCore.escapeCSV(d.categoria)},${d.unidades},${d.ingreso},${d.porcentaje}%\n`;
      });
    } else if (tipoReporteActual === "inventario") {
      csv = "Código,Producto,Categoría,Stock,Costo Unitario,Valorización,Estado\n";
      getTablaInventario().forEach((d) => {
        csv += `${AppCore.escapeCSV(d.codigo)},${AppCore.escapeCSV(d.nombre)},${AppCore.escapeCSV(d.categoria)},${d.stock},${d.costoUnitario},${d.valorizacion},${AppCore.escapeCSV(d.estado)}\n`;
      });
    } else if (tipoReporteActual === "movimientos") {
      csv = "Fecha,Tipo,Producto,Cantidad,Motivo,Usuario\n";
      getDatosMovimientos().forEach((m) => {
        const producto = (appData.productos || []).find((p) => String(p.id) === String(m.productoId));
        csv += `${AppCore.escapeCSV(AppCore.formatDate(m.fecha))},${AppCore.escapeCSV(m.tipo)},${AppCore.escapeCSV(producto?.nombre || "N/A")},${m.cantidad || 0},${AppCore.escapeCSV(m.motivo || "-")},${AppCore.escapeCSV(m.usuario || "Administrador")}\n`;
      });
    } else if (tipoReporteActual === "ranking") {
      csv = "Posición,Código,Producto,Categoría,Unidades Vendidas,Ingreso Total\n";
      getDatosRanking().forEach((p, i) => {
        csv += `${i + 1},${AppCore.escapeCSV(p.codigo)},${AppCore.escapeCSV(p.nombre)},${AppCore.escapeCSV(p.categoria)},${p.unidades},${p.ingreso}\n`;
      });
    }
    AppCore.downloadCSV(csv, `reporte_${tipoReporteActual}.csv`);
    IndustrialToast.success(`Reporte de ${tipoReporteActual} exportado a CSV correctamente.`);
  }

  function exportarPDF() {
    window.print();
  }

  function renderVistaActual() {
    updatePeriodoLabels();
    if (tipoReporteActual === "ventas") renderVentas();
    else if (tipoReporteActual === "inventario") renderInventario();
    else if (tipoReporteActual === "movimientos") renderMovimientos();
    else if (tipoReporteActual === "ranking") renderRanking();
  }

  // ---------------------------------------------------------------
  // Eventos
  // ---------------------------------------------------------------
  btnExportarExcel?.addEventListener("click", exportarExcel);
  btnExportarPDF?.addEventListener("click", exportarPDF);
  filterFechaDesde?.addEventListener("change", renderVistaActual);
  filterFechaHasta?.addEventListener("change", renderVistaActual);
  filterMarca?.addEventListener("change", renderVistaActual);

  document.addEventListener("dataUpdated", () => {
    appData = AppCore.getStoredAppData();
    populateMarcas();
    initDateDefaults();
    renderVistaActual();
  });

  // ---------------------------------------------------------------
  // Inicialización
  // ---------------------------------------------------------------
  populateMarcas();
  initDateDefaults();
  setupReporteCards();
  renderVistaActual();
})();
