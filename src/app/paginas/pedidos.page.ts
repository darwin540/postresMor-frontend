import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonFab,
  IonFabButton,
  IonHeader,
  IonIcon,
  IonLabel,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, receiptOutline } from 'ionicons/icons';

import { EstadoSyncComponent } from '../componentes/estado-sync.component';
import { MarcaComponent } from '../componentes/marca.component';
import { TarjetaPedidoComponent } from '../componentes/tarjeta-pedido.component';
import { Negocio } from '../datos/negocio.service';

type Filtro = 'PENDIENTE' | 'POR_COBRAR' | 'TODOS';

const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

@Component({
  selector: 'app-pedidos',
  imports: [
    RouterLink,
    EstadoSyncComponent,
    MarcaComponent,
    TarjetaPedidoComponent,
    IonButton,
    IonButtons,
    IonContent,
    IonFab,
    IonFabButton,
    IonHeader,
    IonIcon,
    IonLabel,
    IonSearchbar,
    IonSegment,
    IonSegmentButton,
    IonToolbar,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <app-marca titulo="Pedidos" />
        <ion-buttons slot="end"><app-estado-sync /></ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-segment [value]="filtroActual()" (ionChange)="filtroActual.set($any($event.detail.value))">
          <ion-segment-button value="PENDIENTE">
            <ion-label>Entregar ({{ cuenta().PENDIENTE }})</ion-label>
          </ion-segment-button>
          <ion-segment-button value="POR_COBRAR">
            <ion-label>Cobrar ({{ cuenta().POR_COBRAR }})</ion-label>
          </ion-segment-button>
          <ion-segment-button value="TODOS"><ion-label>Todos</ion-label></ion-segment-button>
        </ion-segment>
      </ion-toolbar>
      @if (filtroActual() === 'TODOS') {
        <ion-toolbar>
          <ion-searchbar
            placeholder="Buscar por cliente"
            [value]="busqueda()"
            (ionInput)="busqueda.set($any($event.target).value ?? '')"
          ></ion-searchbar>
        </ion-toolbar>
      }
    </ion-header>

    <ion-content>
      <div class="espacio"></div>
      @for (v of lista(); track v.pedido.id) {
        <app-tarjeta-pedido [vista]="v" />
      } @empty {
        <div class="vacio">
          <ion-icon name="receipt-outline"></ion-icon>
          <p>{{ textoVacio() }}</p>
          <ion-button routerLink="/pedido/nuevo">Nuevo pedido</ion-button>
        </div>
      }

      <ion-fab slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button routerLink="/pedido/nuevo" aria-label="Nuevo pedido">
          <ion-icon name="add"></ion-icon>
        </ion-fab-button>
      </ion-fab>
    </ion-content>
  `,
  styles: `
    .espacio {
      height: 8px;
    }
    ion-segment {
      margin: 0 16px;
      width: auto;
    }
    ion-segment-button {
      font-size: 0.82rem;
      letter-spacing: 0;
      --padding-start: 4px;
      --padding-end: 4px;
    }
  `,
})
export class PedidosPage {
  /** Query param ?filtro= (por ejemplo desde el botón "Cobrar" de Inicio). */
  readonly filtro = input<Filtro>();

  private readonly negocio = inject(Negocio);
  readonly filtroActual = signal<Filtro>('PENDIENTE');
  readonly busqueda = signal('');

  readonly cuenta = computed(() => {
    const todos = this.negocio.pedidos();
    return {
      PENDIENTE: todos.filter((v) => v.pedido.estado === 'PENDIENTE').length,
      POR_COBRAR: todos.filter((v) => v.saldo > 0).length,
    };
  });

  readonly lista = computed(() => {
    const todos = this.negocio.pedidos();
    switch (this.filtroActual()) {
      case 'PENDIENTE':
        return todos.filter((v) => v.pedido.estado === 'PENDIENTE');
      case 'POR_COBRAR':
        return todos.filter((v) => v.saldo > 0);
      default: {
        const texto = sinTildes(this.busqueda().trim());
        return texto ? todos.filter((v) => sinTildes(v.cliente?.nombre ?? '').includes(texto)) : todos;
      }
    }
  });

  readonly textoVacio = computed(
    () =>
      ({
        PENDIENTE: 'Todo entregado. ¡Bien hecho!',
        POR_COBRAR: 'Nadie te debe nada. 🎉',
        TODOS: 'Aún no hay pedidos.',
      })[this.filtroActual()],
  );

  constructor() {
    addIcons({ add, receiptOutline });
    effect(() => {
      const f = this.filtro();
      if (f) this.filtroActual.set(f);
    });
  }
}
