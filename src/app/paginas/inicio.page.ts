import { Component, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonRefresher,
  IonRefresherContent,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addCircle,
  barChartOutline,
  cashOutline,
  logoWhatsapp,
  restaurantOutline,
  sparklesOutline,
} from 'ionicons/icons';

import { EstadoSyncComponent } from '../componentes/estado-sync.component';
import { Hojas } from '../componentes/hojas.service';
import { MarcaComponent } from '../componentes/marca.component';
import { TarjetaPedidoComponent } from '../componentes/tarjeta-pedido.component';
import type { Deudor } from '../datos/calculos';
import { colorAvatar, dinero, enlaceWhatsapp, iniciales, primerNombre } from '../datos/formato';
import { Negocio } from '../datos/negocio.service';
import { Reloj } from '../datos/reloj.service';
import { Sincronizador } from '../datos/sincronizador.service';

const fechaLarga = new Intl.DateTimeFormat('es-CO', { weekday: 'long', day: 'numeric', month: 'long' });

@Component({
  selector: 'app-inicio',
  imports: [
    RouterLink,
    EstadoSyncComponent,
    MarcaComponent,
    TarjetaPedidoComponent,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonRefresher,
    IonRefresherContent,
    IonToolbar,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <app-marca [titulo]="saludo()" [subtitulo]="fechaHoy()" />
        <ion-buttons slot="end"><app-estado-sync /></ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="refrescar($event)">
        <ion-refresher-content></ion-refresher-content>
      </ion-refresher>

      <!-- Acciones principales -->
      <div class="rapidas">
        <button type="button" class="grande" routerLink="/pedido/nuevo">
          <ion-icon name="add-circle"></ion-icon>
          <span>Nuevo pedido</span>
        </button>
        <button type="button" class="mediana turquesa" (click)="hiceLasanas()">
          <ion-icon name="restaurant-outline"></ion-icon>
          <span>Hice lasañas</span>
        </button>
        <button
          type="button"
          class="mediana amarillo"
          routerLink="/tabs/pedidos"
          [queryParams]="{ filtro: 'POR_COBRAR' }"
        >
          <ion-icon name="cash-outline"></ion-icon>
          <span>Cobrar</span>
        </button>
      </div>

      <!-- Resumen -->
      <div class="cifras">
        <a class="cifra" routerLink="/tabs/inventario">
          <strong>{{ resumen().hechas }}</strong><span>Hechas</span>
        </a>
        <a class="cifra" routerLink="/tabs/pedidos">
          <strong>{{ resumen().encargadas }}</strong><span>Encargadas</span>
        </a>
        <a class="cifra" routerLink="/tabs/inventario" [class.falta]="resumen().faltan > 0">
          <strong>{{ resumen().faltan || resumen().libres }}</strong>
          <span>{{ resumen().faltan > 0 ? 'Faltan' : 'Libres' }}</span>
          @if (resumen().faltan > 0 && resumen().libres > 0) {
            <span class="sobran">{{ resumen().libres }} libres de otras</span>
          }
        </a>
      </div>
      <div class="por-cobrar tarjeta">
        <span>Por cobrar</span>
        <strong>{{ dinero(resumen().porCobrar) }}</strong>
      </div>
      <ion-button expand="block" fill="clear" routerLink="/informe">
        <ion-icon slot="start" name="bar-chart-outline"></ion-icon>
        Informe del mes
      </ion-button>

      <!-- Entregas -->
      <div class="seccion">
        <span>Por entregar</span>
        @if (pendientes().length) {
          <span class="contador">{{ pendientes().length }}</span>
        }
      </div>
      @for (v of pendientes().slice(0, 6); track v.pedido.id) {
        <app-tarjeta-pedido [vista]="v" />
      } @empty {
        <div class="vacio">
          <ion-icon name="sparkles-outline"></ion-icon>
          <p>No tienes entregas pendientes.</p>
          <ion-button fill="outline" routerLink="/pedido/nuevo">Anotar un pedido</ion-button>
        </div>
      }
      @if (pendientes().length > 6) {
        <ion-button fill="clear" expand="block" routerLink="/tabs/pedidos"
          >Ver los {{ pendientes().length }} pedidos</ion-button
        >
      }

      <!-- Deudores -->
      @if (negocio.deudores().length) {
        <div class="seccion">
          <span>Quién me debe</span>
          <span class="contador">{{ negocio.deudores().length }}</span>
        </div>
        @for (d of negocio.deudores(); track d.cliente.id) {
          <div
            class="tarjeta tocable"
            role="button"
            tabindex="0"
            (click)="verCliente(d)"
            (keydown.enter)="tecla(d, $event)"
            (keydown.space)="tecla(d, $event)"
          >
            <div class="fila">
              <div class="avatar" [style.background]="colorAvatar(d.cliente.nombre)">
                {{ iniciales(d.cliente.nombre) }}
              </div>
              <div class="crece">
                <div class="nombre">{{ d.cliente.nombre }}</div>
                <div class="detalle">{{ d.pedidos }} pedido{{ d.pedidos === 1 ? '' : 's' }} sin pagar completo</div>
              </div>
              <strong class="debe">{{ dinero(d.saldo) }}</strong>
            </div>
            <div class="acciones">
              <ion-button fill="outline" color="primary" (click)="cobrar(d, $event)">
                <ion-icon slot="start" name="cash-outline"></ion-icon>Cobrar
              </ion-button>
              @if (d.cliente.telefono) {
                <ion-button
                  fill="outline"
                  color="success"
                  [href]="recordatorio(d)"
                  target="_blank"
                  (click)="$event.stopPropagation()"
                >
                  <ion-icon slot="start" name="logo-whatsapp"></ion-icon>Recordar
                </ion-button>
              }
            </div>
          </div>
        }
      }
    </ion-content>
  `,
  styles: `
    .rapidas {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      padding: 8px 16px 4px;
    }
    .rapidas button {
      border: 0;
      border-radius: 20px;
      color: #fff;
      font: inherit;
      font-weight: 800;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 16px;
      box-shadow: 0 4px 14px rgba(75, 18, 72, 0.15);
    }
    .rapidas button:active {
      transform: scale(0.97);
    }
    .rapidas ion-icon {
      font-size: 1.6rem;
    }
    .grande {
      grid-column: span 2;
      background: linear-gradient(135deg, #d6156f, #9c1a7a);
      font-size: 1.25rem;
      justify-content: center;
      padding: 20px !important;
    }
    .grande ion-icon {
      font-size: 2rem !important;
    }
    .turquesa {
      background: linear-gradient(135deg, #12a0a3, #0f7f82);
    }
    .amarillo {
      background: linear-gradient(135deg, #f7c04a, #e89a12);
      color: #3b1238 !important;
    }
    .cifras {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 10px;
      padding: 14px 16px 10px;
    }
    .cifra {
      background: #fff;
      border-radius: 18px;
      padding: 12px 8px;
      text-align: center;
      text-decoration: none;
      box-shadow: 0 2px 10px rgba(75, 18, 72, 0.07);
      display: flex;
      flex-direction: column;
    }
    .cifra strong {
      font-size: 1.9rem;
      font-weight: 800;
      color: var(--pm-morado);
      line-height: 1.1;
    }
    .cifra span {
      font-size: 0.8rem;
      font-weight: 700;
      color: var(--ion-color-medium);
    }
    .cifra.falta {
      background: var(--pm-fucsia-suave);
    }
    .cifra.falta strong,
    .cifra.falta span {
      color: var(--pm-fucsia);
    }
    .cifra.falta .sobran {
      font-size: 0.72rem;
      color: var(--ion-color-medium);
    }
    .por-cobrar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      font-weight: 700;
      color: var(--ion-color-medium);
    }
    .por-cobrar strong {
      font-size: 1.4rem;
      color: var(--pm-fucsia);
    }
    .debe {
      color: var(--ion-color-danger);
      font-size: 1.05rem;
    }
  `,
})
export class InicioPage {
  readonly negocio = inject(Negocio);
  private readonly sync = inject(Sincronizador);
  private readonly hojas = inject(Hojas);
  private readonly router = inject(Router);
  private readonly reloj = inject(Reloj);

  readonly resumen = this.negocio.resumen;
  readonly pendientes = computed(() => this.negocio.pedidos().filter((v) => v.pedido.estado === 'PENDIENTE'));
  readonly fechaHoy = computed(() => fechaLarga.format(this.reloj.ahora()).replace(/^./, (c) => c.toUpperCase()));
  readonly saludo = computed(() => {
    const h = this.reloj.ahora().getHours();
    return h < 12 ? '¡Buenos días!' : h < 19 ? '¡Buenas tardes!' : '¡Buenas noches!';
  });
  readonly dinero = dinero;
  readonly iniciales = iniciales;
  readonly colorAvatar = colorAvatar;

  constructor() {
    addIcons({ addCircle, barChartOutline, cashOutline, logoWhatsapp, restaurantOutline, sparklesOutline });
  }

  async hiceLasanas(): Promise<void> {
    if (!(await this.hojas.produccion('PRODUCCION'))) {
      await this.router.navigateByUrl('/tabs/inventario');
    }
  }

  verCliente(d: Deudor): void {
    void this.router.navigate(['/cliente', d.cliente.id]);
  }

  tecla(d: Deudor, evento: Event): void {
    if (evento.target !== evento.currentTarget) return;
    evento.preventDefault();
    this.verCliente(d);
  }

  cobrar(d: Deudor, evento: Event): void {
    evento.stopPropagation();
    void this.hojas.cobrarCliente(d.cliente.id, d.cliente.nombre, d.saldo);
  }

  recordatorio(d: Deudor): string {
    return enlaceWhatsapp(
      d.cliente.telefono ?? '',
      `Hola ${primerNombre(d.cliente.nombre)} 💕 Te escribo de Postres Mor para recordarte el saldo pendiente de ${dinero(d.saldo)}. ¡Muchas gracias!`,
    );
  }

  async refrescar(evento: CustomEvent): Promise<void> {
    await this.sync.sincronizar();
    (evento.target as HTMLIonRefresherElement).complete();
  }
}
