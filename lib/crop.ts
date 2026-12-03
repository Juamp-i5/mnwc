// Recorte de una imagen antes de subirla: qué parte se ve y se guarda.
// Todo en px de la imagen original, sin depender de la pantalla.

export type Size = { width: number; height: number };
export type Rect = Size & { x: number; y: number };
/** El centro del recorte, en px de la imagen, y cuánto se acerca. */
export type CropState = { x: number; y: number; zoom: number };

export const MAX_ZOOM = 4;
/** El archivo original puede pesar más: lo que se sube es el recorte. */
export const SOURCE_MAX_BYTES = 10_485_760;

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), max);
}

/** El tamaño del recorte: a zoom 1, el más grande con esa proporción que cabe. */
function cropSize(image: Size, aspect: number, zoom: number): Size {
  const full =
    image.width / image.height > aspect
      ? { width: image.height * aspect, height: image.height }
      : { width: image.width, height: image.width / aspect };
  return { width: full.width / zoom, height: full.height / zoom };
}

/** Deja el zoom en su rango y el recorte dentro de la imagen. */
function clampCrop(image: Size, aspect: number, state: CropState): CropState {
  const zoom = clamp(state.zoom, 1, MAX_ZOOM);
  const { width, height } = cropSize(image, aspect, zoom);
  return {
    x: clamp(state.x, width / 2, image.width - width / 2),
    y: clamp(state.y, height / 2, image.height - height / 2),
    zoom,
  };
}

export function initialCrop(image: Size): CropState {
  return { x: image.width / 2, y: image.height / 2, zoom: 1 };
}

/** La parte de la imagen que se guarda. */
export function cropRect(image: Size, aspect: number, state: CropState): Rect {
  const { x, y, zoom } = clampCrop(image, aspect, state);
  const { width, height } = cropSize(image, aspect, zoom);
  return { x: x - width / 2, y: y - height / 2, width, height };
}

export function zoomCrop(image: Size, aspect: number, state: CropState, zoom: number): CropState {
  return clampCrop(image, aspect, { ...state, zoom });
}

/** Mueve la imagen `dx`, `dy` px de pantalla en un cuadro de `viewportWidth` px. */
export function panCrop(
  image: Size,
  aspect: number,
  state: CropState,
  dx: number,
  dy: number,
  viewportWidth: number,
): CropState {
  const scale = cropSize(image, aspect, state.zoom).width / viewportWidth;
  return clampCrop(image, aspect, {
    ...state,
    x: state.x - dx * scale,
    y: state.y - dy * scale,
  });
}

/** El tamaño de la imagen final: nunca más ancha que `maxWidth` ni que el recorte. */
export function outputSize(rect: Rect, maxWidth: number): Size {
  const width = Math.round(Math.min(rect.width, maxWidth));
  return { width, height: Math.round((width * rect.height) / rect.width) };
}
