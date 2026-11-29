const dos = (n: number) => String(n).padStart(2, '0');

/** Fecha local de hoy en formato YYYY-MM-DD (sin desfase por zona horaria). */
export function hoy(): string {
  const d = new Date();
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

const formatoDinero = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
});

export function dinero(valor: number): string {
  return formatoDinero.format(valor);
}

const formatoFecha = new Intl.DateTimeFormat('es-CO', { weekday: 'short', day: 'numeric', month: 'short' });

/** "2026-11-30" → "lun, 30 nov". */
export function fechaCorta(fecha: string | null | undefined): string {
  if (!fecha) return 'Sin fecha';
  const [a, m, d] = fecha.split('-').map(Number);
  return formatoFecha.format(new Date(a, m - 1, d));
}

export function nuevoId(): string {
  return crypto.randomUUID();
}
