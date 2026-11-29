import { Component, input, model } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, remove } from 'ionicons/icons';

/** Selector de cantidad con botones grandes − y +. */
@Component({
  selector: 'app-contador',
  imports: [IonIcon],
  template: `
    <button
      type="button"
      class="boton"
      (click)="cambiar(-1); $event.stopPropagation()"
      [disabled]="valor() <= minimo()"
      aria-label="Quitar uno"
    >
      <ion-icon name="remove"></ion-icon>
    </button>
    <span class="valor" [class.cero]="valor() === 0" aria-live="polite">{{ valor() }}</span>
    <button type="button" class="boton mas" (click)="cambiar(1); $event.stopPropagation()" aria-label="Agregar uno">
      <ion-icon name="add"></ion-icon>
    </button>
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .boton {
      width: 44px;
      height: 44px;
      border-radius: 50%;
      border: 2px solid var(--pm-fucsia);
      background: #fff;
      color: var(--pm-fucsia);
      display: grid;
      place-items: center;
      font-size: 1.3rem;
      padding: 0;
    }
    .boton.mas {
      background: var(--pm-fucsia);
      color: #fff;
    }
    .boton:disabled {
      opacity: 0.35;
    }
    .valor {
      min-width: 34px;
      text-align: center;
      font-size: 1.35rem;
      font-weight: 800;
      color: var(--pm-morado);
    }
    .valor.cero {
      color: var(--ion-color-medium);
    }
  `,
})
export class ContadorComponent {
  readonly valor = model(0);
  readonly minimo = input(0);

  constructor() {
    addIcons({ add, remove });
  }

  cambiar(delta: number): void {
    this.valor.set(Math.max(this.minimo(), this.valor() + delta));
  }
}
