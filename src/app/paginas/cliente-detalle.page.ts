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
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { addCircle, callOutline, cashOutline, createOutline, logoWhatsapp } from 'ionicons/icons';

import { Hojas } from '../componentes/hojas.service';
import { TarjetaPedidoComponent } from '../componentes/tarjeta-pedido.component';
import { Acciones } from '../datos/acciones.service';
import { Almacen } from '../datos/almacen.service';
import { colorAvatar, dinero, enlaceWhatsapp, iniciales, primerNombre } from '../datos/formato';
import { Negocio } from '../datos/negocio.service';

@Component({
  selector: 'app-cliente-detalle',
  imports: [
    RouterLink,
    TarjetaPedidoComponent,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/tabs/clientes" text=""></ion-back-button></ion-buttons>
        <ion-title>Cliente</ion-title>
        @if (cliente()) {
          <ion-buttons slot="end">
            <ion-button (click)="editar()" aria-label="Editar cliente">
              <ion-icon slot="icon-only" name="create-outline"></ion-icon>
            </ion-button>
          </ion-buttons>
        }
      </ion-toolbar>
    </ion-header>

    <ion-content>
      @if (cliente(); as c) {
        <div class="cabecera">
          <div class="avatar enorme" [style.background]="colorAvatar(c.nombre)">{{ iniciales(c.nombre) }}</div>
          <h1>{{ c.nombre }}</h1>
          @if (c.telefono) {
            <p class="telefono">{{ c.telefono }}</p>
          }
          @if (c.notas) {
            <p class="notas">{{ c.notas }}</p>
          }
        </div>

        @if (c.telefono) {
          <div class="acciones contacto">
            <ion-button
              fill="outline"
              color="success"
              [href]="whatsapp('Hola ' + primerNombre(c.nombre) + ' 💕 ')"
              target="_blank"
            >
              <ion-icon slot="start" name="logo-whatsapp"></ion-icon>WhatsApp
            </ion-button>
            <ion-button fill="outline" color="secondary" [href]="'tel:' + c.telefono">
              <ion-icon slot="start" name="call-outline"></ion-icon>Llamar
            </ion-button>
          </div>
        }

        <div class="deuda tarjeta" [class.al-dia]="saldo() === 0">
          <div>
            <span>{{ saldo() > 0 ? 'Debe en total' : 'Está al día' }}</span>
            @if (saldo() > 0) {
              <strong>{{ dinero(saldo()) }}</strong>
            }
          </div>
          @if (saldo() > 0) {
            <ion-button color="primary" (click)="hojas.cobrarCliente(c.id, c.nombre, saldo())">
              <ion-icon slot="start" name="cash-outline"></ion-icon>Cobrar
            </ion-button>
          }
        </div>

        <div class="ion-padding-horizontal">
          <ion-button expand="block" size="large" [routerLink]="['/pedido', 'nuevo']" [queryParams]="{ cliente: c.id }">
            <ion-icon slot="start" name="add-circle"></ion-icon>Nuevo pedido para {{ primerNombre(c.nombre) }}
          </ion-button>
        </div>

        <div class="seccion">
          <span>Pedidos</span>
          @if (pedidos().length) {
            <span class="contador">{{ pedidos().length }}</span>
          }
        </div>
        @for (v of pedidos(); track v.pedido.id) {
          <app-tarjeta-pedido [vista]="v" [mostrarCliente]="false" />
        } @empty {
          <div class="vacio"><p>Todavía no tiene pedidos.</p></div>
        }
      } @else {
        <div class="vacio"><p>Este cliente no existe o fue eliminado.</p></div>
      }
    </ion-content>
  `,
  styles: `
    .cabecera {
      text-align: center;
      padding: 4px 16px 12px;
    }
    .avatar.enorme {
      width: 76px;
      height: 76px;
      font-size: 1.6rem;
      margin: 0 auto 8px;
    }
    h1 {
      margin: 0;
      font-size: 1.5rem;
    }
    .telefono {
      margin: 4px 0 0;
      color: var(--ion-color-medium);
      font-weight: 700;
    }
    .notas {
      margin: 6px 0 0;
      color: var(--ion-color-medium);
    }
    .contacto {
      padding: 0 16px 12px;
      margin: 0;
    }
    .deuda {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: var(--pm-fucsia-suave);
    }
    .deuda span {
      display: block;
      font-weight: 700;
      color: var(--pm-fucsia);
    }
    .deuda strong {
      font-size: 1.6rem;
      color: var(--pm-fucsia);
    }
    .deuda.al-dia {
      background: #dff2e8;
    }
    .deuda.al-dia span {
      color: var(--ion-color-success);
    }
    .deuda ion-button {
      margin: 0;
    }
  `,
})
export class ClienteDetallePage {
  readonly id = input.required<string>();

  private readonly negocio = inject(Negocio);
  private readonly almacen = inject(Almacen);
  private readonly acciones = inject(Acciones);
  readonly hojas = inject(Hojas);
  private readonly alertas = inject(AlertController);
  private readonly router = inject(Router);

  readonly cliente = computed(() => this.negocio.clientes().find((c) => c.id === this.id()));
  readonly pedidos = computed(() => this.negocio.pedidos().filter((v) => v.pedido.clienteId === this.id()));
  readonly saldo = computed(() => this.pedidos().reduce((s, v) => s + v.saldo, 0));

  readonly dinero = dinero;
  readonly iniciales = iniciales;
  readonly colorAvatar = colorAvatar;
  readonly primerNombre = primerNombre;

  constructor() {
    addIcons({ addCircle, callOutline, cashOutline, createOutline, logoWhatsapp });
  }

  whatsapp(mensaje: string): string {
    return enlaceWhatsapp(this.cliente()?.telefono ?? '', mensaje);
  }

  async editar(): Promise<void> {
    const c = this.cliente();
    if (!c) return;
    const sinPedidos = this.pedidos().length === 0;
    const alerta = await this.alertas.create({
      header: 'Editar cliente',
      inputs: [
        { name: 'nombre', type: 'text', placeholder: 'Nombre', value: c.nombre },
        { name: 'telefono', type: 'tel', placeholder: 'Celular', value: c.telefono ?? '' },
        { name: 'notas', type: 'textarea', placeholder: 'Notas (dirección, gustos…)', value: c.notas ?? '' },
      ],
      buttons: [
        // Solo se puede borrar un cliente sin pedidos, para no perder el historial de deudas.
        ...(sinPedidos ? [{ text: 'Eliminar', role: 'destructive' }] : []),
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Guardar',
          role: 'confirm',
          handler: (v: { nombre: string }) => {
            const listo = !!v.nombre?.trim();
            alerta.message = listo ? '' : 'Escribe el nombre.';
            return listo;
          },
        },
      ],
    });
    await alerta.present();
    const { role, data } = await alerta.onDidDismiss<{ values: { nombre: string; telefono: string; notas: string } }>();
    if (role === 'destructive') {
      await this.almacen.eliminar('clientes', c.id);
      await this.router.navigateByUrl('/tabs/clientes', { replaceUrl: true });
      await this.acciones.avisar(`${c.nombre} eliminado`, () =>
        this.almacen.guardar('clientes', { ...c, eliminado: false }),
      );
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
    await this.acciones.avisar('Cliente actualizado');
  }
}
