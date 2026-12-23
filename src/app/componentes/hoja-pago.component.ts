import type { OnInit } from '@angular/core';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButton, IonContent, IonIcon, IonInput, ModalController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  cardOutline,
  cashOutline,
  ellipsisHorizontalCircleOutline,
  phonePortraitOutline,
  swapHorizontalOutline,
} from 'ionicons/icons';

import { dinero } from '../datos/formato';
import { METODOS_PAGO } from '../datos/modelos';
import type { MetodoPago } from '../datos/modelos';

export interface PagoElegido {
  monto: number;
  metodo: MetodoPago;
}

const ICONOS: Record<MetodoPago, string> = {
  EFECTIVO: 'cash-outline',
  NEQUI: 'phone-portrait-outline',
  DAVIPLATA: 'phone-portrait-outline',
  TRANSFERENCIA: 'swap-horizontal-outline',
  TARJETA: 'card-outline',
  OTRO: 'ellipsis-horizontal-circle-outline',
};

/**
 * Hoja inferior para registrar un pago: monto (con atajos "Todo" y "La mitad") y método.
 * Devuelve un PagoElegido al cerrarse con "Guardar".
 * Recibe sus datos por componentProps (propiedades simples, no signals).
 */
@Component({
  selector: 'app-hoja-pago',
  imports: [FormsModule, IonButton, IonContent, IonIcon, IonInput],
  template: `
    <ion-content class="ion-padding">
      <h2 class="titulo">{{ titulo }}</h2>
      <p class="sub">
        Debe <strong>{{ dinero(saldo) }}</strong>
      </p>

      <div class="monto">
        <span>$</span>
        <ion-input
          type="number"
          inputmode="numeric"
          aria-label="Monto"
          [ngModel]="monto() || null"
          (ngModelChange)="monto.set(redondear(+$event || 0))"
        ></ion-input>
      </div>
      <div class="opciones sin-margen">
        <button type="button" class="opcion" [class.elegida]="monto() === saldo" (click)="monto.set(saldo)">
          Todo
        </button>
        <button type="button" class="opcion" [class.elegida]="monto() === mitad" (click)="monto.set(mitad)">
          La mitad
        </button>
      </div>

      @if (sobra() > 0) {
        <p class="sobra" role="alert">Son {{ dinero(sobra()) }} más de lo que debe. Revisa si sobra un cero.</p>
      }

      <p class="etiqueta">¿Cómo pagó?</p>
      <div class="metodos">
        @for (m of metodos; track m.valor) {
          <button type="button" class="opcion" [class.elegida]="metodo() === m.valor" (click)="metodo.set(m.valor)">
            <ion-icon [name]="iconos[m.valor]"></ion-icon>{{ m.nombre }}
          </button>
        }
      </div>

      <ion-button expand="block" size="large" class="guardar" [disabled]="!valido()" (click)="guardar()">
        {{ sobra() > 0 ? 'Guardar igual' : 'Guardar pago de' }} {{ dinero(monto()) }}
      </ion-button>
    </ion-content>
  `,
  styles: `
    .titulo {
      margin: 8px 0 0;
    }
    .sub {
      margin: 4px 0 16px;
      color: var(--ion-color-medium);
    }
    .monto {
      display: flex;
      align-items: center;
      gap: 6px;
      background: #fff;
      border-radius: 16px;
      padding: 4px 16px;
      font-size: 2rem;
      font-weight: 800;
      color: var(--pm-morado);
      margin-bottom: 10px;
      border: 2px solid var(--pm-fucsia-suave);
    }
    .monto ion-input {
      font-size: 2rem;
      font-weight: 800;
      --color: var(--pm-morado);
    }
    .opciones.sin-margen {
      padding: 0;
    }
    .sobra {
      margin: 12px 0 0;
      font-weight: 700;
      color: var(--ion-color-danger);
    }
    .etiqueta {
      font-weight: 800;
      color: var(--pm-morado);
      margin: 18px 0 8px;
    }
    .metodos {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
    }
    .metodos .opcion {
      justify-content: flex-start;
    }
    .guardar {
      margin-top: 20px;
      --background: var(--ion-color-success);
    }
  `,
})
export class HojaPagoComponent implements OnInit {
  // Llegan por componentProps.
  titulo = 'Registrar pago';
  saldo = 0;

  private readonly modales = inject(ModalController);

  readonly monto = signal(0);
  readonly metodo = signal<MetodoPago>('EFECTIVO');
  readonly valido = computed(() => this.monto() > 0);
  /** Lo que pasa del saldo. Se permite (propina, vueltas), pero avisando. */
  readonly sobra = computed(() => Math.max(0, this.monto() - this.saldo));
  readonly redondear = Math.round;
  readonly metodos = METODOS_PAGO;
  readonly iconos = ICONOS;
  readonly dinero = dinero;
  mitad = 0;

  constructor() {
    addIcons({
      cardOutline,
      cashOutline,
      ellipsisHorizontalCircleOutline,
      phonePortraitOutline,
      swapHorizontalOutline,
    });
  }

  ngOnInit(): void {
    this.mitad = Math.round(this.saldo / 2);
    this.monto.set(this.saldo);
  }

  guardar(): void {
    void this.modales.dismiss({ monto: this.monto(), metodo: this.metodo() } satisfies PagoElegido, 'guardar');
  }
}
