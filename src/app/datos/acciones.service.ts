import { inject, Injectable } from '@angular/core';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { AlertController, ToastController } from '@ionic/angular';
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
  private readonly alertas = inject(AlertController);

  constructor() {
    addIcons({ checkmarkCircle });
  }

  async cambiarEstado(pedido: Pedido, estado: Pedido['estado']): Promise<void> {
    if (estado === 'ENTREGADO' && pedido.estado !== 'ENTREGADO') {
      const faltantes = this.faltantesAlEntregar(pedido);
      if (faltantes.length > 0 && !(await this.confirmarEntregaSinStock(faltantes))) {
        return;
      }
    }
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

  /** Hechas actuales vs lo que pide el pedido (por producto). */
  private faltantesAlEntregar(pedido: Pedido): { nombre: string; hechas: number; pide: number }[] {
    const porProducto = new Map<string, number>();
    for (const item of pedido.items) {
      porProducto.set(item.productoId, (porProducto.get(item.productoId) ?? 0) + item.cantidad);
    }
    const inv = new Map(this.negocio.inventario().map((f) => [f.producto.id, f]));
    const faltantes: { nombre: string; hechas: number; pide: number }[] = [];
    for (const [productoId, pide] of porProducto) {
      const fila = inv.get(productoId);
      const hechas = fila?.hechas ?? 0;
      if (hechas < pide) {
        faltantes.push({
          nombre: fila?.producto.nombre ?? this.negocio.nombreProducto(productoId),
          hechas,
          pide,
        });
      }
    }
    return faltantes;
  }

  private async confirmarEntregaSinStock(
    faltantes: { nombre: string; hechas: number; pide: number }[],
  ): Promise<boolean> {
    const detalle = faltantes
      .map((f) => `Solo tienes ${f.hechas} ${f.nombre} hechas y el pedido lleva ${f.pide}.`)
      .join('\n');
    const alerta = await this.alertas.create({
      header: 'Inventario insuficiente',
      message: `${detalle}\n¿Entregar igual?`,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Entregar igual', role: 'confirm' },
      ],
    });
    await alerta.present();
    return (await alerta.onDidDismiss()).role === 'confirm';
  }
}
