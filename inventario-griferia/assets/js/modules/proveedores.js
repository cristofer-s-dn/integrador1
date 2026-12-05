import { AppCore } from "../core/app-core.js";
import { LayoutManager } from "../core/layout.js";
import { ActionSheet } from "../core/action-sheet.js";
import { Validations } from "../core/validations.js";
import { IndustrialToast, IndustrialDialog } from "../core/industrial-ui.js";

(function initProveedoresModule() {
  const appCore = new AppCore();
  const layoutManager = new LayoutManager();
  const actionSheet = new ActionSheet();

  appCore.initAuthGuard();
  layoutManager.init();

  let appData = AppCore.loadAppData();
  AppCore.loadSampleDataIfEmpty(appData);

  const tbody = document.getElementById("proveedoresTableBody");
  const btnNuevoProveedor = document.getElementById("btnNuevoProveedor");
  const modalProveedor = document.getElementById("modalProveedor");
  const modalProveedorCerrar = document.getElementById("modalProveedorCerrar");
  const btnCancelarProveedor = document.getElementById("btnCancelarProveedor");
  const formProveedor = document.getElementById("formProveedor");
  const modalProveedorTitulo = document.getElementById("modalProveedorTitulo");

  let editingId = null;

  function renderProveedores() {
    if (!tbody) return;
    if (appData.proveedores.length === 0) {
      tbody.innerHTML = `
        <tr><td colspan="6">
          <div class="empty-state">
            <i class="bi bi-truck empty-state__icon"></i>
            <p class="empty-state__text">No hay proveedores registrados</p>
          </div>
        </td></tr>`;
      return;
    }

    tbody.innerHTML = appData.proveedores
      .map((p) => `
        <tr>
          <td class="text-left font-medium text-slate-900">${p.nombre}</td>
          <td class="text-left">${p.contacto || "—"}</td>
          <td class="text-center font-mono text-muted">${p.telefono || "—"}</td>
          <td class="text-left text-muted">${p.email || "—"}</td>
          <td class="text-left text-muted">${p.direccion || "—"}</td>
          <td class="text-center">
            <button class="btn btn-sm btn-outline" data-action="view" data-id="${p.id}"><i class="bi bi-eye"></i> Ver</button>
          </td>
        </tr>`)
      .join("");
  }

  function openModal(proveedor = null) {
    editingId = proveedor ? proveedor.id : null;
    if (modalProveedorTitulo) modalProveedorTitulo.textContent = proveedor ? "Editar Proveedor" : "Nuevo Proveedor";
    formProveedor?.reset();
    if (proveedor) {
      document.getElementById("inputNombreProveedor").value = proveedor.nombre || "";
      document.getElementById("inputContactoProveedor").value = proveedor.contacto || "";
      document.getElementById("inputTelefonoProveedor").value = proveedor.telefono || "";
      document.getElementById("inputEmailProveedor").value = proveedor.email || "";
      document.getElementById("inputDireccionProveedor").value = proveedor.direccion || "";
    }
    modalProveedor?.classList.add("is-open");
    document.body.classList.add("overflow-hidden");
  }

  function closeModal() {
    modalProveedor?.classList.remove("is-open");
    document.body.classList.remove("overflow-hidden");
    editingId = null;
  }

  formProveedor?.addEventListener("submit", (e) => {
    e.preventDefault();
    const formData = new FormData(formProveedor);
    const nombre = (formData.get("nombre") || "").trim();
    const contacto = (formData.get("contacto") || "").trim();
    const telefono = (formData.get("telefono") || "").trim();
    const email = (formData.get("email") || "").trim();
    const direccion = (formData.get("direccion") || "").trim();

    const error = Validations.firstError([
      [Validations.required(nombre, 3), "El nombre del proveedor es obligatorio (mínimo 3 caracteres)."],
      [Validations.required(contacto), "El contacto es obligatorio."],
      [Validations.isPhone(telefono), "El teléfono debe tener entre 7 y 15 dígitos."],
      [!email || Validations.isEmail(email), "El email no tiene un formato válido."],
    ]);
    if (error) {
      IndustrialToast.error(error);
      return;
    }

    const proveedor = { id: editingId || AppCore.generateId(), nombre, contacto, telefono, email, direccion };

    if (editingId) {
      const idx = appData.proveedores.findIndex((p) => p.id === editingId);
      if (idx !== -1) appData.proveedores[idx] = proveedor;
      IndustrialToast.success(`Proveedor "${nombre}" actualizado.`);
    } else {
      appData.proveedores.push(proveedor);
      IndustrialToast.success(`Proveedor "${nombre}" registrado.`);
    }

    AppCore.saveAppData(appData);
    closeModal();
    renderProveedores();
    document.dispatchEvent(new CustomEvent("dataUpdated"));
  });

  tbody?.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const id = btn.dataset.id;
    const action = btn.dataset.action;
    const proveedor = appData.proveedores.find((p) => p.id === id);
    if (!proveedor) return;

    if (action === "view") {
      actionSheet.open({
        title: proveedor.nombre,
        fields: [
          { label: "Contacto", value: proveedor.contacto },
          { label: "Teléfono", value: proveedor.telefono },
          { label: "Email", value: proveedor.email },
          { label: "Dirección", value: proveedor.direccion },
        ],
        onEdit: () => openModal(proveedor),
        onDelete: async () => {
          const confirmado = await IndustrialDialog.confirm({
            title: "Eliminar Proveedor",
            message: `¿Estás seguro de que deseas eliminar al proveedor "${proveedor.nombre}"?`,
            confirmText: "Eliminar Proveedor",
            confirmVariant: "danger",
            details: [
              { label: "Proveedor", value: proveedor.nombre },
              { label: "Contacto", value: proveedor.contacto || "—" },
              { label: "Teléfono", value: proveedor.telefono || "—" },
            ],
          });

          if (confirmado) {
            appData.proveedores = appData.proveedores.filter((p) => p.id !== id);
            AppCore.saveAppData(appData);
            IndustrialToast.success(`Proveedor "${proveedor.nombre}" eliminado.`);
            renderProveedores();
            document.dispatchEvent(new CustomEvent("dataUpdated"));
          }
        },
      });
    }
  });

  btnNuevoProveedor?.addEventListener("click", () => openModal());
  modalProveedorCerrar?.addEventListener("click", closeModal);
  btnCancelarProveedor?.addEventListener("click", closeModal);

  document.addEventListener("dataUpdated", () => {
    appData = AppCore.getStoredAppData();
    renderProveedores();
  });

  renderProveedores();
})();
