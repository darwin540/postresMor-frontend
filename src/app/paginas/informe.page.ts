import { Component, computed, inject, signal } from '@angular/core';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonSelect,
  IonSelectOption,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowBackOutline, downloadOutline } from 'ionicons/icons';
import { Location } from '@angular/common';

import { MarcaComponent } from '../componentes/marca.component';
import { informeMes } from '../datos/calculos';
import { dinero } from '../datos/formato';
import { Almacen } from '../datos/almacen.service';

function mesActual(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function etiquetaMes(mes: string): string {
  const [a, m] = mes.split('-').map(Number);
  return new Intl.DateTimeFormat('es-CO', { month: 'long', year: 'numeric' }).format(new Date(a, m - 1, 1));
}

function mesesDisponibles(): string[] {
  const lista: string[] = [];
  const ahora = new Date();
  for (let i = 0; i < 12; i++) {
    const d = new Date(ahora.getFullYear(), ahora.getMonth() - i, 1);
    lista.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  return lista;
}

@Component({
  selector: 'app-informe',
  imports: [
    MarcaComponent,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonSelect,
    IonSelectOption,
    IonToolbar,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button (click)="atras()"><ion-icon slot="icon-only" name="arrow-back-outline"></ion-icon></ion-button>
        </ion-buttons>
        <app-marca titulo="Informe" [subtitulo]="etiqueta()" />
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-list>
        <ion-item>
          <ion-select
            label="Mes"
            labelPlacement="stacked"
            [value]="mes()"
            (ionChange)="cambiarMes($event.detail.value)"
          >
            @for (m of opciones; track m) {
              <ion-select-option [value]="m">{{ etiquetaDe(m) }}</ion-select-option>
            }
          </ion-select>
        </ion-item>
      </ion-list>

      <div class="cifras">
        <div class="cifra"><strong>{{ dinero(informe().ventas) }}</strong><span>Ventas entregadas</span></div>
        <div class="cifra"><strong>{{ informe().unidades }}</strong><span>Unidades</span></div>
        <div class="cifra"><strong>{{ dinero(informe().cobrado) }}</strong><span>Cobrado</span></div>
        <div class="cifra"><strong>{{ dinero(informe().porCobrar) }}</strong><span>Por cobrar</span></div>
      </div>

      <ion-list>
        <ion-list-header><ion-label>Por producto</ion-label></ion-list-header>
        @for (p of informe().porProducto; track p.productoId) {
          <ion-item>
            <ion-label>
              <h3>{{ p.nombre }}</h3>
              <p>{{ p.unidades }} unidades</p>
            </ion-label>
            <ion-note slot="end">{{ dinero(p.ventas) }}</ion-note>
          </ion-item>
        } @empty {
          <ion-item><ion-label>Sin entregas este mes</ion-label></ion-item>
        }
      </ion-list>

      <ion-list>
        <ion-list-header><ion-label>Cobrado por método</ion-label></ion-list-header>
        @for (m of informe().porMetodo; track m.metodo) {
          <ion-item>
            <ion-label>{{ m.nombre }}</ion-label>
            <ion-note slot="end">{{ dinero(m.monto) }}</ion-note>
          </ion-item>
        } @empty {
          <ion-item><ion-label>Sin cobros este mes</ion-label></ion-item>
        }
      </ion-list>

      <div class="ion-padding">
        <ion-button expand="block" (click)="exportar()">
          <ion-icon slot="start" name="download-outline"></ion-icon>
          Exportar a Excel (CSV)
        </ion-button>
      </div>
    </ion-content>
  `,
  styles: `
    .cifras {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 0.75rem;
      padding: 0.75rem 1rem;
    }
    .cifra {
      background: var(--ion-color-light);
      border-radius: 12px;
      padding: 0.85rem;
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
    }
    .cifra strong {
      font-size: 1.15rem;
    }
    .cifra span {
      font-size: 0.8rem;
      color: var(--ion-color-medium);
    }
  `,
})
export class InformePage {
  private readonly location = inject(Location);
  private readonly almacen = inject(Almacen);

  readonly mes = signal(mesActual());
  readonly opciones = mesesDisponibles();
  readonly dinero = dinero;

  readonly informe = computed(() =>
    informeMes(this.almacen.productos(), this.almacen.pedidos(), this.almacen.pagos(), this.mes()),
  );

  readonly etiqueta = computed(() => etiquetaMes(this.mes()));

  constructor() {
    addIcons({ arrowBackOutline, downloadOutline });
  }

  etiquetaDe = etiquetaMes;

  cambiarMes(valor: string): void {
    if (valor) this.mes.set(valor);
  }

  atras(): void {
    this.location.back();
  }

  async exportar(): Promise<void> {
    const i = this.informe();
    const lineas = [
      'Informe Postres Mor',
      `Mes;${i.mes}`,
      `Ventas;${i.ventas}`,
      `Unidades;${i.unidades}`,
      `Cobrado;${i.cobrado}`,
      `Por cobrar;${i.porCobrar}`,
      '',
      'Producto;Unidades;Ventas',
      ...i.porProducto.map((p) => `${p.nombre};${p.unidades};${p.ventas}`),
      '',
      'Método;Monto',
      ...i.porMetodo.map((m) => `${m.nombre};${m.monto}`),
    ];
    const csv = '\ufeff' + lineas.join('\n');
    const filename = `informe-postres-mor_${i.mes}.csv`;
    const file = new File([csv], filename, { type: 'text/csv;charset=utf-8' });
    const nav = navigator as Navigator & {
      canShare?: (data: ShareData) => boolean;
      share?: (data: ShareData) => Promise<void>;
    };
    if (nav.canShare?.({ files: [file] })) {
      await nav.share({ files: [file], title: 'Informe Postres Mor', text: filename });
      return;
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }
}
