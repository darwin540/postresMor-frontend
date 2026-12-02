/** Modelos que se guardan en el celular y se sincronizan con el backend (mismos nombres de campo). */

export interface Sincronizable {
  /** UUID generado en el celular. */
  id: string;
  /** Hora ISO de la última edición; en conflictos gana la más reciente. */
  actualizadoEn: string;
  /** Borrado lógico: así el borrado también viaja al servidor. */
  eliminado: boolean;
}

export interface Producto extends Sincronizable {
  nombre: string;
  precio: number;
  activo: boolean;
}

export interface Cliente extends Sincronizable {
  nombre: string;
  telefono?: string | null;
  notas?: string | null;
}

export type EstadoPedido = 'PENDIENTE' | 'ENTREGADO' | 'CANCELADO';

export interface PedidoItem {
  id: string;
  productoId: string;
  cantidad: number;
  /** Precio al momento del encargo. */
  precioUnitario: number;
}

export interface Pedido extends Sincronizable {
  clienteId: string;
  /** Fecha local YYYY-MM-DD. */
  fechaPedido: string;
  fechaEntrega?: string | null;
  estado: EstadoPedido;
  notas?: string | null;
  items: PedidoItem[];
}

export type MetodoPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'NEQUI' | 'DAVIPLATA' | 'TARJETA' | 'OTRO';

export const METODOS_PAGO: readonly { valor: MetodoPago; nombre: string }[] = [
  { valor: 'EFECTIVO', nombre: 'Efectivo' },
  { valor: 'NEQUI', nombre: 'Nequi' },
  { valor: 'DAVIPLATA', nombre: 'Daviplata' },
  { valor: 'TRANSFERENCIA', nombre: 'Transferencia' },
  { valor: 'TARJETA', nombre: 'Tarjeta' },
  { valor: 'OTRO', nombre: 'Otro' },
];

export function nombreMetodo(metodo: MetodoPago): string {
  return METODOS_PAGO.find((m) => m.valor === metodo)?.nombre ?? metodo;
}

export interface Pago extends Sincronizable {
  pedidoId: string;
  monto: number;
  metodo: MetodoPago;
  fecha: string;
  notas?: string | null;
}

export type TipoProduccion = 'PRODUCCION' | 'AJUSTE';

/** Lasañas hechas (cantidad positiva) o un ajuste como merma (negativo). */
export interface Produccion extends Sincronizable {
  productoId: string;
  cantidad: number;
  tipo: TipoProduccion;
  fecha: string;
  notas?: string | null;
}

export interface Datos {
  productos: Producto[];
  clientes: Cliente[];
  pedidos: Pedido[];
  pagos: Pago[];
  producciones: Produccion[];
}

export type Coleccion = keyof Datos;

export const COLECCIONES: readonly Coleccion[] = ['productos', 'clientes', 'pedidos', 'pagos', 'producciones'];

/** Lo que viaja en /api/sync, en ambas direcciones. */
export interface CambiosSync extends Partial<Datos> {
  servidorHora?: string;
}

/** Respuesta del POST /api/sync cuando un registro del lote no se pudo guardar. */
export interface RegistroRechazado {
  coleccion: string;
  id: string;
  motivo: string;
}

export interface ResultadoSync {
  guardados: number;
  rechazados?: RegistroRechazado[];
}

export function datosVacios(): Datos {
  return { productos: [], clientes: [], pedidos: [], pagos: [], producciones: [] };
}
