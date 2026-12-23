import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { IonButton, IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { cashOutline, checkmarkDoneOutline } from 'ionicons/icons';

import { Acciones } from '../datos/acciones.service';
import { colorAvatar, dinero, fechaRelativa, iniciales } from '../datos/formato';
import type { PedidoVista } from '../datos/negocio.service';
import { Negocio } from '../datos/negocio.service';
import { Reloj } from '../datos/reloj.service';

import { Hojas } from './hojas.service';

const TONO_PASTILLA = {
  atrasado: 'rojo',
  hoy: 'amarillo',
  pronto: 'turquesa',
  normal: 'morado',
  'sin-fecha': 'gris',
} as const;

/** Tarjeta de un pedido con acciones de un toque: "Entregado" y "Cobrar". */
@Component({
  selector: 'app-tarjeta-pedido',
  imports: [IonButton, IonIcon],
  template: `
    @let v = vista();
    <div class="tarjeta tocable" role="button" tabindex="0" (click)="abrir()" (keydown.enter)="tecla($event)" (keydown.space)="tecla($event)">
      <div class="fila">
        @if (mostrarCliente()) {
          <div class="avatar" [style.background]="color()">{{ siglas() }}</div>
        }
        <div class="crece">
          <div class="nombre">{{ mostrarCliente() ? (v.cliente?.nombre ?? 'Cliente borrado') : resumenItems() }}</div>
          <div class="detalle">{{ mostrarCliente() ? resumenItems() + ' · ' : '' }}{{ dinero(v.total) }}</div>
        </div>
        @if (v.pedido.estado === 'PENDIENTE') {
          <span class="pastilla" [class]="'pastilla ' + tonoFecha()">{{ fecha().texto }}</span>
        } @else if (v.pedido.estado === 'ENTREGADO') {
          <span class="pastilla verde">Entregado</span>
        } @else {
          <span class="pastilla gris">Cancelado</span>
        }
      </div>

      @if (v.saldo > 0) {
        <div class="saldo">
          <div class="barra"><div class="lleno" [style.width.%]="porcentajePagado()"></div></div>
          <span
            >Debe <strong>{{ dinero(v.saldo) }}</strong></span
          >
        </div>
      } @else if (v.pedido.estado !== 'CANCELADO') {
        <div class="saldo pagado">✓ Pagado</div>
      }

      @if (conAcciones() && (v.pedido.estado === 'PENDIENTE' || v.saldo > 0)) {
        <div class="acciones">
          @if (v.pedido.estado === 'PENDIENTE') {
            <ion-button fill="outline" color="success" (click)="entregar($event)">
              <ion-icon slot="start" name="checkmark-done-outline"></ion-icon>Entregado
            </ion-button>
          }
          @if (v.saldo > 0) {
            <ion-button fill="outline" color="primary" (click)="cobrar($event)">
              <ion-icon slot="start" name="cash-outline"></ion-icon>Cobrar
            </ion-button>
          }
        </div>
      }
    </div>
  `,
  styles: `
    .saldo {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 10px;
      font-size: 0.9rem;
      color: var(--ion-color-danger);
    }
    .saldo.pagado {
      color: var(--ion-color-success);
      font-weight: 700;
    }
    .barra {
      flex: 1;
      height: 8px;
      border-radius: 99px;
      background: var(--pm-fucsia-suave);
      overflow: hidden;
    }
    .lleno {
      height: 100%;
      background: var(--ion-color-success);
      border-radius: 99px;
    }
  `,
})
export class TarjetaPedidoComponent {
  readonly vista = input.required<PedidoVista>();
  readonly mostrarCliente = input(true);
  readonly conAcciones = input(true);

  private readonly router = inject(Router);
  private readonly negocio = inject(Negocio);
  private readonly acciones = inject(Acciones);
  private readonly hojas = inject(Hojas);
  private readonly reloj = inject(Reloj);

  readonly fecha = computed(() => fechaRelativa(this.vista().pedido.fechaEntrega, this.reloj.dia()));
  readonly tonoFecha = computed(() => TONO_PASTILLA[this.fecha().tono]);
  readonly siglas = computed(() => iniciales(this.vista().cliente?.nombre ?? '?'));
  readonly color = computed(() => colorAvatar(this.vista().cliente?.nombre ?? ''));
  readonly porcentajePagado = computed(() => {
    const v = this.vista();
    return v.total > 0 ? Math.min(100, (v.pagado / v.total) * 100) : 0;
  });
  readonly resumenItems = computed(() =>
    this.vista()
      .pedido.items.map((i) => `${i.cantidad} ${this.negocio.nombreProducto(i.productoId)}`)
      .join(', '),
  );
  readonly dinero = dinero;

  constructor() {
    addIcons({ cashOutline, checkmarkDoneOutline });
  }

  abrir(): void {
    void this.router.navigate(['/pedido', this.vista().pedido.id]);
  }

  /** Solo si la tecla fue sobre la tarjeta, no sobre uno de sus botones. */
  tecla(evento: Event): void {
    if (evento.target !== evento.currentTarget) return;
    evento.preventDefault();
    this.abrir();
  }

  entregar(evento: Event): void {
    evento.stopPropagation();
    void this.acciones.cambiarEstado(this.vista().pedido, 'ENTREGADO');
  }

  cobrar(evento: Event): void {
    evento.stopPropagation();
    const v = this.vista();
    void this.hojas.cobrarPedido(v.pedido.id, v.cliente?.nombre ?? 'cliente', v.saldo);
  }
}
