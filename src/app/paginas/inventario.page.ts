import { Component, computed, inject, signal } from '@angular/core';
import { AlertController, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonToolbar } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  add,
  addCircleOutline,
  createOutline,
  removeCircleOutline,
  restaurantOutline,
  trashOutline,
} from 'ionicons/icons';

import { EstadoSyncComponent } from '../componentes/estado-sync.component';
import { Hojas } from '../componentes/hojas.service';
import { MarcaComponent } from '../componentes/marca.component';
import { Acciones } from '../datos/acciones.service';
import { Almacen } from '../datos/almacen.service';
import { dinero, fechaRelativa, nuevoId } from '../datos/formato';
import type { Produccion, Producto } from '../datos/modelos';
import { Negocio } from '../datos/negocio.service';
import { Reloj } from '../datos/reloj.service';

@Component({
  selector: 'app-inventario',
  imports: [EstadoSyncComponent, MarcaComponent, IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonToolbar],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <app-marca titulo="Inventario" />
        <ion-buttons slot="end"><app-estado-sync /></ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      @for (f of negocio.inventario(); track f.producto.id) {
        <div class="tarjeta producto" [class.inactivo]="!f.producto.activo">
          <div class="fila">
            <div class="crece">
              <div class="nombre">{{ f.producto.nombre }}</div>
              <div class="detalle">{{ dinero(f.producto.precio) }}{{ f.producto.activo ? '' : ' · No se vende' }}</div>
            </div>
            <ion-button fill="clear" color="medium" (click)="editarProducto(f.producto)" aria-label="Editar producto">
              <ion-icon slot="icon-only" name="create-outline"></ion-icon>
            </ion-button>
          </div>

          <div class="cifras">
            <div class="cifra">
              <strong>{{ f.hechas }}</strong><span>Hechas</span>
            </div>
            <div class="cifra">
              <strong>{{ f.encargadas }}</strong><span>Encargadas</span>
            </div>
            <div class="cifra" [class.falta]="f.disponibles < 0" [class.libre]="f.disponibles > 0">
              <strong>{{ f.disponibles < 0 ? -f.disponibles : f.disponibles }}</strong>
              <span>{{ f.disponibles < 0 ? 'Faltan' : 'Libres' }}</span>
            </div>
          </div>

          <div class="acciones">
            <ion-button color="tertiary" (click)="acciones.registrarProduccion(f.producto.id, 1, 'PRODUCCION')">
              <ion-icon slot="start" name="add"></ion-icon>1
            </ion-button>
            <ion-button color="tertiary" fill="outline" (click)="hojas.produccion('PRODUCCION', f.producto.id)">
              Hice varias
            </ion-button>
            <ion-button
              color="medium"
              fill="outline"
              (click)="hojas.produccion('AJUSTE', f.producto.id)"
              aria-label="Ajuste"
            >
              <ion-icon slot="icon-only" name="remove-circle-outline"></ion-icon>
            </ion-button>
          </div>
        </div>
      } @empty {
        <div class="vacio">
          <ion-icon name="restaurant-outline"></ion-icon>
          <p>Crea un producto por cada tipo de lasaña que vendes, con su precio.</p>
        </div>
      }

      <div class="ion-padding-horizontal">
        <ion-button expand="block" fill="outline" (click)="editarProducto()">
          <ion-icon slot="start" name="add-circle-outline"></ion-icon>Nuevo producto
        </ion-button>
      </div>

      @if (historial().length) {
        <div class="seccion"><span>Movimientos recientes</span></div>
        @for (m of historialVisible(); track m.id) {
          <div class="tarjeta fila mov">
            <span class="signo" [class.menos]="m.cantidad < 0">{{ m.cantidad > 0 ? '+' : '' }}{{ m.cantidad }}</span>
            <div class="crece">
              <div class="nombre">{{ negocio.nombreProducto(m.productoId) }}</div>
              <div class="detalle">
                {{ m.tipo === 'PRODUCCION' ? 'Hechas' : 'Ajuste' }} · {{ fechaRelativa(m.fecha, reloj.dia()).texto
                }}{{ m.notas ? ' · ' + m.notas : '' }}
              </div>
            </div>
            <ion-button fill="clear" color="medium" (click)="borrarMovimiento(m)" aria-label="Borrar">
              <ion-icon slot="icon-only" name="trash-outline"></ion-icon>
            </ion-button>
          </div>
        }
        @if (historial().length > historialVisible().length) {
          <ion-button fill="clear" expand="block" (click)="verTodo.set(true)">Ver más</ion-button>
        }
      }
    </ion-content>
  `,
  styles: `
    .producto.inactivo {
      opacity: 0.65;
    }
    .cifras {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
      margin-top: 10px;
    }
    .cifra {
      background: var(--pm-crema);
      border-radius: 14px;
      padding: 8px 4px;
      text-align: center;
      display: flex;
      flex-direction: column;
    }
    .cifra strong {
      font-size: 1.7rem;
      font-weight: 800;
      color: var(--pm-morado);
      line-height: 1.1;
    }
    .cifra span {
      font-size: 0.78rem;
      font-weight: 700;
      color: var(--ion-color-medium);
    }
    .cifra.falta {
      background: var(--pm-fucsia-suave);
    }
    .cifra.falta strong,
    .cifra.falta span {
      color: var(--pm-fucsia);
    }
    .cifra.libre {
      background: var(--pm-turquesa-suave);
    }
    .cifra.libre strong,
    .cifra.libre span {
      color: var(--pm-turquesa);
    }
    .acciones ion-button:last-child {
      flex: 0 0 52px;
    }
    .mov {
      padding-top: 8px;
      padding-bottom: 8px;
    }
    .signo {
      min-width: 44px;
      font-size: 1.2rem;
      font-weight: 800;
      color: var(--pm-turquesa);
    }
    .signo.menos {
      color: var(--ion-color-danger);
    }
  `,
})
export class InventarioPage {
  readonly negocio = inject(Negocio);
  readonly acciones = inject(Acciones);
  readonly hojas = inject(Hojas);
  readonly reloj = inject(Reloj);
  private readonly almacen = inject(Almacen);
  private readonly alertas = inject(AlertController);

  readonly verTodo = signal(false);
  readonly historial = this.negocio.producciones;
  readonly historialVisible = computed(() => this.historial().slice(0, this.verTodo() ? 100 : 8));
  readonly dinero = dinero;
  readonly fechaRelativa = fechaRelativa;

  constructor() {
    addIcons({ add, addCircleOutline, createOutline, removeCircleOutline, restaurantOutline, trashOutline });
  }

  async editarProducto(producto?: Producto): Promise<void> {
    const alerta = await this.alertas.create({
      header: producto ? 'Editar producto' : 'Nuevo producto',
      inputs: [
        { name: 'nombre', type: 'text', placeholder: 'Nombre (ej. Lasaña boloñesa)', value: producto?.nombre },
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
        {
          text: 'Guardar',
          role: 'confirm',
          // Devolver false deja la ventana abierta: así no se pierde lo escrito.
          handler: (v: { nombre: string; precio: string }) => {
            const falta = !v.nombre?.trim() ? 'Escribe el nombre.' : !(Math.round(Number(v.precio)) > 0) ? 'Escribe el precio.' : '';
            alerta.message = falta;
            return !falta;
          },
        },
      ],
    });
    await alerta.present();
    const { role, data } = await alerta.onDidDismiss<{ values: { nombre: string; precio: string } }>();
    if (role === 'destructive' && producto) {
      const permitido = await this.almacen.eliminar('productos', producto.id, () => {
        const fila = this.negocio.inventario().find((f) => f.producto.id === producto.id);
        return !fila || (fila.hechas === 0 && fila.encargadas === 0);
      });
      if (!permitido) {
        const aviso = await this.alertas.create({
          header: 'No se puede eliminar el producto',
          message: 'Tiene existencias o unidades en pedidos pendientes. Usa «Dejar de vender» para retirarlo de la venta.',
          buttons: ['Entendido'],
        });
        await aviso.present();
        return;
      }
      await this.acciones.avisar(`${producto.nombre} eliminado`, () =>
        this.almacen.guardar('productos', { ...producto, eliminado: false }),
      );
      return;
    }
    if (role === 'alternar' && producto) {
      await this.almacen.guardar('productos', { ...producto, activo: !producto.activo });
      return;
    }
    const nombre = data?.values.nombre?.trim();
    const precio = Math.round(Number(data?.values.precio));
    if (role !== 'confirm' || !nombre || !(precio > 0)) return;
    await this.almacen.guardar('productos', {
      id: producto?.id ?? nuevoId(),
      nombre,
      precio,
      activo: producto?.activo ?? true,
    });
    await this.acciones.avisar(producto ? 'Producto actualizado' : `${nombre} creado`);
  }

  async borrarMovimiento(m: Produccion): Promise<void> {
    await this.almacen.eliminar('producciones', m.id);
    await this.acciones.avisar('Movimiento borrado', () =>
      this.almacen.guardar('producciones', { ...m, eliminado: false }),
    );
  }
}
