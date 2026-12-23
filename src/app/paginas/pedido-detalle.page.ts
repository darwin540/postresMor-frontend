import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  ActionSheetController,
  AlertController,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  callOutline,
  cashOutline,
  checkmarkDoneOutline,
  createOutline,
  ellipsisVertical,
  logoWhatsapp,
  trashOutline,
} from 'ionicons/icons';

import { Hojas } from '../componentes/hojas.service';
import { Acciones } from '../datos/acciones.service';
import { Almacen } from '../datos/almacen.service';
import {
  colorAvatar,
  dinero,
  enlaceWhatsapp,
  fechaCorta,
  fechaRelativa,
  iniciales,
  primerNombre,
} from '../datos/formato';
import { nombreMetodo } from '../datos/modelos';
import type { Pago } from '../datos/modelos';
import { Negocio } from '../datos/negocio.service';
import { Reloj } from '../datos/reloj.service';

@Component({
  selector: 'app-pedido-detalle',
  imports: [RouterLink, IonBackButton, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonTitle, IonToolbar],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/tabs/pedidos" text=""></ion-back-button></ion-buttons>
        <ion-title>Pedido</ion-title>
        @if (vista()) {
          <ion-buttons slot="end">
            <ion-button [routerLink]="['/pedido', id(), 'editar']" aria-label="Editar">
              <ion-icon slot="icon-only" name="create-outline"></ion-icon>
            </ion-button>
            <ion-button (click)="masOpciones()" aria-label="Más opciones">
              <ion-icon slot="icon-only" name="ellipsis-vertical"></ion-icon>
            </ion-button>
          </ion-buttons>
        }
      </ion-toolbar>
    </ion-header>

    <ion-content>
      @if (vista(); as v) {
        <!-- Cliente -->
        <div class="tarjeta">
          <div class="fila tocable" role="button" tabindex="0" (click)="verCliente()" (keydown.enter)="verCliente()"
            (keydown.space)="verCliente(); $event.preventDefault()">
            <div class="avatar grande" [style.background]="colorAvatar(v.cliente?.nombre ?? '')">
              {{ iniciales(v.cliente?.nombre ?? '?') }}
            </div>
            <div class="crece">
              <div class="nombre">{{ v.cliente?.nombre ?? 'Cliente borrado' }}</div>
              <div class="detalle">Pedido el {{ fechaCorta(v.pedido.fechaPedido) }}</div>
            </div>
          </div>
          @if (v.cliente?.telefono) {
            <div class="acciones">
              <ion-button fill="outline" color="success" [href]="whatsapp(listoTexto())" target="_blank">
                <ion-icon slot="start" name="logo-whatsapp"></ion-icon>
                {{ v.pedido.estado === 'PENDIENTE' ? 'Avisar que está listo' : 'WhatsApp' }}
              </ion-button>
              <ion-button fill="outline" color="secondary" [href]="'tel:' + v.cliente?.telefono" aria-label="Llamar">
                <ion-icon slot="icon-only" name="call-outline"></ion-icon>
              </ion-button>
            </div>
          }
        </div>

        <!-- Progreso -->
        <div class="pasos">
          <div class="paso hecho"><span>✓</span>Encargado</div>
          <div class="linea" [class.hecha]="entregado()"></div>
          <div class="paso" [class.hecho]="entregado()">
            <span>{{ entregado() ? '✓' : '2' }}</span>Entregado
          </div>
          @let pagadoCompleto = v.saldo === 0 && v.pedido.estado !== 'CANCELADO';
          <div class="linea" [class.hecha]="pagadoCompleto"></div>
          <div class="paso" [class.hecho]="pagadoCompleto">
            <span>{{ pagadoCompleto ? '✓' : '3' }}</span>Pagado
          </div>
        </div>
        @if (v.pedido.estado === 'CANCELADO') {
          <p class="cancelado">
            Este pedido está cancelado.
            @if (v.pagado > 0) {
              Recibiste {{ dinero(v.pagado) }}: si devolviste la plata, borra el pago aquí abajo.
            }
          </p>
        }

        <!-- Qué lleva -->
        <div class="tarjeta">
          @if (v.pedido.estado === 'PENDIENTE') {
            <div class="entrega" [class]="'entrega ' + fecha().tono">
              Entrega: <strong>{{ fecha().texto }}</strong>
              @if (v.pedido.fechaEntrega && fecha().texto !== fechaCorta(v.pedido.fechaEntrega)) {
                <span> · {{ fechaCorta(v.pedido.fechaEntrega) }}</span>
              }
            </div>
          }
          @for (i of v.pedido.items; track i.id) {
            <div class="item">
              <span class="cant">{{ i.cantidad }}×</span>
              <span class="crece">{{ negocio.nombreProducto(i.productoId) }}</span>
              <span>{{ dinero(i.cantidad * i.precioUnitario) }}</span>
            </div>
          }
          @if (v.pedido.notas) {
            <p class="nota">📝 {{ v.pedido.notas }}</p>
          }
          <div class="totales">
            <div>
              <span>Total</span><strong>{{ dinero(v.total) }}</strong>
            </div>
            <div>
              <span>Pagado</span><strong class="verde">{{ dinero(v.pagado) }}</strong>
            </div>
            <div class="barra"><div class="lleno" [style.width.%]="porcentaje()"></div></div>
            <div class="saldo" [class.debe]="v.saldo > 0">
              <span>{{ v.saldo > 0 ? 'Debe' : v.pedido.estado === 'CANCELADO' ? '' : '¡Pagado completo!' }}</span>
              @if (v.saldo > 0) {
                <strong class="rojo">{{ dinero(v.saldo) }}</strong>
              }
            </div>
          </div>
        </div>

        <!-- Acción principal según el estado -->
        <div class="principal">
          @if (v.pedido.estado === 'PENDIENTE') {
            <ion-button
              expand="block"
              size="large"
              color="success"
              (click)="acciones.cambiarEstado(v.pedido, 'ENTREGADO')"
            >
              <ion-icon slot="start" name="checkmark-done-outline"></ion-icon>Marcar entregado
            </ion-button>
          }
          @if (v.saldo > 0) {
            <ion-button
              expand="block"
              size="large"
              [fill]="v.pedido.estado === 'PENDIENTE' ? 'outline' : 'solid'"
              (click)="hojas.cobrarPedido(v.pedido.id, v.cliente?.nombre ?? 'cliente', v.saldo)"
            >
              <ion-icon slot="start" name="cash-outline"></ion-icon>Registrar pago
            </ion-button>
            @if (v.cliente?.telefono) {
              <ion-button expand="block" fill="clear" color="success" [href]="whatsapp(cobroTexto())" target="_blank">
                <ion-icon slot="start" name="logo-whatsapp"></ion-icon>Recordar el pago por WhatsApp
              </ion-button>
            }
          }
        </div>

        <!-- Pagos -->
        @if (pagos().length) {
          <div class="seccion"><span>Pagos</span></div>
          @for (p of pagos(); track p.id) {
            <div class="tarjeta fila">
              <div class="crece">
                <div class="nombre">{{ dinero(p.monto) }}</div>
                <div class="detalle">{{ nombreMetodo(p.metodo) }} · {{ fechaCorta(p.fecha) }}</div>
              </div>
              <ion-button fill="clear" color="medium" (click)="borrarPago(p)" aria-label="Borrar pago">
                <ion-icon slot="icon-only" name="trash-outline"></ion-icon>
              </ion-button>
            </div>
          }
        }
      } @else {
        <div class="vacio"><p>Este pedido no existe o fue eliminado.</p></div>
      }
    </ion-content>
  `,
  styles: `
    .avatar.grande {
      width: 52px;
      height: 52px;
      font-size: 1.1rem;
    }
    .fila.tocable {
      cursor: pointer;
    }
    .pasos {
      display: flex;
      align-items: center;
      margin: 4px 20px 16px;
    }
    .paso {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--ion-color-medium);
    }
    .paso span {
      width: 30px;
      height: 30px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: var(--pm-morado-suave);
      color: var(--pm-morado);
      font-weight: 800;
    }
    .paso.hecho {
      color: var(--ion-color-success);
    }
    .paso.hecho span {
      background: var(--ion-color-success);
      color: #fff;
    }
    .linea {
      flex: 1;
      height: 4px;
      border-radius: 4px;
      background: var(--pm-morado-suave);
      margin: 0 6px 18px;
    }
    .linea.hecha {
      background: var(--ion-color-success);
    }
    .cancelado {
      margin: 0 20px 12px;
      font-weight: 700;
      color: var(--ion-color-medium);
    }
    .entrega {
      border-radius: 12px;
      padding: 8px 12px;
      margin-bottom: 10px;
      background: var(--pm-morado-suave);
      color: var(--pm-morado);
    }
    .entrega.atrasado {
      background: #fde2e2;
      color: var(--ion-color-danger);
    }
    .entrega.hoy {
      background: var(--pm-amarillo-suave);
      color: #8a5a00;
    }
    .entrega.pronto {
      background: var(--pm-turquesa-suave);
      color: var(--pm-turquesa);
    }
    .item {
      display: flex;
      gap: 10px;
      padding: 8px 0;
      border-bottom: 1px dashed var(--ion-border-color);
      font-size: 1.02rem;
    }
    .item .cant {
      font-weight: 800;
      color: var(--pm-fucsia);
    }
    .item .crece {
      flex: 1;
    }
    .nota {
      margin: 10px 0 0;
      color: var(--ion-color-medium);
    }
    .totales {
      margin-top: 10px;
    }
    .totales > div {
      display: flex;
      justify-content: space-between;
      padding: 3px 0;
    }
    .verde {
      color: var(--ion-color-success);
    }
    .rojo {
      color: var(--ion-color-danger);
      font-size: 1.25rem;
    }
    .saldo {
      font-weight: 800;
      color: var(--ion-color-success);
      align-items: center;
    }
    .saldo.debe {
      color: var(--ion-color-danger);
    }
    .barra {
      height: 10px;
      border-radius: 99px;
      background: var(--pm-fucsia-suave);
      overflow: hidden;
      margin: 6px 0;
      padding: 0 !important;
    }
    .lleno {
      height: 100%;
      background: var(--ion-color-success);
      border-radius: 99px;
    }
    .principal {
      padding: 4px 16px 0;
    }
    .principal ion-button {
      margin-bottom: 8px;
    }
  `,
})
export class PedidoDetallePage {
  readonly id = input.required<string>();

  readonly negocio = inject(Negocio);
  readonly acciones = inject(Acciones);
  readonly hojas = inject(Hojas);
  private readonly almacen = inject(Almacen);
  private readonly alertas = inject(AlertController);
  private readonly hojaAcciones = inject(ActionSheetController);
  private readonly router = inject(Router);
  private readonly reloj = inject(Reloj);

  readonly vista = computed(() => this.negocio.pedidos().find((v) => v.pedido.id === this.id()));
  readonly pagos = computed(() => this.negocio.pagosDe(this.id()));
  readonly entregado = computed(() => this.vista()?.pedido.estado === 'ENTREGADO');
  readonly fecha = computed(() => fechaRelativa(this.vista()?.pedido.fechaEntrega, this.reloj.dia()));
  readonly porcentaje = computed(() => {
    const v = this.vista();
    return v && v.total > 0 ? Math.min(100, (v.pagado / v.total) * 100) : 0;
  });

  readonly listoTexto = computed(() => {
    const v = this.vista();
    if (!v) return '';
    const nombre = primerNombre(v.cliente?.nombre ?? '');
    const lleva = v.pedido.items.map((i) => `${i.cantidad} ${this.negocio.nombreProducto(i.productoId)}`).join(', ');
    const debe = v.saldo > 0 ? ` El saldo es de ${dinero(v.saldo)}.` : '';
    return `Hola ${nombre} 💕 ¡Tu pedido de Postres Mor está listo! (${lleva}).${debe} ¡Gracias!`;
  });
  readonly cobroTexto = computed(() => {
    const v = this.vista();
    if (!v) return '';
    return `Hola ${primerNombre(v.cliente?.nombre ?? '')} 💕 Te escribo de Postres Mor para recordarte el saldo de ${dinero(v.saldo)} de tu pedido. ¡Muchas gracias!`;
  });

  readonly dinero = dinero;
  readonly fechaCorta = fechaCorta;
  readonly nombreMetodo = nombreMetodo;
  readonly iniciales = iniciales;
  readonly colorAvatar = colorAvatar;

  constructor() {
    addIcons({
      callOutline,
      cashOutline,
      checkmarkDoneOutline,
      createOutline,
      ellipsisVertical,
      logoWhatsapp,
      trashOutline,
    });
  }

  whatsapp(mensaje: string): string {
    return enlaceWhatsapp(this.vista()?.cliente?.telefono ?? '', mensaje);
  }

  verCliente(): void {
    const v = this.vista();
    if (v?.cliente) void this.router.navigate(['/cliente', v.cliente.id]);
  }

  async masOpciones(): Promise<void> {
    const v = this.vista();
    if (!v) return;
    const botones = [];
    if (v.pedido.estado === 'ENTREGADO') {
      botones.push({
        text: 'Volver a "por entregar"',
        handler: () => void this.acciones.cambiarEstado(v.pedido, 'PENDIENTE'),
      });
    }
    if (v.pedido.estado === 'CANCELADO') {
      botones.push({
        text: 'Reactivar pedido',
        handler: () => void this.acciones.cambiarEstado(v.pedido, 'PENDIENTE'),
      });
    } else {
      botones.push({ text: 'Cancelar pedido', handler: () => void this.acciones.cambiarEstado(v.pedido, 'CANCELADO') });
    }
    botones.push({ text: 'Eliminar pedido', role: 'destructive', handler: () => void this.borrarPedido() });
    botones.push({ text: 'Cerrar', role: 'cancel' });
    const hoja = await this.hojaAcciones.create({ header: 'Opciones del pedido', buttons: botones });
    await hoja.present();
  }

  async borrarPago(pago: Pago): Promise<void> {
    if (await this.confirmar(`¿Borrar el pago de ${dinero(pago.monto)}?`)) {
      await this.almacen.eliminar('pagos', pago.id);
      await this.acciones.avisar('Pago borrado', () => this.almacen.guardar('pagos', { ...pago, eliminado: false }));
    }
  }

  async borrarPedido(): Promise<void> {
    const pedido = this.vista()?.pedido;
    if (!pedido) return;
    const pagado = this.vista()!.pagado;
    const aviso = pagado > 0 ? ` También se borran sus pagos (${dinero(pagado)}) y dejan de contar en el informe.` : '';
    if (await this.confirmar(`¿Eliminar este pedido? Desaparece de las listas y del inventario.${aviso}`)) {
      const pagos = this.pagos();
      await this.almacen.eliminarVarios({ pedidos: [pedido.id], pagos: pagos.map((p) => p.id) });
      await this.router.navigateByUrl('/tabs/pedidos', { replaceUrl: true });
      await this.acciones.avisar('Pedido eliminado', () =>
        this.almacen.guardarVarios({
          pedidos: [{ ...pedido, eliminado: false }],
          pagos: pagos.map((p) => ({ ...p, eliminado: false })),
        }),
      );
    }
  }

  private async confirmar(mensaje: string): Promise<boolean> {
    const alerta = await this.alertas.create({
      header: 'Confirmar',
      message: mensaje,
      buttons: [
        { text: 'No', role: 'cancel' },
        { text: 'Sí', role: 'confirm' },
      ],
    });
    await alerta.present();
    return (await alerta.onDidDismiss()).role === 'confirm';
  }
}
