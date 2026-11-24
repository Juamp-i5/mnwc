export type SearchParams = Promise<
  Record<string, string | string[] | undefined>
>;

/** Un parámetro repetido llega como arreglo; se toma el primero. */
export function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}
