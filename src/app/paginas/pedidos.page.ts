import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBadge,
  IonButtons,
  IonContent,
  IonFab,
  IonFabButton,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonSegment,
  IonSegmentButton,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add } from 'ionicons/icons';

import { EstadoSyncComponent } from '../componentes/estado-sync.component';
import { dinero, fechaCorta } from '../datos/formato';
import { Negocio } from '../datos/negocio.service';

type Filtro = 'PENDIENTE' | 'POR_COBRAR' | 'TODOS';

@Component({
  selector: 'app-pedidos',
  imports: [
    RouterLink,
    EstadoSyncComponent,
    IonBadge,
    IonButtons,
    IonContent,
    IonFab,
    IonFabButton,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonNote,
    IonSegment,
    IonSegmentButton,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-title>Pedidos</ion-title>
        <ion-buttons slot="end"><app-estado-sync /></ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-segment [value]="filtro()" (ionChange)="filtro.set($any($event.detail.value))">
          <ion-segment-button value="PENDIENTE"><ion-label>Por entregar</ion-label></ion-segment-button>
          <ion-segment-button value="POR_COBRAR"><ion-label>Por cobrar</ion-label></ion-segment-button>
          <ion-segment-button value="TODOS"><ion-label>Todos</ion-label></ion-segment-button>
        </ion-segment>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-list>
        @for (v of lista(); track v.pedido.id) {
          <ion-item [routerLink]="['/pedido', v.pedido.id]" detail>
            <ion-label>
              <h2>{{ v.cliente?.nombre ?? 'Cliente borrado' }}</h2>
              <p>
                {{ v.cantidad }} lasaña{{ v.cantidad === 1 ? '' : 's' }} · Entrega
                {{ fechaCorta(v.pedido.fechaEntrega) }}
              </p>
              <p>Total {{ dinero(v.total) }}</p>
            </ion-label>
            <div slot="end" class="fin">
              @if (v.pedido.estado === 'ENTREGADO') {
                <ion-badge color="success">Entregado</ion-badge>
              } @else if (v.pedido.estado === 'CANCELADO') {
                <ion-badge color="medium">Cancelado</ion-badge>
              }
              @if (v.saldo > 0) {
                <ion-note color="danger">Debe {{ dinero(v.saldo) }}</ion-note>
              } @else if (v.pedido.estado !== 'CANCELADO') {
                <ion-note color="success">Pagado</ion-note>
              }
            </div>
          </ion-item>
        } @empty {
          <ion-item><ion-note>No hay pedidos aquí. Toca + para crear uno.</ion-note></ion-item>
        }
      </ion-list>

      <ion-fab slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button routerLink="/pedido/nuevo" aria-label="Nuevo pedido"
          ><ion-icon name="add"></ion-icon
        ></ion-fab-button>
      </ion-fab>
    </ion-content>
  `,
  styles: `
    .fin {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 4px;
    }
  `,
})
export class PedidosPage {
  private readonly negocio = inject(Negocio);
  readonly filtro = signal<Filtro>('PENDIENTE');
  readonly lista = computed(() => {
    const todos = this.negocio.pedidos();
    switch (this.filtro()) {
      case 'PENDIENTE':
        return todos.filter((v) => v.pedido.estado === 'PENDIENTE');
      case 'POR_COBRAR':
        return todos.filter((v) => v.saldo > 0);
      default:
        return todos;
    }
  });
  readonly dinero = dinero;
  readonly fechaCorta = fechaCorta;

  constructor() {
    addIcons({ add });
  }
}
