import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
  IonInputPasswordToggle,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonSpinner,
  IonToolbar,
} from '@ionic/angular';

import { MarcaComponent } from '../componentes/marca.component';
import { Almacen } from '../datos/almacen.service';
import { dinero } from '../datos/formato';
import type { RegistroRechazado } from '../datos/modelos';
import { Sincronizador } from '../datos/sincronizador.service';

const TEXTO_ESTADO = {
  'sin-config': 'Falta configurar el servidor',
  sincronizando: 'Sincronizando…',
  'al-dia': 'Conectado',
  'sin-conexion': 'Sin conexión (los cambios quedan guardados en el celular)',
  'error-clave': 'Usuario o clave incorrectos',
  error: 'Error',
} as const;

@Component({
  selector: 'app-ajustes',
  imports: [
    FormsModule,
    MarcaComponent,
    IonButton,
    IonContent,
    IonHeader,
    IonInput,
    IonInputPasswordToggle,
    IonItem,
    IonLabel,
    IonList,
    IonListHeader,
    IonNote,
    IonSpinner,
    IonToolbar,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar><app-marca titulo="Ajustes" subtitulo="Conexión con el servidor" /></ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-list>
        <ion-list-header><ion-label>Servidor</ion-label></ion-list-header>
        <ion-item>
          <ion-input
            label="Dirección"
            labelPlacement="stacked"
            type="url"
            placeholder="https://tu-servidor.up.railway.app"
            [(ngModel)]="url"
          ></ion-input>
        </ion-item>
        <ion-item>
          <ion-input label="Usuario" labelPlacement="stacked" autocapitalize="off" [(ngModel)]="usuario"></ion-input>
        </ion-item>
        <ion-item>
          <ion-input label="Clave" labelPlacement="stacked" type="password" [(ngModel)]="clave">
            <ion-input-password-toggle slot="end"></ion-input-password-toggle>
          </ion-input>
        </ion-item>
      </ion-list>
      <div class="ion-padding">
        <ion-button expand="block" (click)="guardar()" [disabled]="probando()">
          @if (probando()) {
            <ion-spinner name="dots"></ion-spinner>&nbsp;Despertando el servidor…
          } @else {
            Guardar y probar
          }
        </ion-button>
        @if (resultado()) {
          <p class="resultado">{{ resultado() }}</p>
        }
      </div>

      <ion-list>
        <ion-list-header><ion-label>Sincronización</ion-label></ion-list-header>
        <ion-item>
          <ion-label>Estado</ion-label>
          <ion-note slot="end">{{ textoEstado() }}</ion-note>
        </ion-item>
        @if (sync.detalle()) {
          <ion-item
            ><ion-note>{{ sync.detalle() }}</ion-note></ion-item
          >
        }
        <ion-item>
          <ion-label>Cambios por enviar</ion-label>
          <ion-note slot="end">{{ almacen.cantidadPendientes() }}</ion-note>
        </ion-item>
        <ion-item>
          <ion-label>Última sincronización</ion-label>
          <ion-note slot="end">{{ ultima() }}</ion-note>
        </ion-item>
      </ion-list>
      <div class="ion-padding">
        <ion-button expand="block" fill="outline" (click)="sync.sincronizar()" [disabled]="!sync.config()">
          Sincronizar ahora
        </ion-button>
      </div>

      @if (almacen.cantidadRechazados() > 0) {
        <ion-list>
          <ion-list-header>
            <ion-label>
              {{
                almacen.cantidadRechazados() === 1
                  ? '1 cambio sin respaldo'
                  : almacen.cantidadRechazados() + ' cambios sin respaldo'
              }}
            </ion-label>
          </ion-list-header>
          @for (r of almacen.listaRechazados(); track r.coleccion + r.id) {
            <ion-item>
              <ion-label>
                <h3>{{ describir(r) }}</h3>
                <p>{{ r.motivo }}</p>
              </ion-label>
              <ion-button slot="end" fill="clear" size="small" (click)="reintentar(r)">Reintentar</ion-button>
              <ion-button slot="end" fill="clear" color="medium" size="small" (click)="descartar(r)"
                >Descartar</ion-button
              >
            </ion-item>
          }
        </ion-list>
        <div class="ion-padding">
          <ion-button expand="block" fill="outline" (click)="reintentarTodos()">Reintentar todos</ion-button>
        </div>
      }
    </ion-content>
  `,
  styles: `
    .resultado {
      text-align: center;
    }
  `,
})
export class AjustesPage {
  readonly sync = inject(Sincronizador);
  readonly almacen = inject(Almacen);

  readonly url = signal('');
  readonly usuario = signal('');
  readonly clave = signal('');
  readonly probando = signal(false);
  readonly resultado = signal('');

  readonly textoEstado = computed(() => TEXTO_ESTADO[this.sync.estado()]);
  readonly ultima = computed(() => {
    const u = this.sync.ultimaSync();
    return u ? new Date(u).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }) : 'Nunca';
  });

  constructor() {
    // Rellenar el formulario cuando la configuración termine de cargar.
    effect(() => {
      const config = this.sync.config();
      if (config && !this.url()) {
        this.url.set(config.url);
        this.usuario.set(config.usuario);
        this.clave.set(config.clave);
      }
    });
  }

  async guardar(): Promise<void> {
    const config = { url: this.url().trim(), usuario: this.usuario().trim(), clave: this.clave() };
    if (!/^https?:\/\/.+/.test(config.url) || !config.usuario || !config.clave) {
      this.resultado.set('Completa la dirección (empieza por https://), el usuario y la clave.');
      return;
    }
    this.probando.set(true);
    this.resultado.set('');
    await this.sync.guardarConfig(config);
    this.resultado.set(await this.sync.probar(this.sync.config()!));
    this.probando.set(false);
    void this.sync.sincronizar();
  }

  /** "Pago de $ 20.000 · Luis" en vez de un código. */
  describir(r: RegistroRechazado): string {
    const cliente = (id?: string) => (id && this.almacen.buscar('clientes', id)?.nombre) || 'cliente borrado';
    switch (r.coleccion) {
      case 'productos':
        return `Producto: ${this.almacen.buscar('productos', r.id)?.nombre ?? 'borrado'}`;
      case 'clientes':
        return `Cliente: ${cliente(r.id)}`;
      case 'pedidos':
        return `Pedido de ${cliente(this.almacen.buscar('pedidos', r.id)?.clienteId)}`;
      case 'pagos': {
        const pago = this.almacen.buscar('pagos', r.id);
        const pedido = pago && this.almacen.buscar('pedidos', pago.pedidoId);
        return `Pago de ${dinero(pago?.monto ?? 0)} · ${cliente(pedido?.clienteId)}`;
      }
      case 'producciones': {
        const m = this.almacen.buscar('producciones', r.id);
        const producto = m && this.almacen.buscar('productos', m.productoId);
        return `Inventario: ${m?.cantidad ?? ''} ${producto?.nombre ?? ''}`;
      }
      default:
        return r.coleccion;
    }
  }

  async reintentar(r: RegistroRechazado): Promise<void> {
    await this.almacen.reintentarRechazado(r);
    void this.sync.sincronizar();
  }

  async descartar(r: RegistroRechazado): Promise<void> {
    await this.almacen.descartarRechazado(r);
  }

  async reintentarTodos(): Promise<void> {
    await this.almacen.reintentarTodosRechazados();
    void this.sync.sincronizar();
  }
}
