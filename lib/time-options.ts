// Horas para elegir en un select: cada 15 minutos del día.

const STEP_MINUTES = 15;
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * "00:00", "00:15" … "23:45". Si `current` (una hora ya guardada) no cae en
 * esos pasos, se agrega en su lugar para no cambiarla sin que se note.
 */
export function timeOptions(current?: string): string[] {
  const times: string[] = [];
  for (let minutes = 0; minutes < 24 * 60; minutes += STEP_MINUTES) {
    times.push(`${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`);
  }
  if (current && /^\d{2}:\d{2}$/.test(current) && !times.includes(current)) {
    times.push(current);
    times.sort();
  }
  return times;
}
