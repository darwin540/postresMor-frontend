import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonBadge,
  IonButtons,
  IonContent,
  IonHeader,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonRefresher,
  IonRefresherContent,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';

import { EstadoSyncComponent } from '../componentes/estado-sync.component';
import { dinero, fechaCorta, hoy } from '../datos/formato';
import { Negocio } from '../datos/negocio.service';
import { Sincronizador } from '../datos/sincronizador.service';

@Component({
  selector: 'app-inicio',
  imports: [
    RouterLink,
    EstadoSyncComponent,
    IonBadge,
    IonButtons,
    IonContent,
    IonHeader,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonRefresher,
    IonRefresherContent,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-title>Postres Mor</ion-title>
        <ion-buttons slot="end"><app-estado-sync /></ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refrescar($event)">
        <ion-refresher-content></ion-refresher-content>
      </ion-refresher>

      <div class="tarjetas">
        <a class="tarjeta" routerLink="/tabs/inventario">
          <span class="numero">{{ resumen().hechas }}</span>
          <span class="etiqueta">Hechas</span>
        </a>
        <a class="tarjeta" routerLink="/tabs/pedidos">
          <span class="numero">{{ resumen().encargadas }}</span>
          <span class="etiqueta">Encargadas</span>
        </a>
        <a class="tarjeta" routerLink="/tabs/inventario" [class.alerta]="resumen().disponibles < 0">
          <span class="numero">{{ resumen().disponibles }}</span>
          <span class="etiqueta">{{ resumen().disponibles < 0 ? 'Faltan por hacer' : 'Disponibles' }}</span>
        </a>
        <div class="tarjeta">
          <span class="numero dinero">{{ dinero(resumen().porCobrar) }}</span>
          <span class="etiqueta">Por cobrar</span>
        </div>
      </div>

      <ion-list>
        <ion-list-header><ion-label>Próximas entregas</ion-label></ion-list-header>
        @for (v of proximas(); track v.pedido.id) {
          <ion-item [routerLink]="['/pedido', v.pedido.id]" detail>
            <ion-label>
              <h2>{{ v.cliente?.nombre }}</h2>
              <p>{{ v.cantidad }} lasaña{{ v.cantidad === 1 ? '' : 's' }} · {{ fechaCorta(v.pedido.fechaEntrega) }}</p>
            </ion-label>
            @if (v.pedido.fechaEntrega && v.pedido.fechaEntrega < hoy) {
              <ion-badge color="danger" slot="end">Atrasado</ion-badge>
            } @else if (v.pedido.fechaEntrega === hoy) {
              <ion-badge color="warning" slot="end">Hoy</ion-badge>
            }
          </ion-item>
        } @empty {
          <ion-item><ion-note>No hay encargos pendientes.</ion-note></ion-item>
        }
      </ion-list>

      <ion-list>
        <ion-list-header><ion-label>Quién me debe</ion-label></ion-list-header>
        @for (d of negocio.deudores(); track d.cliente.id) {
          <ion-item [routerLink]="['/cliente', d.cliente.id]" detail>
            <ion-label>
              <h2>{{ d.cliente.nombre }}</h2>
              <p>{{ d.pedidos }} pedido{{ d.pedidos === 1 ? '' : 's' }} con saldo</p>
            </ion-label>
            <ion-note slot="end" color="danger">{{ dinero(d.saldo) }}</ion-note>
          </ion-item>
        } @empty {
          <ion-item><ion-note>Nadie te debe. 🎉</ion-note></ion-item>
        }
      </ion-list>
    </ion-content>
  `,
  styles: `
    .tarjetas {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 12px;
      padding: 16px;
    }
    .tarjeta {
      display: flex;
      flex-direction: column;
      gap: 4px;
      padding: 16px;
      border-radius: 14px;
      background: var(--ion-color-light);
      color: var(--ion-text-color);
      text-decoration: none;
    }
    .tarjeta.alerta {
      background: var(--ion-color-danger);
      color: var(--ion-color-danger-contrast);
    }
    .numero {
      font-size: 2rem;
      font-weight: 700;
      line-height: 1.1;
    }
    .numero.dinero {
      font-size: 1.4rem;
    }
    .etiqueta {
      font-size: 0.9rem;
      opacity: 0.8;
    }
  `,
})
export class InicioPage {
  readonly negocio = inject(Negocio);
  private readonly sync = inject(Sincronizador);
  readonly resumen = this.negocio.resumen;
  readonly proximas = computed(() =>
    this.negocio
      .pedidos()
      .filter((v) => v.pedido.estado === 'PENDIENTE')
      .slice(0, 8),
  );
  readonly hoy = hoy();
  readonly dinero = dinero;
  readonly fechaCorta = fechaCorta;

  async refrescar(evento: CustomEvent): Promise<void> {
    await this.sync.sincronizar();
    (evento.target as HTMLIonRefresherElement).complete();
  }
}
