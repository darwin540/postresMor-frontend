import type { OnInit } from '@angular/core';
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IonButton, IonContent, IonInput, ModalController } from '@ionic/angular';

import type { Producto, TipoProduccion } from '../datos/modelos';

import { ContadorComponent } from './contador.component';

export interface ProduccionElegida {
  productoId: string;
  /** Ya con signo: negativa para un ajuste. */
  cantidad: number;
  tipo: TipoProduccion;
  notas: string;
}

/**
 * Hoja inferior para "Hice lasañas" o "Ajuste" (se dañaron, regalé, me comí una…).
 * Recibe sus datos por componentProps (propiedades simples, no signals).
 */
@Component({
  selector: 'app-hoja-produccion',
  imports: [FormsModule, ContadorComponent, IonButton, IonContent, IonInput],
  template: `
    <ion-content class="ion-padding">
      <h2 class="titulo">{{ esAjuste ? '¿Cuántas salieron del inventario?' : '¿Cuántas hiciste?' }}</h2>
      @if (esAjuste) {
        <p class="sub">Por ejemplo si se dañó una o la regalaste. Se restan de las hechas.</p>
      }

      @if (productos.length > 1) {
        <div class="opciones sin-margen">
          @for (p of productos; track p.id) {
            <button type="button" class="opcion" [class.elegida]="productoId() === p.id" (click)="productoId.set(p.id)">
              {{ p.nombre }}
            </button>
          }
        </div>
      } @else if (productos.length === 1) {
        <p class="producto">{{ productos[0].nombre }}</p>
      }

      <div class="cantidad">
        <app-contador [(valor)]="cantidad" [minimo]="0" />
      </div>
      <div class="opciones sin-margen centrado">
        @for (n of rapidas; track n) {
          <button type="button" class="opcion" (click)="cantidad.set(cantidad() + n)">+{{ n }}</button>
        }
      </div>

      <ion-input
        class="nota"
        fill="outline"
        label="Nota (opcional)"
        labelPlacement="floating"
        [ngModel]="notas()"
        (ngModelChange)="notas.set($event ?? '')"
      ></ion-input>

      <ion-button
        expand="block"
        size="large"
        [color]="esAjuste ? 'secondary' : 'tertiary'"
        [disabled]="!valido()"
        (click)="guardar()"
      >
        {{ esAjuste ? 'Restar ' + cantidad() : 'Agregar ' + cantidad() + ' al inventario' }}
      </ion-button>
    </ion-content>
  `,
  styles: `
    .titulo {
      margin: 8px 0 4px;
    }
    .sub {
      margin: 0 0 12px;
      color: var(--ion-color-medium);
    }
    .producto {
      font-weight: 800;
      color: var(--pm-fucsia);
      margin: 6px 0;
    }
    .opciones.sin-margen {
      padding: 0;
    }
    .centrado {
      justify-content: center;
    }
    .cantidad {
      display: flex;
      justify-content: center;
      margin: 22px 0 12px;
      transform: scale(1.3);
    }
    .nota {
      margin: 18px 0;
      --background: #fff;
      --border-radius: 14px;
    }
  `,
})
export class HojaProduccionComponent implements OnInit {
  // Llegan por componentProps.
  productos: Producto[] = [];
  productoInicial?: string;
  tipo: TipoProduccion = 'PRODUCCION';

  private readonly modales = inject(ModalController);

  readonly productoId = signal('');
  readonly cantidad = signal(1);
  readonly notas = signal('');
  readonly valido = computed(() => !!this.productoId() && this.cantidad() > 0);
  readonly rapidas = [1, 5, 10];

  get esAjuste(): boolean {
    return this.tipo === 'AJUSTE';
  }

  ngOnInit(): void {
    this.productoId.set(this.productoInicial ?? this.productos[0]?.id ?? '');
  }

  guardar(): void {
    const cantidad = this.esAjuste ? -this.cantidad() : this.cantidad();
    void this.modales.dismiss(
      { productoId: this.productoId(), cantidad, tipo: this.tipo, notas: this.notas() } satisfies ProduccionElegida,
      'guardar',
    );
  }
}
