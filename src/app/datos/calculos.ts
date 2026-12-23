import type { Cliente, MetodoPago, Pago, Pedido, Produccion, Producto, Sincronizable } from './modelos';
import { nombreMetodo } from './modelos';

/** Cuentas del negocio. Funciones puras: funcionan sin conexión y son fáciles de probar. */

export const vivos = <T extends Sincronizable>(lista: T[]): T[] => lista.filter((r) => !r.eliminado);

export const totalPedido = (p: Pedido): number => p.items.reduce((suma, i) => suma + i.cantidad * i.precioUnitario, 0);

export const cantidadPedido = (p: Pedido): number => p.items.reduce((suma, i) => suma + i.cantidad, 0);

/** Total pagado por pedido (ignora pagos eliminados). */
export function pagadoPorPedido(pagos: Pago[]): Map<string, number> {
  const mapa = new Map<string, number>();
  for (const pago of vivos(pagos)) {
    mapa.set(pago.pedidoId, (mapa.get(pago.pedidoId) ?? 0) + pago.monto);
  }
  return mapa;
}

/** Lo que falta por cobrar de un pedido. Un pedido cancelado no se cobra. */
export function saldoPedido(p: Pedido, pagado: number): number {
  return p.estado === 'CANCELADO' ? 0 : Math.max(0, totalPedido(p) - pagado);
}

export interface InventarioProducto {
  producto: Producto;
  /** Lasañas hechas que siguen en casa: producido − entregado. */
  hechas: number;
  /** Comprometidas en pedidos pendientes. */
  encargadas: number;
  /** Hechas − encargadas. Negativo = hay que cocinar más. */
  disponibles: number;
}

export function inventario(productos: Producto[], producciones: Produccion[], pedidos: Pedido[]): InventarioProducto[] {
  const producido = new Map<string, number>();
  for (const m of vivos(producciones)) {
    producido.set(m.productoId, (producido.get(m.productoId) ?? 0) + m.cantidad);
  }
  const entregado = new Map<string, number>();
  const encargado = new Map<string, number>();
  for (const p of vivos(pedidos)) {
    const destino = p.estado === 'ENTREGADO' ? entregado : p.estado === 'PENDIENTE' ? encargado : null;
    if (!destino) continue;
    for (const i of p.items) {
      destino.set(i.productoId, (destino.get(i.productoId) ?? 0) + i.cantidad);
    }
  }
  return vivos(productos)
    .map((producto) => {
      const hechas = (producido.get(producto.id) ?? 0) - (entregado.get(producto.id) ?? 0);
      const encargadas = encargado.get(producto.id) ?? 0;
      return { producto, hechas, encargadas, disponibles: hechas - encargadas };
    })
    .filter((f) => f.producto.activo || f.hechas !== 0 || f.encargadas !== 0)
    .sort((a, b) => a.producto.nombre.localeCompare(b.producto.nombre));
}

export interface Deudor {
  cliente: Cliente;
  saldo: number;
  pedidos: number;
}

/** Clientes con saldo pendiente, de mayor a menor deuda. */
export function deudores(clientes: Cliente[], pedidos: Pedido[], pagos: Pago[]): Deudor[] {
  const pagado = pagadoPorPedido(pagos);
  const porCliente = new Map<string, { saldo: number; pedidos: number }>();
  for (const p of vivos(pedidos)) {
    const saldo = saldoPedido(p, pagado.get(p.id) ?? 0);
    if (saldo <= 0) continue;
    const acum = porCliente.get(p.clienteId) ?? { saldo: 0, pedidos: 0 };
    acum.saldo += saldo;
    acum.pedidos += 1;
    porCliente.set(p.clienteId, acum);
  }
  const resultado: Deudor[] = [];
  for (const cliente of clientes) {
    const acum = porCliente.get(cliente.id);
    if (acum) resultado.push({ cliente, ...acum });
  }
  return resultado.sort((a, b) => b.saldo - a.saldo);
}

export interface Resumen {
  hechas: number;
  encargadas: number;
  /** Sin encargar, listas para vender. */
  libres: number;
  /** Lo que hay que cocinar para cumplir los pedidos. */
  faltan: number;
  porCobrar: number;
}

