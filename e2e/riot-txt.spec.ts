import { expect, test } from "./fixtures";

const CODE = "ad318200-b369-415a-a4a0-73fc91ca28dd";

// Riot lo lee sin sesión para verificar el producto.
test("/riot.txt devuelve solo el código de verificación de Riot", async ({ request }) => {
  const response = await request.get("/riot.txt", { maxRedirects: 0 });
  expect(response.status()).toBe(200);
  expect(await response.text()).toBe(CODE);
});

// El enlace de Riot lleva "//"; Next lo redirige a "/riot.txt".
test("//riot.txt lleva al mismo código", async ({ request, baseURL }) => {
  // Con URL completa: "//riot.txt" sola se leería como el host riot.txt.
  const response = await request.get(`${baseURL}//riot.txt`);
  expect(response.url()).toBe(`${baseURL}/riot.txt`);
  expect(response.status()).toBe(200);
  expect(await response.text()).toBe(CODE);
});
