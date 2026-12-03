type AuthFailure = {
  message?: string | null;
  code?: string | null;
  status?: number;
};

const MAX_LENGTH = 200;

/**
 * Deja en el servidor la causa de un login fallido; al usuario no se le
 * muestra. Parte viene de la URL: se recorta y JSON escapa los saltos.
 */
export function logAuthFailure(
  step: "inicio" | "proveedor" | "canje" | "vincular" | "desvincular" | "correo",
  { message, code, status }: AuthFailure,
) {
  const details = JSON.stringify({
    code: code?.slice(0, MAX_LENGTH / 2),
    status,
    message: message?.slice(0, MAX_LENGTH),
  });
  console.error(`Login (${step}): ${details}`);
}
