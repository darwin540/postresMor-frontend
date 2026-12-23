import { computed, Injectable, signal } from '@angular/core';

import { fechaTexto } from './formato';

/**
 * Hora actual como signal. La app queda abierta en el celular por días: sin esto,
 * "Hoy", "Mañana" y "Atrasado" se quedarían pegados en el día en que se abrió.
 */
@Injectable({ providedIn: 'root' })
export class Reloj {
  readonly ahora = signal(new Date());
  /** YYYY-MM-DD. Solo cambia (y repinta) cuando cambia el día. */
  readonly dia = computed(() => fechaTexto(this.ahora()));

  constructor() {
    const actualizar = () => this.ahora.set(new Date());
    setInterval(actualizar, 60_000);
    // Android pausa los temporizadores en segundo plano: ponerse al día al volver.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) actualizar();
    });
  }
}
