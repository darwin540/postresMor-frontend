import { inject, Injectable } from '@angular/core';
import { ModalController } from '@ionic/angular';

import { Acciones } from '../datos/acciones.service';
import type { TipoProduccion } from '../datos/modelos';
import { Negocio } from '../datos/negocio.service';

import { HojaPagoComponent } from './hoja-pago.component';
import type { PagoElegido } from './hoja-pago.component';
import { HojaProduccionComponent } from './hoja-produccion.component';
import type { ProduccionElegida } from './hoja-produccion.component';

/** Abre las hojas inferiores (pago, producción) y guarda lo elegido. */
@Injectable({ providedIn: 'root' })
export class Hojas {
  private readonly modales = inject(ModalController);
  private readonly acciones = inject(Acciones);
  private readonly negocio = inject(Negocio);

  /** Pide monto y método. Devuelve undefined si se cierra sin guardar. */
  async pedirPago(titulo: string, saldo: number): Promise<PagoElegido | undefined> {
    const modal = await this.modales.create({
      component: HojaPagoComponent,
      componentProps: { titulo, saldo },
      breakpoints: [0, 0.85, 1],
      initialBreakpoint: 0.85,
      cssClass: 'hoja',
    });
    await modal.present();
    const { data, role } = await modal.onWillDismiss<PagoElegido>();
    return role === 'guardar' ? data : undefined;
  }

  async cobrarPedido(pedidoId: string, nombreCliente: string, saldo: number): Promise<void> {
    const pago = await this.pedirPago(`Pago de ${nombreCliente}`, saldo);
    if (pago) await this.acciones.registrarPago(pedidoId, pago.monto, pago.metodo);
  }

  async cobrarCliente(clienteId: string, nombreCliente: string, saldo: number): Promise<void> {
    const pago = await this.pedirPago(`Pago de ${nombreCliente}`, saldo);
    if (pago) await this.acciones.registrarPagoCliente(clienteId, pago.monto, pago.metodo);
  }

  /** "Hice lasañas" o "Ajuste". Si no hay productos devuelve false para que la pantalla oriente a crearlos. */
  async produccion(tipo: TipoProduccion, productoInicial?: string): Promise<boolean> {
    const productos = this.negocio.productosActivos();
    if (productos.length === 0) return false;
    const modal = await this.modales.create({
      component: HojaProduccionComponent,
      componentProps: { productos, productoInicial, tipo },
      breakpoints: [0, 0.75, 1],
      initialBreakpoint: 0.75,
      cssClass: 'hoja',
    });
    await modal.present();
    const { data, role } = await modal.onWillDismiss<ProduccionElegida>();
    if (role === 'guardar' && data) {
      await this.acciones.registrarProduccion(data.productoId, data.cantidad, data.tipo, data.notas);
    }
    return true;
  }
}
