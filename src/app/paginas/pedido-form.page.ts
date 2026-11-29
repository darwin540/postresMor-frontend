import type { OnInit } from '@angular/core';
import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonTitle,
  IonToolbar,
  ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { addCircleOutline, trashOutline } from 'ionicons/icons';

import { Almacen } from '../datos/almacen.service';
import { dinero, hoy, nuevoId } from '../datos/formato';
import type { PedidoItem } from '../datos/modelos';
import { Negocio } from '../datos/negocio.service';

const CLIENTE_NUEVO = '__nuevo';

@Component({
  selector: 'app-pedido-form',
  imports: [
    FormsModule,
    RouterLink,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonHeader,
    IonIcon,
    IonInput,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-buttons slot="start"><ion-back-button defaultHref="/tabs/pedidos"></ion-back-button></ion-buttons>
        <ion-title>{{ id() ? 'Editar pedido' : 'Nuevo pedido' }}</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      @if (negocio.productosActivos().length === 0) {
        <div class="ion-padding">
          <p>Primero crea al menos un producto (por ejemplo "Lasaña boloñesa grande") con su precio.</p>
          <ion-button routerLink="/tabs/inventario">Ir a Inventario</ion-button>
        </div>
      } @else {
        <ion-list>
          <ion-list-header><ion-label>Cliente</ion-label></ion-list-header>
          <ion-item>
            <ion-select
              cancelText="Cancelar"
              okText="Aceptar"
              label="Cliente"
              labelPlacement="stacked"
              placeholder="Elige un cliente"
              [(ngModel)]="clienteId"
            >
              <ion-select-option [value]="clienteNuevo">+ Cliente nuevo</ion-select-option>
              @for (c of negocio.clientes(); track c.id) {
                <ion-select-option [value]="c.id">{{ c.nombre }}</ion-select-option>
              }
            </ion-select>
          </ion-item>
          @if (clienteId() === clienteNuevo) {
            <ion-item>
              <ion-input
                label="Nombre"
                labelPlacement="stacked"
                [(ngModel)]="nuevoNombre"
                autocapitalize="words"
              ></ion-input>
            </ion-item>
            <ion-item>
              <ion-input
                label="Teléfono (opcional)"
                labelPlacement="stacked"
                type="tel"
                [(ngModel)]="nuevoTelefono"
              ></ion-input>
            </ion-item>
          }

          <ion-list-header><ion-label>Lasañas</ion-label></ion-list-header>
          @for (item of items(); track item.id; let i = $index) {
            <ion-item>
              <ion-select
                cancelText="Cancelar"
                okText="Aceptar"
                label="Producto"
                labelPlacement="stacked"
                [ngModel]="item.productoId"
                (ngModelChange)="cambiarProducto(i, $event)"
              >
                @for (p of negocio.productosActivos(); track p.id) {
                  <ion-select-option [value]="p.id">{{ p.nombre }}</ion-select-option>
                }
              </ion-select>
              <ion-button slot="end" fill="clear" color="danger" (click)="quitarItem(i)" aria-label="Quitar">
                <ion-icon name="trash-outline"></ion-icon>
              </ion-button>
            </ion-item>
            <ion-item lines="full">
              <ion-input
                label="Cantidad"
                labelPlacement="stacked"
                type="number"
                inputmode="numeric"
                min="1"
                [ngModel]="item.cantidad"
                (ngModelChange)="cambiarItem(i, { cantidad: +$event })"
              ></ion-input>
              <ion-input
                label="Precio c/u"
                labelPlacement="stacked"
                type="number"
                inputmode="numeric"
                [ngModel]="item.precioUnitario"
                (ngModelChange)="cambiarItem(i, { precioUnitario: +$event })"
              ></ion-input>
            </ion-item>
          }
          <ion-item button (click)="agregarItem()">
            <ion-icon name="add-circle-outline" slot="start"></ion-icon>
            <ion-label>Agregar otra lasaña</ion-label>
          </ion-item>
          <ion-item>
            <ion-label><strong>Total</strong></ion-label>
            <ion-note slot="end"
              ><strong>{{ dinero(total()) }}</strong></ion-note
            >
          </ion-item>

          <ion-list-header><ion-label>Entrega</ion-label></ion-list-header>
          <ion-item>
            <ion-input
              label="Fecha de entrega"
              labelPlacement="stacked"
              type="date"
              [(ngModel)]="fechaEntrega"
            ></ion-input>
          </ion-item>
          <ion-item>
            <ion-textarea label="Notas" labelPlacement="stacked" autoGrow [(ngModel)]="notas"></ion-textarea>
          </ion-item>
        </ion-list>

        <div class="ion-padding">
          <ion-button expand="block" size="large" (click)="guardar()">Guardar pedido</ion-button>
        </div>
      }
    </ion-content>
  `,
})
export class PedidoFormPage implements OnInit {
  /** Del parámetro de ruta (al editar). */
  readonly id = input<string>();
  /** Del query param ?cliente= (al crear desde un cliente). */
  readonly cliente = input<string>();

  readonly negocio = inject(Negocio);
  private readonly almacen = inject(Almacen);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastController);

  readonly clienteNuevo = CLIENTE_NUEVO;
  readonly clienteId = signal('');
  readonly nuevoNombre = signal('');
  readonly nuevoTelefono = signal('');
  readonly fechaEntrega = signal('');
  readonly notas = signal('');
  readonly items = signal<PedidoItem[]>([]);
  readonly total = computed(() => this.items().reduce((s, i) => s + (i.cantidad || 0) * (i.precioUnitario || 0), 0));
  readonly dinero = dinero;

  constructor() {
    addIcons({ addCircleOutline, trashOutline });
  }

  async ngOnInit(): Promise<void> {
    await this.almacen.listo;
    const pedido = this.id() ? this.almacen.buscar('pedidos', this.id()!) : undefined;
    if (pedido) {
      this.clienteId.set(pedido.clienteId);
      this.fechaEntrega.set(pedido.fechaEntrega ?? '');
      this.notas.set(pedido.notas ?? '');
      this.items.set(pedido.items.map((i) => ({ ...i })));
    } else {
      this.clienteId.set(this.cliente() ?? '');
      this.agregarItem();
    }
  }

  agregarItem(): void {
    const primero = this.negocio.productosActivos()[0];
    this.items.update((l) => [
      ...l,
      { id: nuevoId(), productoId: primero?.id ?? '', cantidad: 1, precioUnitario: primero?.precio ?? 0 },
    ]);
  }

  quitarItem(indice: number): void {
    this.items.update((l) => l.filter((_, i) => i !== indice));
  }

  cambiarItem(indice: number, cambio: Partial<PedidoItem>): void {
    this.items.update((l) => l.map((item, i) => (i === indice ? { ...item, ...cambio } : item)));
  }

  cambiarProducto(indice: number, productoId: string): void {
    const precio = this.almacen.buscar('productos', productoId)?.precio ?? 0;
    this.cambiarItem(indice, { productoId, precioUnitario: precio });
  }

  async guardar(): Promise<void> {
    const items = this.items().filter((i) => i.productoId && i.cantidad > 0);
    const esNuevo = this.clienteId() === CLIENTE_NUEVO;
    if (!this.clienteId() || (esNuevo && !this.nuevoNombre().trim())) {
      return this.avisar('Elige un cliente o escribe el nombre del nuevo.');
    }
    if (items.length === 0) {
      return this.avisar('Agrega al menos una lasaña con cantidad mayor que cero.');
    }

    let clienteId = this.clienteId();
    if (esNuevo) {
      const cliente = await this.almacen.guardar('clientes', {
        id: nuevoId(),
        nombre: this.nuevoNombre().trim(),
        telefono: this.nuevoTelefono().trim() || null,
      });
      clienteId = cliente.id;
    }

    const existente = this.id() ? this.almacen.buscar('pedidos', this.id()!) : undefined;
    const pedido = await this.almacen.guardar('pedidos', {
      id: existente?.id ?? nuevoId(),
      clienteId,
      fechaPedido: existente?.fechaPedido ?? hoy(),
      fechaEntrega: this.fechaEntrega() || null,
      estado: existente?.estado ?? 'PENDIENTE',
      notas: this.notas().trim() || null,
      items,
    });
    await this.router.navigate(['/pedido', pedido.id], { replaceUrl: true });
  }

  private async avisar(mensaje: string): Promise<void> {
    const t = await this.toast.create({ message: mensaje, duration: 2500, color: 'warning' });
    await t.present();
  }
}
