import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  AlertController,
  IonBackButton,
  IonBadge,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { createOutline, trashOutline } from 'ionicons/icons';

import { Almacen } from '../datos/almacen.service';
import { dinero, fechaCorta, hoy, nuevoId } from '../datos/formato';
import { METODOS_PAGO, nombreMetodo } from '../datos/modelos';
import type { EstadoPedido, MetodoPago, Pago } from '../datos/modelos';
import { Negocio } from '../datos/negocio.service';

@Component({
  selector: 'app-pedido-detalle',
  imports: [
    FormsModule,
    RouterLink,
    IonBackButton,
    IonBadge,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonSelect,
    IonSelectOption,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/tabs/pedidos"></ion-back-button></ion-buttons>
        <ion-title>Pedido</ion-title>
        @if (vista()) {
          <ion-buttons slot="end">
            <ion-button [routerLink]="['/pedido', id(), 'editar']" aria-label="Editar">
              <ion-icon slot="icon-only" name="create-outline"></ion-icon>
            </ion-button>
          </ion-buttons>
        }
      </ion-toolbar>
    </ion-header>

    <ion-content>
      @if (vista(); as v) {
        <ion-list>
          <ion-item [routerLink]="['/cliente', v.pedido.clienteId]" detail>
            <ion-label>
              <h1>{{ v.cliente?.nombre ?? 'Cliente borrado' }}</h1>
              <p>Pedido el {{ fechaCorta(v.pedido.fechaPedido) }} · Entrega {{ fechaCorta(v.pedido.fechaEntrega) }}</p>
              @if (v.pedido.notas) {
                <p>{{ v.pedido.notas }}</p>
              }
            </ion-label>
            <ion-badge slot="end" [color]="colorEstado[v.pedido.estado]">{{ textoEstado[v.pedido.estado] }}</ion-badge>
          </ion-item>

          <ion-list-header><ion-label>Lasañas</ion-label></ion-list-header>
          @for (i of v.pedido.items; track i.id) {
            <ion-item>
              <ion-label>{{ i.cantidad }} × {{ negocio.nombreProducto(i.productoId) }}</ion-label>
              <ion-note slot="end">{{ dinero(i.cantidad * i.precioUnitario) }}</ion-note>
            </ion-item>
          }
          <ion-item>
            <ion-label>Total</ion-label>
            <ion-note slot="end">{{ dinero(v.total) }}</ion-note>
          </ion-item>
          <ion-item>
            <ion-label>Pagado</ion-label>
            <ion-note slot="end" color="success">{{ dinero(v.pagado) }}</ion-note>
          </ion-item>
          <ion-item>
            <ion-label><strong>Saldo</strong></ion-label>
            <ion-note slot="end" [color]="v.saldo > 0 ? 'danger' : 'success'">
              <strong>{{ v.saldo > 0 ? dinero(v.saldo) : 'Pagado' }}</strong>
            </ion-note>
          </ion-item>
        </ion-list>

        <div class="ion-padding acciones">
          @if (v.pedido.estado === 'PENDIENTE') {
            <ion-button expand="block" size="large" (click)="cambiarEstado('ENTREGADO')">Marcar entregado</ion-button>
          } @else if (v.pedido.estado === 'ENTREGADO') {
            <ion-button expand="block" fill="outline" (click)="cambiarEstado('PENDIENTE')"
              >Volver a pendiente</ion-button
            >
          } @else {
            <ion-button expand="block" fill="outline" (click)="cambiarEstado('PENDIENTE')">Reactivar pedido</ion-button>
          }
        </div>

        <ion-list>
          <ion-list-header><ion-label>Pagos</ion-label></ion-list-header>
          @for (p of pagos(); track p.id) {
            <ion-item>
              <ion-label>
                <h2>{{ dinero(p.monto) }}</h2>
                <p>{{ nombreMetodo(p.metodo) }} · {{ fechaCorta(p.fecha) }}</p>
              </ion-label>
              <ion-button slot="end" fill="clear" color="danger" (click)="borrarPago(p)" aria-label="Borrar pago">
                <ion-icon name="trash-outline"></ion-icon>
              </ion-button>
            </ion-item>
          } @empty {
            <ion-item><ion-note>Sin pagos todavía.</ion-note></ion-item>
          }
        </ion-list>

        @if (v.saldo > 0) {
          <ion-list>
            <ion-list-header><ion-label>Registrar pago</ion-label></ion-list-header>
            <ion-item>
              <ion-input
                label="Monto"
                labelPlacement="stacked"
                type="number"
                inputmode="numeric"
                [(ngModel)]="monto"
              ></ion-input>
            </ion-item>
            <ion-item>
              <ion-select
                cancelText="Cancelar"
                okText="Aceptar"
                label="Método"
                labelPlacement="stacked"
                [(ngModel)]="metodo"
              >
                @for (m of metodos; track m.valor) {
                  <ion-select-option [value]="m.valor">{{ m.nombre }}</ion-select-option>
                }
              </ion-select>
            </ion-item>
            <ion-item>
              <ion-input label="Fecha" labelPlacement="stacked" type="date" [(ngModel)]="fechaPago"></ion-input>
            </ion-item>
          </ion-list>
          <div class="ion-padding acciones">
            <ion-button expand="block" color="success" (click)="registrarPago(v.saldo)">Guardar pago</ion-button>
          </div>
        }

        <div class="ion-padding acciones">
          @if (v.pedido.estado !== 'CANCELADO') {
            <ion-button expand="block" fill="clear" color="medium" (click)="cambiarEstado('CANCELADO')"
              >Cancelar pedido</ion-button
            >
          }
          <ion-button expand="block" fill="clear" color="danger" (click)="borrarPedido()">Eliminar pedido</ion-button>
        </div>
      } @else {
        <div class="ion-padding">Este pedido no existe o fue eliminado.</div>
      }
    </ion-content>
  `,
  styles: `
    .acciones {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
  `,
})
export class PedidoDetallePage {
  readonly id = input.required<string>();

  readonly negocio = inject(Negocio);
  private readonly almacen = inject(Almacen);
  private readonly alertas = inject(AlertController);
  private readonly router = inject(Router);

  readonly vista = computed(() => this.negocio.pedidos().find((v) => v.pedido.id === this.id()));
  readonly pagos = computed(() => this.negocio.pagosDe(this.id()));

  readonly metodos = METODOS_PAGO;
  readonly monto = signal<number | null>(null);
  readonly metodo = signal<MetodoPago>('EFECTIVO');
  readonly fechaPago = signal(hoy());

  readonly textoEstado: Record<EstadoPedido, string> = {
    PENDIENTE: 'Por entregar',
    ENTREGADO: 'Entregado',
    CANCELADO: 'Cancelado',
  };
  readonly colorEstado: Record<EstadoPedido, string> = {
    PENDIENTE: 'warning',
    ENTREGADO: 'success',
    CANCELADO: 'medium',
  };
  readonly dinero = dinero;
  readonly fechaCorta = fechaCorta;
  readonly nombreMetodo = nombreMetodo;

  constructor() {
    addIcons({ createOutline, trashOutline });
  }

  async cambiarEstado(estado: EstadoPedido): Promise<void> {
    const v = this.vista();
    if (v) await this.almacen.guardar('pedidos', { ...v.pedido, estado });
  }

  async registrarPago(saldo: number): Promise<void> {
    // Campo vacío = paga todo el saldo.
    const monto = Number(this.monto() || saldo);
    if (!(monto > 0)) return;
    await this.almacen.guardar('pagos', {
      id: nuevoId(),
      pedidoId: this.id(),
      monto,
      metodo: this.metodo(),
      fecha: this.fechaPago() || hoy(),
      notas: null,
    });
    this.monto.set(null);
  }

  async borrarPago(pago: Pago): Promise<void> {
    if (await this.confirmar(`¿Borrar el pago de ${dinero(pago.monto)}?`)) {
      await this.almacen.eliminar('pagos', pago.id);
    }
  }

  async borrarPedido(): Promise<void> {
    if (await this.confirmar('¿Eliminar este pedido? Desaparece de la lista y del inventario.')) {
      await this.almacen.eliminar('pedidos', this.id());
      await this.router.navigateByUrl('/tabs/pedidos', { replaceUrl: true });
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
