import { Component, input } from '@angular/core';

/** Logo + título de la pantalla, para la barra superior de las pestañas. */
@Component({
  selector: 'app-marca',
  template: `
    <img src="assets/logo.png" alt="Postres Mor" width="40" height="40" />
    <div class="textos">
      <span class="titulo">{{ titulo() }}</span>
      @if (subtitulo()) {
        <span class="subtitulo">{{ subtitulo() }}</span>
      }
    </div>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 6px 0 6px 12px;
      min-width: 0;
    }
    img {
      border-radius: 50%;
      box-shadow: 0 2px 8px rgba(214, 21, 111, 0.25);
      flex: none;
    }
    .textos {
      display: flex;
      flex-direction: column;
      min-width: 0;
      line-height: 1.15;
    }
    .titulo {
      font-size: 1.3rem;
      font-weight: 800;
      color: var(--pm-morado);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .subtitulo {
      font-size: 0.82rem;
      color: var(--ion-color-medium);
      font-weight: 600;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
  `,
})
export class MarcaComponent {
  readonly titulo = input.required<string>();
  readonly subtitulo = input<string>();
}
