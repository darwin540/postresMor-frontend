import { Location } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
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

import { MarcaComponent } from '../componentes/marca.component';
import { Almacen } from '../datos/almacen.service';
import { informeMes } from '../datos/calculos';
import { celdaCsv, dinero } from '../datos/formato';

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
          <ion-button (click)="atras()" aria-label="Volver"><ion-icon slot="icon-only" name="arrow-back-outline"></ion-icon></ion-button>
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
      ...i.porProducto.map((p) => [p.nombre, p.unidades, p.ventas].map(celdaCsv).join(';')),
      '',
      'Método;Monto',
      ...i.porMetodo.map((m) => `${m.nombre};${m.monto}`),
    ];
    const csv = '\ufeff' + lineas.join('\n');
    const filename = `informe-postres-mor_${i.mes}.csv`;
    await compartirArchivo(filename, csv, 'text/csv;charset=utf-8');
  }
}

/**
 * En el celular: escribe el archivo en la caché de la app y abre el menú de compartir de Android
 * (WhatsApp, Drive, correo…). El navegador de la WebView no puede descargar archivos por sí solo.
 * En el navegador del computador: lo descarga.
 */
async function compartirArchivo(filename: string, contenido: string, mime: string): Promise<void> {
  if (Capacitor.isNativePlatform()) {
    await Filesystem.writeFile({
      path: filename,
      data: contenido,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    const { uri } = await Filesystem.getUri({ path: filename, directory: Directory.Cache });
    await Share.share({ title: 'Informe Postres Mor', text: filename, files: [uri], dialogTitle: 'Guardar o enviar informe' });
    return;
  }
  const url = URL.createObjectURL(new Blob([contenido], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
