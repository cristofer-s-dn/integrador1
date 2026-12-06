export async function getCsrfToken() {
  const response = await fetch("/api/csrf-token", { cache: "no-store" });
  if (!response.ok) {
    throw new Error(`No se pudo obtener el token CSRF (HTTP ${response.status}).`);
  }

  const body = await response.json();
  if (!body || typeof body.csrfToken !== "string" || !body.csrfToken) {
    throw new Error("El servidor devolvió un token CSRF inválido.");
  }

  return body.csrfToken;
}
