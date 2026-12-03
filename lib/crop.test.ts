import { describe, expect, it } from "vitest";
import { cropRect, initialCrop, MAX_ZOOM, outputSize, panCrop, zoomCrop } from "@/lib/crop";

const wide = { width: 800, height: 400 };
const tall = { width: 300, height: 600 };

describe("initialCrop", () => {
  it("toma el cuadrado más grande, centrado, de una imagen horizontal", () => {
    expect(cropRect(wide, 1, initialCrop(wide))).toEqual({ x: 200, y: 0, width: 400, height: 400 });
  });

  it("toma el cuadrado más grande, centrado, de una imagen vertical", () => {
    expect(cropRect(tall, 1, initialCrop(tall))).toEqual({ x: 0, y: 150, width: 300, height: 300 });
  });

  it("respeta otras proporciones, como una portada de 3 a 1", () => {
    const square = { width: 1200, height: 1200 };
    expect(cropRect(square, 3, initialCrop(square))).toEqual({
      x: 0,
      y: 400,
      width: 1200,
      height: 400,
    });
  });
});

describe("zoomCrop", () => {
  it("al acercar recorta un área más chica alrededor del mismo centro", () => {
    const state = zoomCrop(wide, 1, initialCrop(wide), 2);
    expect(cropRect(wide, 1, state)).toEqual({ x: 300, y: 100, width: 200, height: 200 });
  });

  it("no aleja más que la imagen completa ni acerca más del máximo", () => {
    expect(zoomCrop(wide, 1, initialCrop(wide), 0.2).zoom).toBe(1);
    expect(zoomCrop(wide, 1, initialCrop(wide), 99).zoom).toBe(MAX_ZOOM);
  });

  it("al alejar junto a un borde, el recorte sigue dentro de la imagen", () => {
    const zoomed = zoomCrop(wide, 1, initialCrop(wide), 2);
    const atLeft = panCrop(wide, 1, zoomed, 10_000, 0, 200);
    const rect = cropRect(wide, 1, zoomCrop(wide, 1, atLeft, 1));
    expect(rect.x).toBe(0);
    expect(rect.x + rect.width).toBeLessThanOrEqual(wide.width);
  });
});

describe("panCrop", () => {
  it("arrastrar a la derecha muestra lo que está a la izquierda, en px de la imagen", () => {
    // El recorte de 400 px se ve en un cuadro de 200: cada px de pantalla son 2.
    const state = panCrop(wide, 1, initialCrop(wide), 50, 0, 200);
    expect(cropRect(wide, 1, state).x).toBe(100);
  });

  it("no deja que el recorte salga de la imagen", () => {
    const right = cropRect(wide, 1, panCrop(wide, 1, initialCrop(wide), -10_000, 0, 200));
    expect(right.x + right.width).toBe(wide.width);
    const top = cropRect(tall, 1, panCrop(tall, 1, initialCrop(tall), 0, 10_000, 200));
    expect(top.y).toBe(0);
  });
});

describe("outputSize", () => {
  it("reduce un recorte grande al ancho máximo", () => {
    expect(outputSize({ x: 0, y: 0, width: 1000, height: 1000 }, 400)).toEqual({
      width: 400,
      height: 400,
    });
  });

  it("no agranda un recorte chico", () => {
    expect(outputSize({ x: 0, y: 0, width: 150, height: 50 }, 1200)).toEqual({
      width: 150,
      height: 50,
    });
  });
});
