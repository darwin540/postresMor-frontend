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
  IonSearchbar,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { peopleOutline, personAdd } from 'ionicons/icons';

import { EstadoSyncComponent } from '../componentes/estado-sync.component';
import { MarcaComponent } from '../componentes/marca.component';
import { Acciones } from '../datos/acciones.service';
import { Almacen } from '../datos/almacen.service';
import { colorAvatar, dinero, iniciales, nuevoId } from '../datos/formato';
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
    MarcaComponent,
    IonButtons,
    IonContent,
    IonFab,
    IonFabButton,
    IonHeader,
    IonIcon,
    IonSearchbar,
    IonToolbar,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <app-marca titulo="Clientes" [subtitulo]="negocio.clientes().length + ' en total'" />
        <ion-buttons slot="end"><app-estado-sync /></ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-searchbar
          placeholder="Buscar por nombre o celular"
          [value]="busqueda()"
          (ionInput)="busqueda.set($any($event.target).value ?? '')"
        ></ion-searchbar>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="espacio"></div>
      @for (c of lista(); track c.cliente.id) {
        <a class="tarjeta tocable fila" [routerLink]="['/cliente', c.cliente.id]">
          <div class="avatar" [style.background]="colorAvatar(c.cliente.nombre)">{{ iniciales(c.cliente.nombre) }}</div>
          <div class="crece">
            <div class="nombre">{{ c.cliente.nombre }}</div>
            <div class="detalle">
              {{ c.pedidos }} pedido{{ c.pedidos === 1 ? '' : 's'
              }}{{ c.cliente.telefono ? ' · ' + c.cliente.telefono : '' }}
            </div>
          </div>
          @if (c.saldo > 0) {
            <span class="pastilla rojo">Debe {{ dinero(c.saldo) }}</span>
          } @else if (c.pedidos > 0) {
            <span class="pastilla verde">Al día</span>
          }
        </a>
      } @empty {
        <div class="vacio">
          <ion-icon name="people-outline"></ion-icon>
          <p>{{ busqueda() ? 'Nadie con ese nombre.' : 'Aún no hay clientes. Se crean solos al anotar un pedido.' }}</p>
        </div>
      }

      <ion-fab slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button (click)="nuevo()" aria-label="Nuevo cliente"
          ><ion-icon name="person-add"></ion-icon
        ></ion-fab-button>
      </ion-fab>
    </ion-content>
  `,
  styles: `
    .espacio {
      height: 8px;
    }
  `,
})
export class ClientesPage {
  readonly negocio = inject(Negocio);
  private readonly almacen = inject(Almacen);
  private readonly acciones = inject(Acciones);
  private readonly alertas = inject(AlertController);
  private readonly router = inject(Router);

  readonly busqueda = signal('');
  readonly lista = computed(() => {
    const saldos = new Map(this.negocio.deudores().map((d) => [d.cliente.id, d.saldo]));
    const pedidos = new Map<string, number>();
    for (const v of this.negocio.pedidos()) pedidos.set(v.pedido.clienteId, (pedidos.get(v.pedido.clienteId) ?? 0) + 1);
    const texto = sinTildes(this.busqueda().trim());
    return (
      this.negocio
        .clientes()
        .filter((c) => !texto || sinTildes(c.nombre).includes(texto) || (c.telefono ?? '').includes(texto))
        .map((cliente) => ({ cliente, saldo: saldos.get(cliente.id) ?? 0, pedidos: pedidos.get(cliente.id) ?? 0 }))
        // Primero quienes deben, luego por nombre.
        .sort((a, b) => b.saldo - a.saldo || a.cliente.nombre.localeCompare(b.cliente.nombre))
    );
  });
  readonly dinero = dinero;
  readonly iniciales = iniciales;
  readonly colorAvatar = colorAvatar;

  constructor() {
    addIcons({ peopleOutline, personAdd });
  }

  async nuevo(): Promise<void> {
    const alerta = await this.alertas.create({
      header: 'Nuevo cliente',
      inputs: [
        { name: 'nombre', type: 'text', placeholder: 'Nombre', attributes: { autocapitalize: 'words' } },
        { name: 'telefono', type: 'tel', placeholder: 'Celular (opcional)' },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Guardar',
          role: 'confirm',
          handler: (v: { nombre: string }) => {
            const listo = !!v.nombre?.trim();
            alerta.message = listo ? '' : 'Escribe el nombre.';
            return listo;
          },
        },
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
    await this.acciones.avisar(`${nombre} agregado`);
    await this.router.navigate(['/cliente', cliente.id]);
  }
}
