import { Component, computed, inject } from '@angular/core';
import {
  AlertController,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { add, createOutline, removeCircleOutline, trashOutline } from 'ionicons/icons';

import { EstadoSyncComponent } from '../componentes/estado-sync.component';
import { Almacen } from '../datos/almacen.service';
import { dinero, fechaCorta, hoy, nuevoId } from '../datos/formato';
import type { Produccion, Producto } from '../datos/modelos';
import { Negocio } from '../datos/negocio.service';

@Component({
  selector: 'app-inventario',
  imports: [
    EstadoSyncComponent,
    IonButton,
    IonButtons,
    IonCard,
    IonCardContent,
    IonCardHeader,
    IonCardSubtitle,
    IonCardTitle,
    IonContent,
    IonHeader,
    IonIcon,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header>
      <ion-toolbar color="primary">
        <ion-title>Inventario</ion-title>
        <ion-buttons slot="end"><app-estado-sync /></ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      @for (f of negocio.inventario(); track f.producto.id) {
        <ion-card>
          <ion-card-header>
            <ion-card-title (click)="editarProducto(f.producto)">
              {{ f.producto.nombre }} <ion-icon name="create-outline" class="lapiz"></ion-icon>
            </ion-card-title>
            <ion-card-subtitle
              >{{ dinero(f.producto.precio) }}{{ f.producto.activo ? '' : ' · No se vende' }}</ion-card-subtitle
            >
          </ion-card-header>
          <ion-card-content>
            <div class="cifras">
              <div>
                <strong>{{ f.hechas }}</strong><span>Hechas</span>
              </div>
              <div>
                <strong>{{ f.encargadas }}</strong><span>Encargadas</span>
              </div>
              <div [class.falta]="f.disponibles < 0">
                <strong>{{ f.disponibles }}</strong><span>{{ f.disponibles < 0 ? 'Faltan' : 'Libres' }}</span>
              </div>
            </div>
            <div class="botones">
              <ion-button (click)="registrar(f.producto, 'PRODUCCION')">
                <ion-icon name="add" slot="start"></ion-icon>Hice lasañas
              </ion-button>
              <ion-button fill="outline" color="medium" (click)="registrar(f.producto, 'AJUSTE')">
                <ion-icon name="remove-circle-outline" slot="start"></ion-icon>Ajuste
              </ion-button>
            </div>
          </ion-card-content>
        </ion-card>
      } @empty {
        <div class="ion-padding">
          <p>Aún no hay productos. Crea uno por cada tipo de lasaña que vendes, con su precio.</p>
        </div>
      }

      <div class="ion-padding">
        <ion-button expand="block" fill="outline" (click)="editarProducto()">Nuevo producto</ion-button>
      </div>

      <ion-list>
        <ion-list-header><ion-label>Historial</ion-label></ion-list-header>
        @for (m of historial(); track m.id) {
          <ion-item>
            <ion-label>
              <h2>{{ m.cantidad > 0 ? '+' : '' }}{{ m.cantidad }} {{ negocio.nombreProducto(m.productoId) }}</h2>
              <p>
                {{ m.tipo === 'PRODUCCION' ? 'Hechas' : 'Ajuste' }} · {{ fechaCorta(m.fecha)
                }}{{ m.notas ? ' · ' + m.notas : '' }}
              </p>
            </ion-label>
            <ion-button slot="end" fill="clear" color="danger" (click)="borrarMovimiento(m)" aria-label="Borrar">
              <ion-icon name="trash-outline"></ion-icon>
            </ion-button>
          </ion-item>
        } @empty {
          <ion-item><ion-note>Sin movimientos.</ion-note></ion-item>
        }
      </ion-list>
    </ion-content>
  `,
  styles: `
    .cifras {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      text-align: center;
      margin-bottom: 12px;
    }
    .cifras div {
      display: flex;
      flex-direction: column;
    }
    .cifras strong {
      font-size: 1.8rem;
      color: var(--ion-text-color);
    }
    .cifras .falta strong {
      color: var(--ion-color-danger);
    }
    .botones {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }
    .lapiz {
      font-size: 1rem;
      vertical-align: middle;
      opacity: 0.6;
    }
  `,
})
export class InventarioPage {
  readonly negocio = inject(Negocio);
  private readonly almacen = inject(Almacen);
  private readonly alertas = inject(AlertController);

  readonly historial = computed(() => this.negocio.producciones().slice(0, 30));
  readonly dinero = dinero;
  readonly fechaCorta = fechaCorta;

  constructor() {
    addIcons({ add, createOutline, removeCircleOutline, trashOutline });
  }

  async registrar(producto: Producto, tipo: Produccion['tipo']): Promise<void> {
    const esProduccion = tipo === 'PRODUCCION';
    const alerta = await this.alertas.create({
      header: esProduccion ? `¿Cuántas ${producto.nombre} hiciste?` : `Ajuste de ${producto.nombre}`,
      message: esProduccion ? undefined : 'Usa un número negativo para restar (ej. -1 si se dañó una).',
      inputs: [
        {
          name: 'cantidad',
          type: 'number',
          placeholder: esProduccion ? 'Cantidad' : 'Ej. -1',
          min: esProduccion ? 1 : undefined,
        },
        { name: 'notas', type: 'text', placeholder: 'Nota (opcional)' },
      ],
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Guardar', role: 'confirm' },
      ],
    });
    await alerta.present();
    const { role, data } = await alerta.onDidDismiss<{ values: { cantidad: string; notas: string } }>();
    const cantidad = Math.trunc(Number(data?.values.cantidad));
    if (role !== 'confirm' || !cantidad || (esProduccion && cantidad < 0)) return;
    await this.almacen.guardar('producciones', {
      id: nuevoId(),
      productoId: producto.id,
      cantidad,
      tipo,
      fecha: hoy(),
      notas: data?.values.notas.trim() || null,
    });
  }

  async editarProducto(producto?: Producto): Promise<void> {
    const alerta = await this.alertas.create({
      header: producto ? 'Editar producto' : 'Nuevo producto',
      inputs: [
        { name: 'nombre', type: 'text', placeholder: 'Nombre (ej. Boloñesa grande)', value: producto?.nombre },
        { name: 'precio', type: 'number', placeholder: 'Precio', value: producto?.precio },
      ],
      buttons: [
        ...(producto
          ? [
              { text: 'Eliminar', role: 'destructive' },
              { text: producto.activo ? 'Dejar de vender' : 'Volver a vender', role: 'alternar' },
            ]
          : []),
        { text: 'Cancelar', role: 'cancel' },
        { text: 'Guardar', role: 'confirm' },
      ],
    });
    await alerta.present();
    const { role, data } = await alerta.onDidDismiss<{ values: { nombre: string; precio: string } }>();
    if (role === 'destructive' && producto) {
      await this.almacen.eliminar('productos', producto.id);
      return;
    }
    if (role === 'alternar' && producto) {
      await this.almacen.guardar('productos', { ...producto, activo: !producto.activo });
      return;
    }
    const nombre = data?.values.nombre?.trim();
    const precio = Number(data?.values.precio);
    if (role !== 'confirm' || !nombre || !(precio >= 0)) return;
    await this.almacen.guardar('productos', {
      id: producto?.id ?? nuevoId(),
      nombre,
      precio,
      activo: producto?.activo ?? true,
    });
  }

  async borrarMovimiento(m: Produccion): Promise<void> {
    const alerta = await this.alertas.create({
      header: 'Borrar movimiento',
      message: `¿Borrar ${m.cantidad} ${this.negocio.nombreProducto(m.productoId)} del ${fechaCorta(m.fecha)}?`,
      buttons: [
        { text: 'No', role: 'cancel' },
        { text: 'Borrar', role: 'confirm' },
      ],
    });
    await alerta.present();
    if ((await alerta.onDidDismiss()).role === 'confirm') {
      await this.almacen.eliminar('producciones', m.id);
    }
  }
}
