import { computed, inject, Injectable } from '@angular/core';

import { Almacen } from './almacen.service';
import {
  cantidadPedido,
  deudores,
  inventario,
  pagadoPorPedido,
  resumen,
  saldoPedido,
  totalPedido,
  vivos,
} from './calculos';
import type { Cliente, Pago, Pedido } from './modelos';

export interface PedidoVista {
  pedido: Pedido;
  cliente?: Cliente;
  cantidad: number;
  total: number;
  pagado: number;
  saldo: number;
}

/** Vistas calculadas del negocio. Se recalculan solas cuando cambia algo en el Almacen. */
@Injectable({ providedIn: 'root' })
export class Negocio {
  private readonly almacen = inject(Almacen);

  readonly productos = computed(() => vivos(this.almacen.productos()).sort((a, b) => a.nombre.localeCompare(b.nombre)));
  readonly productosActivos = computed(() => this.productos().filter((p) => p.activo));
  readonly clientes = computed(() => vivos(this.almacen.clientes()).sort((a, b) => a.nombre.localeCompare(b.nombre)));
  readonly pagos = computed(() => vivos(this.almacen.pagos()));
  readonly producciones = computed(() =>
    vivos(this.almacen.producciones()).sort(
      (a, b) => b.fecha.localeCompare(a.fecha) || b.actualizadoEn.localeCompare(a.actualizadoEn),
    ),
  );

  readonly inventario = computed(() =>
    inventario(this.almacen.productos(), this.almacen.producciones(), this.almacen.pedidos()),
  );
  readonly deudores = computed(() => deudores(this.clientes(), this.almacen.pedidos(), this.almacen.pagos()));
  readonly resumen = computed(() => resumen(this.inventario(), this.deudores()));

  /** Pedidos con cliente, total y saldo. Pendientes primero, por fecha de entrega. */
  readonly pedidos = computed<PedidoVista[]>(() => {
    const pagado = pagadoPorPedido(this.almacen.pagos());
    const clientes = new Map(this.almacen.clientes().map((c) => [c.id, c]));
    return vivos(this.almacen.pedidos())
      .map((pedido) => {
        const p = pagado.get(pedido.id) ?? 0;
        return {
          pedido,
          cliente: clientes.get(pedido.clienteId),
          cantidad: cantidadPedido(pedido),
          total: totalPedido(pedido),
          pagado: p,
          saldo: saldoPedido(pedido, p),
        };
      })
      .sort((a, b) => ordenPedido(a.pedido, b.pedido));
  });

  nombreProducto(id: string): string {
    return this.almacen.buscar('productos', id)?.nombre ?? 'Producto borrado';
  }

  pagosDe(pedidoId: string): Pago[] {
    return this.pagos()
      .filter((p) => p.pedidoId === pedidoId)
      .sort((a, b) => a.fecha.localeCompare(b.fecha));
  }
}

const PRIORIDAD = { PENDIENTE: 0, ENTREGADO: 1, CANCELADO: 2 } as const;

function ordenPedido(a: Pedido, b: Pedido): number {
  if (a.estado !== b.estado) return PRIORIDAD[a.estado] - PRIORIDAD[b.estado];
  const fa = a.fechaEntrega ?? '9999';
  const fb = b.fechaEntrega ?? '9999';
  // Pendientes: la entrega más próxima primero. Los demás: lo más reciente primero.
  return a.estado === 'PENDIENTE' ? fa.localeCompare(fb) : fb.localeCompare(fa);
}
