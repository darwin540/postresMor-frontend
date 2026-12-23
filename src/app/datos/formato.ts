const dos = (n: number) => String(n).padStart(2, '0');

export const fechaTexto = (d: Date): string => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;

/** Fecha local de hoy en formato YYYY-MM-DD (sin desfase por zona horaria). */
export function hoy(): string {
  return fechaTexto(new Date());
}

/** Fecha local dentro de `dias` días, en formato YYYY-MM-DD. */
export function enDias(dias: number, desde = new Date()): string {
  const d = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate() + dias);
  return fechaTexto(d);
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

export type TonoFecha = 'atrasado' | 'hoy' | 'pronto' | 'normal' | 'sin-fecha';

/** "Hoy", "Mañana", "Ayer", "Hace 3 días" o la fecha corta, con un tono para colorearla. */
export function fechaRelativa(
  fecha: string | null | undefined,
  referencia = hoy(),
): { texto: string; tono: TonoFecha } {
  if (!fecha) return { texto: 'Sin fecha', tono: 'sin-fecha' };
  const dias = Math.round((Date.parse(fecha) - Date.parse(referencia)) / 86_400_000);
  if (dias === 0) return { texto: 'Hoy', tono: 'hoy' };
  if (dias === 1) return { texto: 'Mañana', tono: 'pronto' };
  if (dias === -1) return { texto: 'Ayer', tono: 'atrasado' };
  if (dias < -1) return { texto: `Hace ${-dias} días`, tono: 'atrasado' };
  return { texto: fechaCorta(fecha), tono: dias <= 3 ? 'pronto' : 'normal' };
}

export function nuevoId(): string {
  return crypto.randomUUID();
}

/** "Ana María Gómez" → "AG". */
export function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/).filter(Boolean);
  const letras = partes.length > 1 ? partes[0][0] + partes[partes.length - 1][0] : (partes[0] ?? '?').slice(0, 2);
  return letras.toUpperCase();
}

const COLORES_AVATAR = ['#d6156f', '#4b1248', '#0f7f82', '#b5701b', '#8a2f86', '#1d7a50'];

/** Color estable por nombre, para que cada cliente tenga siempre el mismo. */
export function colorAvatar(texto: string): string {
  let h = 0;
  for (const c of texto) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORES_AVATAR[h % COLORES_AVATAR.length];
}

/** Número para wa.me: solo dígitos; si es un celular colombiano de 10 dígitos se antepone 57. */
export function numeroWhatsapp(telefono: string): string {
  const digitos = telefono.replace(/\D/g, '');
  return digitos.length === 10 && digitos.startsWith('3') ? '57' + digitos : digitos;
}

/** Enlace de WhatsApp con mensaje listo para enviar. */
export function enlaceWhatsapp(telefono: string, mensaje: string): string {
  return `https://wa.me/${numeroWhatsapp(telefono)}?text=${encodeURIComponent(mensaje)}`;
}

/** Un valor para una celda de CSV separado por ";": entre comillas si trae separadores, comillas o saltos. */
export function celdaCsv(valor: string | number): string {
  const texto = String(valor);
  return /[;"\r\n]/.test(texto) ? `"${texto.replace(/"/g, '""')}"` : texto;
}

export function primerNombre(nombre: string): string {
  return nombre.trim().split(/\s+/)[0] ?? nombre;
}
