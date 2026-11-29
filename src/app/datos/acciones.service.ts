import { inject, Injectable } from '@angular/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { ToastController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { checkmarkCircle } from 'ionicons/icons';

import { Almacen } from './almacen.service';
import { repartirPago } from './calculos';
import { dinero, hoy, nuevoId, primerNombre } from './formato';
import type { MetodoPago, Pedido, TipoProduccion } from './modelos';
import { Negocio } from './negocio.service';

/**
 * Acciones de un toque. Cada una guarda, vibra suave y muestra un aviso con "Deshacer",
 * así un toque equivocado nunca cuesta datos.
 */
@Injectable({ providedIn: 'root' })
export class Acciones {
  private readonly almacen = inject(Almacen);
  private readonly negocio = inject(Negocio);
  private readonly toasts = inject(ToastController);

  constructor() {
    addIcons({ checkmarkCircle });
  }

  async cambiarEstado(pedido: Pedido, estado: Pedido['estado']): Promise<void> {
    const antes = { ...pedido };
    await this.almacen.guardar('pedidos', { ...pedido, estado });
    const cliente = primerNombre(this.almacen.buscar('clientes', pedido.clienteId)?.nombre ?? 'el cliente');
    const texto = {
      ENTREGADO: `Pedido de ${cliente} entregado`,
      PENDIENTE: `Pedido de ${cliente} vuelve a pendiente`,
      CANCELADO: `Pedido de ${cliente} cancelado`,
    }[estado];
    await this.avisar(texto, () => this.almacen.guardar('pedidos', antes));
  }

  async registrarProduccion(productoId: string, cantidad: number, tipo: TipoProduccion, notas?: string): Promise<void> {
    if (!cantidad) return;
    const registro = await this.almacen.guardar('producciones', {
      id: nuevoId(),
      productoId,
      cantidad,
      tipo,
      fecha: hoy(),
      notas: notas?.trim() || null,
    });
    const nombre = this.negocio.nombreProducto(productoId);
    const texto = tipo === 'PRODUCCION' ? `+${cantidad} ${nombre} al inventario` : `${cantidad} ${nombre} (ajuste)`;
    await this.avisar(texto, () => this.almacen.eliminar('producciones', registro.id));
  }

  async registrarPago(pedidoId: string, monto: number, metodo: MetodoPago): Promise<void> {
    const pago = await this.almacen.guardar('pagos', {
      id: nuevoId(),
      pedidoId,
      monto,
      metodo,
      fecha: hoy(),
      notas: null,
    });
    await this.avisar(`Pago de ${dinero(monto)} guardado`, () => this.almacen.eliminar('pagos', pago.id));
  }

  /** Un cliente paga lo que debe (o una parte): se reparte entre sus pedidos, del más antiguo al más nuevo. */
  async registrarPagoCliente(clienteId: string, monto: number, metodo: MetodoPago): Promise<void> {
    const pedidos = this.negocio
      .pedidos()
      .filter((v) => v.pedido.clienteId === clienteId)
      .map((v) => ({ id: v.pedido.id, saldo: v.saldo, fecha: v.pedido.fechaEntrega ?? v.pedido.fechaPedido }));
    const ids: string[] = [];
    for (const parte of repartirPago(monto, pedidos)) {
      const pago = await this.almacen.guardar('pagos', {
        id: nuevoId(),
        pedidoId: parte.pedidoId,
        monto: parte.monto,
        metodo,
        fecha: hoy(),
        notas: null,
      });
      ids.push(pago.id);
    }
    if (ids.length === 0) return;
    await this.avisar(`Pago de ${dinero(monto)} guardado`, async () => {
      for (const id of ids) await this.almacen.eliminar('pagos', id);
    });
  }

  async vibrar(): Promise<void> {
    try {
      await Haptics.impact({ style: ImpactStyle.Light });
    } catch {
      // En el navegador puede no haber vibración; no importa.
    }
  }

  /** Aviso abajo de la pantalla, con botón para deshacer. */
  async avisar(mensaje: string, deshacer?: () => Promise<unknown>): Promise<void> {
    void this.vibrar();
    await this.toasts.dismiss().catch(() => undefined);
    const toast = await this.toasts.create({
      message: mensaje,
      duration: 3500,
      position: 'bottom',
      positionAnchor: 'barra-pestanas',
      color: 'secondary',
      icon: 'checkmark-circle',
      buttons: deshacer ? [{ text: 'Deshacer', role: 'cancel', handler: () => void deshacer() }] : undefined,
    });
    await toast.present();
  }
}