export function resumen(inv: InventarioProducto[], deudas: Deudor[]): Resumen {
  const hechas = inv.reduce((s, f) => s + f.hechas, 0);
  const encargadas = inv.reduce((s, f) => s + f.encargadas, 0);
  return {
    hechas,
    encargadas,
    // Producto por producto: que sobren de pollo no tapa que falten de boloñesa.
    libres: inv.reduce((s, f) => s + Math.max(0, f.disponibles), 0),
    faltan: inv.reduce((s, f) => s + Math.max(0, -f.disponibles), 0),
    porCobrar: deudas.reduce((s, d) => s + d.saldo, 0),
  };
}

export interface PedidoConSaldo {
  id: string;
  saldo: number;
  /** Para ordenar: se paga primero lo más antiguo. */
  fecha: string;
}

/**
 * Reparte un pago de un cliente entre sus pedidos con saldo, del más antiguo al más nuevo.
 * Lo que sobre (si paga de más) se suma al último pedido para no perder el registro del dinero.
 */
export function repartirPago(monto: number, pedidos: PedidoConSaldo[]): { pedidoId: string; monto: number }[] {
  const conSaldo = pedidos.filter((p) => p.saldo > 0).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const reparto: { pedidoId: string; monto: number }[] = [];
  let resto = monto;
  for (const p of conSaldo) {
    if (resto <= 0) break;
    const parte = Math.min(resto, p.saldo);
    reparto.push({ pedidoId: p.id, monto: parte });
    resto -= parte;
  }
  if (resto > 0 && reparto.length > 0) reparto[reparto.length - 1].monto += resto;
  return reparto;
}

export interface UnidadProducto {
  productoId: string;
  nombre: string;
  unidades: number;
  ventas: number;
}

export interface CobradoMetodo {
  metodo: MetodoPago;
  nombre: string;
  monto: number;
}

export interface InformeMes {
  /** YYYY-MM */
  mes: string;
  ventas: number;
  unidades: number;
  cobrado: number;
  porCobrar: number;
  porProducto: UnidadProducto[];
  porMetodo: CobradoMetodo[];
}

/** mes en formato YYYY-MM. Ventas = pedidos ENTREGADOS del mes (por fecha de entrega o de pedido). */
export function informeMes(
  productos: Producto[],
  pedidos: Pedido[],
  pagos: Pago[],
  mes: string,
): InformeMes {
  const nombres = new Map(vivos(productos).map((p) => [p.id, p.nombre]));
  const delMes = vivos(pedidos).filter((p) => {
    const fecha = p.fechaEntrega || p.fechaPedido;
    return fecha.startsWith(mes) && p.estado === 'ENTREGADO';
  });
  const pagado = pagadoPorPedido(pagos);

  let ventas = 0;
  let unidades = 0;
  let porCobrar = 0;
  const acumProducto = new Map<string, { unidades: number; ventas: number }>();

  for (const p of delMes) {
    const total = totalPedido(p);
    ventas += total;
    porCobrar += saldoPedido(p, pagado.get(p.id) ?? 0);
    for (const i of p.items) {
      unidades += i.cantidad;
      const acum = acumProducto.get(i.productoId) ?? { unidades: 0, ventas: 0 };
      acum.unidades += i.cantidad;
      acum.ventas += i.cantidad * i.precioUnitario;
      acumProducto.set(i.productoId, acum);
    }
  }

  // Cobrado = dinero que entró en el mes (según fecha del pago).
  // El pago de un pedido borrado no cuenta: ya no hay pedido donde revisarlo.
  const borrados = new Set(pedidos.filter((p) => p.eliminado).map((p) => p.id));
  const porMetodoMap = new Map<MetodoPago, number>();
  let cobrado = 0;
  for (const pago of vivos(pagos)) {
    if (!pago.fecha.startsWith(mes) || borrados.has(pago.pedidoId)) continue;
    cobrado += pago.monto;
    porMetodoMap.set(pago.metodo, (porMetodoMap.get(pago.metodo) ?? 0) + pago.monto);
  }

  const porProducto: UnidadProducto[] = [...acumProducto.entries()]
    .map(([productoId, a]) => ({
      productoId,
      nombre: nombres.get(productoId) ?? 'Producto',
      unidades: a.unidades,
      ventas: a.ventas,
    }))
    .sort((a, b) => b.unidades - a.unidades);

  const porMetodo: CobradoMetodo[] = [...porMetodoMap.entries()]
    .map(([metodo, monto]) => ({ metodo, nombre: nombreMetodo(metodo), monto }))
    .sort((a, b) => b.monto - a.monto);

  return { mes, ventas, unidades, cobrado, porCobrar, porProducto, porMetodo };
}
