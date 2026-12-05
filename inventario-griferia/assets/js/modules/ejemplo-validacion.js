const form = document.getElementById("formDemo");
const result = document.getElementById("demoResult");

if (form && result) {
  form.addEventListener("submit", (e) => {
    e.preventDefault();

    const data = Object.fromEntries(new FormData(form).entries());
    const incompletos = Object.entries(data).filter(([, v]) => !String(v).trim());

    result.classList.add("is-visible");
    if (incompletos.length) {
      result.classList.add("demo-result--error");
      result.innerHTML =
        "<strong>Campos obligatorios vacíos:</strong> " +
        incompletos.map(([k]) => k).join(", ");
      return;
    }

    result.classList.remove("demo-result--error");
    result.innerHTML =
      "<strong>Registro válido:</strong><br />" +
      `Nombres: ${data.nombres}<br />` +
      `Apellidos: ${data.apellidos}<br />` +
      `Cantidad: ${data.cantidad}<br />` +
      `Precio: S/ ${data.precio}<br />` +
      `Usuario o Correo: ${data.identificador}<br />` +
      `Correo: ${data.correo}`;
  });
}
