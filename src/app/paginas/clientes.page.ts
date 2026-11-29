import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import {
  AlertController,
  IonButtons,
  IonContent,
  IonFab,
  IonFabButton,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonNote,
  IonSearchbar,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { personAdd } from 'ionicons/icons';

import { EstadoSyncComponent } from '../componentes/estado-sync.component';
import { Almacen } from '../datos/almacen.service';
import { dinero, nuevoId } from '../datos/formato';
import { Negocio } from '../datos/negocio.service';

const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

@Component({
  selector: 'app-clientes',
  imports: [
    RouterLink,
    EstadoSyncComponent,
    IonButtons,
    IonContent,
    IonFab,
    IonFabButton,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonNote,
    IonSearchbar,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-title>Clientes</ion-title>
        <ion-buttons slot="end"><app-estado-sync /></ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-searchbar
          placeholder="Buscar"
          [value]="busqueda()"
          (ionInput)="busqueda.set($any($event.target).value ?? '')"
        ></ion-searchbar>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-list>
        @for (c of lista(); track c.cliente.id) {
          <ion-item [routerLink]="['/cliente', c.cliente.id]" detail>
            <ion-label>
              <h2>{{ c.cliente.nombre }}</h2>
              @if (c.cliente.telefono) {
                <p>{{ c.cliente.telefono }}</p>
              }
            </ion-label>
            @if (c.saldo > 0) {
              <ion-note slot="end" color="danger">Debe {{ dinero(c.saldo) }}</ion-note>
            }
          </ion-item>
        } @empty {
          <ion-item><ion-note>No hay clientes. Toca el botón para agregar uno.</ion-note></ion-item>
        }
      </ion-list>

      <ion-fab slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button (click)="nuevo()" aria-label="Nuevo cliente"
          ><ion-icon name="person-add"></ion-icon
        ></ion-fab-button>
      </ion-fab>
    </ion-content>
  `,
})
export class ClientesPage {
  private readonly negocio = inject(Negocio);
  private readonly almacen = inject(Almacen);
  private readonly alertas = inject(AlertController);
  private readonly router = inject(Router);

  readonly busqueda = signal('');
  readonly lista = computed(() => {
    const saldos = new Map(this.negocio.deudores().map((d) => [d.cliente.id, d.saldo]));
    const texto = sinTildes(this.busqueda().trim());
    return this.negocio
      .clientes()
      .filter((c) => !texto || sinTildes(c.nombre).includes(texto) || (c.telefono ?? '').includes(texto))
      .map((cliente) => ({ cliente, saldo: saldos.get(cliente.id) ?? 0 }));
  });
  readonly dinero = dinero;

  constructor() {
    addIcons({ personAdd });
  }

  async nuevo(): Promise<void> {
    const alerta = await this.alertas.create({
      header: 'Nuevo cliente',
      inputs: [
        { name: 'nombre', type: 'text', placeholder: 'Nombre', attributes: { autocapitalize: 'words' } },
        { name: 'telefono', type: 'tel', placeholder: 'Teléfono (opcional)' },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Guardar', role: 'confirm' },
      ],
    });
    await alerta.present();
    const { role, data } = await alerta.onDidDismiss<{ values: { nombre: string; telefono: string } }>();
    const nombre = data?.values.nombre?.trim();
    if (role !== 'confirm' || !nombre) return;
    const cliente = await this.almacen.guardar('clientes', {
      id: nuevoId(),
      nombre,
      telefono: data?.values.telefono?.trim() || null,
    });
    await this.router.navigate(['/cliente', cliente.id]);
  }
}
