import { Component, computed, inject, input } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AlertController,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, call, createOutline, logoWhatsapp } from 'ionicons/icons';

import { Almacen } from '../datos/almacen.service';
import { dinero, fechaCorta } from '../datos/formato';
import { Negocio } from '../datos/negocio.service';

/** Número para wa.me: solo dígitos; si es un celular colombiano de 10 dígitos se antepone 57. */
export function numeroWhatsapp(telefono: string): string {
  const digitos = telefono.replace(/\D/g, '');
  return digitos.length === 10 && digitos.startsWith('3') ? '57' + digitos : digitos;
}

@Component({
  selector: 'app-cliente-detalle',
  imports: [
    RouterLink,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/tabs/clientes"></ion-back-button></ion-buttons>
        <ion-title>{{ cliente()?.nombre ?? 'Cliente' }}</ion-title>
        @if (cliente()) {
          <ion-buttons slot="end">
            <ion-button (click)="editar()" aria-label="Editar">
              <ion-icon slot="icon-only" name="create-outline"></ion-icon>
            </ion-button>
          </ion-buttons>
        }
      </ion-toolbar>
    </ion-header>

    <ion-content>
      @if (cliente(); as c) {
        <div class="ion-padding cabecera">
          <div class="deuda" [class.debe]="saldo() > 0">
            <span>{{ saldo() > 0 ? 'Debe' : 'Al día' }}</span>
            @if (saldo() > 0) {
              <strong>{{ dinero(saldo()) }}</strong>
            }
          </div>
          @if (c.telefono) {
            <div class="contacto">
              <ion-button fill="outline" [href]="'tel:' + c.telefono">
                <ion-icon name="call" slot="start"></ion-icon>Llamar
              </ion-button>
              <ion-button
                fill="outline"
                color="success"
                [href]="'https://wa.me/' + whatsapp(c.telefono)"
                target="_blank"
              >
                <ion-icon name="logo-whatsapp" slot="start"></ion-icon>WhatsApp
              </ion-button>
            </div>
          }
          @if (c.notas) {
            <p>{{ c.notas }}</p>
          }
          <ion-button expand="block" [routerLink]="['/pedido', 'nuevo']" [queryParams]="{ cliente: c.id }">
            <ion-icon name="add" slot="start"></ion-icon>Nuevo pedido
          </ion-button>
        </div>

        <ion-list>
          <ion-list-header><ion-label>Pedidos</ion-label></ion-list-header>
          @for (v of pedidos(); track v.pedido.id) {
            <ion-item [routerLink]="['/pedido', v.pedido.id]" detail>
              <ion-label>
                <h2>{{ v.cantidad }} lasaña{{ v.cantidad === 1 ? '' : 's' }} · {{ dinero(v.total) }}</h2>
                <p>{{ estado[v.pedido.estado] }} · Entrega {{ fechaCorta(v.pedido.fechaEntrega) }}</p>
              </ion-label>
              @if (v.saldo > 0) {
                <ion-note slot="end" color="danger">Debe {{ dinero(v.saldo) }}</ion-note>
              } @else if (v.pedido.estado !== 'CANCELADO') {
                <ion-note slot="end" color="success">Pagado</ion-note>
              }
            </ion-item>
          } @empty {
            <ion-item><ion-note>Sin pedidos.</ion-note></ion-item>
          }
        </ion-list>
      } @else {
        <div class="ion-padding">Este cliente no existe o fue eliminado.</div>
      }
    </ion-content>
  `,
  styles: `
    .cabecera {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }
    .deuda {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 16px;
      border-radius: 14px;
      background: var(--ion-color-success);
      color: var(--ion-color-success-contrast);
      font-size: 1.1rem;
    }
    .deuda.debe {
      background: var(--ion-color-danger);
      color: var(--ion-color-danger-contrast);
    }
    .deuda strong {
      font-size: 1.6rem;
    }
    .contacto {
      display: flex;
      gap: 8px;
    }
    .contacto ion-button {
      flex: 1;
    }
  `,
})
export class ClienteDetallePage {
  readonly id = input.required<string>();

  private readonly negocio = inject(Negocio);
  private readonly almacen = inject(Almacen);
  private readonly alertas = inject(AlertController);
  private readonly router = inject(Router);

  readonly cliente = computed(() => this.negocio.clientes().find((c) => c.id === this.id()));
  readonly pedidos = computed(() => this.negocio.pedidos().filter((v) => v.pedido.clienteId === this.id()));
  readonly saldo = computed(() => this.pedidos().reduce((s, v) => s + v.saldo, 0));

  readonly estado = { PENDIENTE: 'Por entregar', ENTREGADO: 'Entregado', CANCELADO: 'Cancelado' };
  readonly dinero = dinero;
  readonly fechaCorta = fechaCorta;
  readonly whatsapp = numeroWhatsapp;

  constructor() {
    addIcons({ add, call, createOutline, logoWhatsapp });
  }

  async editar(): Promise<void> {
    const c = this.cliente();
    if (!c) return;
    const sinPedidos = this.pedidos().length === 0;
    const alerta = await this.alertas.create({
      header: 'Editar cliente',
      inputs: [
        { name: 'nombre', type: 'text', placeholder: 'Nombre', value: c.nombre },
        { name: 'telefono', type: 'tel', placeholder: 'Teléfono', value: c.telefono ?? '' },
        { name: 'notas', type: 'textarea', placeholder: 'Notas (dirección, gustos…)', value: c.notas ?? '' },
      ],
      buttons: [
        // Solo se puede borrar un cliente sin pedidos, para no perder el historial de deudas.
        ...(sinPedidos ? [{ text: 'Eliminar', role: 'destructive' }] : []),
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Guardar', role: 'confirm' },
      ],
    });
    await alerta.present();
    const { role, data } = await alerta.onDidDismiss<{ values: { nombre: string; telefono: string; notas: string } }>();
    if (role === 'destructive') {
      await this.almacen.eliminar('clientes', c.id);
      await this.router.navigateByUrl('/tabs/clientes', { replaceUrl: true });
      return;
    }
    const nombre = data?.values.nombre?.trim();
    if (role !== 'confirm' || !nombre) return;
    await this.almacen.guardar('clientes', {
      ...c,
      nombre,
      telefono: data?.values.telefono?.trim() || null,
      notas: data?.values.notas?.trim() || null,
    });
  }
}
