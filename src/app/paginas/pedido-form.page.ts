import type { OnInit } from '@angular/core';
import { Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  IonInput,
  IonSearchbar,
  IonTextarea,
  IonTitle,
  IonToolbar,
  NavController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  addCircleOutline,
  calendarOutline,
  cardOutline,
  cashOutline,
  checkmarkCircle,
  closeCircle,
  createOutline,
  ellipsisHorizontalCircleOutline,
  personAddOutline,
  phonePortraitOutline,
  swapHorizontalOutline,
} from 'ionicons/icons';

import { ContadorComponent } from '../componentes/contador.component';
import { Acciones } from '../datos/acciones.service';
import { Almacen } from '../datos/almacen.service';
import type { RegistrosLocales } from '../datos/almacen.service';
import { vivos } from '../datos/calculos';
import { colorAvatar, dinero, enDias, fechaCorta, hoy, iniciales, nuevoId, primerNombre } from '../datos/formato';
import { METODOS_PAGO } from '../datos/modelos';
import type { Cliente, MetodoPago, Pedido, PedidoItem } from '../datos/modelos';
import { Negocio } from '../datos/negocio.service';

type OpcionFecha = 'hoy' | 'manana' | 'pasado' | 'otra' | 'sin';
type OpcionPago = 'no' | 'todo' | 'abono';

const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

const ICONOS_PAGO: Record<MetodoPago, string> = {
  EFECTIVO: 'cash-outline',
  NEQUI: 'phone-portrait-outline',
  DAVIPLATA: 'phone-portrait-outline',
  TRANSFERENCIA: 'swap-horizontal-outline',
  TARJETA: 'card-outline',
  OTRO: 'ellipsis-horizontal-circle-outline',
};

@Component({
  selector: 'app-pedido-form',
  imports: [
    FormsModule,
    ContadorComponent,
    IonBackButton,
    IonButton,
    IonButtons,
    IonContent,
    IonFooter,
    IonHeader,
    IonIcon,
    IonInput,
    IonSearchbar,
    IonTextarea,
    IonTitle,
    IonToolbar,
  ],
  template: `
    <ion-header class="ion-no-border">
      <ion-toolbar>
        <ion-buttons slot="start"><ion-back-button defaultHref="/tabs/inicio" text=""></ion-back-button></ion-buttons>
        <ion-title>{{ id() ? 'Editar pedido' : 'Nuevo pedido' }}</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <!-- 1. Cliente -->
      <div class="paso"><span class="numero" [class.listo]="!!clienteListo()">1</span> ¿Para quién es?</div>
      @if (clienteElegido(); as c) {
        <div class="tarjeta fila">
          <div class="avatar" [style.background]="colorAvatar(c.nombre)">{{ iniciales(c.nombre) }}</div>
          <div class="crece">
            <div class="nombre">{{ c.nombre }}</div>
            @if (c.telefono) {
              <div class="detalle">{{ c.telefono }}</div>
            }
          </div>
          <ion-button fill="clear" (click)="quitarCliente()">Cambiar</ion-button>
        </div>
      } @else if (creandoCliente()) {
        <div class="tarjeta">
          <div class="fila">
            <ion-icon name="person-add-outline" class="icono-nuevo"></ion-icon>
            <div class="crece nombre">Cliente nuevo</div>
            <ion-button fill="clear" color="medium" (click)="creandoCliente.set(false)">
              <ion-icon slot="icon-only" name="close-circle"></ion-icon>
            </ion-button>
          </div>
          <ion-input
            class="campo"
            fill="outline"
            label="Nombre"
            labelPlacement="floating"
            autocapitalize="words"
            [ngModel]="nuevoNombre()"
            (ngModelChange)="nuevoNombre.set($event ?? '')"
          ></ion-input>
          <ion-input
            class="campo"
            fill="outline"
            label="Celular (opcional, para WhatsApp)"
            labelPlacement="floating"
            type="tel"
            inputmode="tel"
            [ngModel]="nuevoTelefono()"
            (ngModelChange)="nuevoTelefono.set($event ?? '')"
          ></ion-input>
        </div>
      } @else {
        <ion-searchbar
          class="buscador"
          placeholder="Escribe el nombre"
          [value]="busqueda()"
          (ionInput)="busqueda.set($any($event.target).value ?? '')"
          [debounce]="0"
        ></ion-searchbar>
        <div class="opciones">
          @for (c of sugeridos(); track c.id) {
            <button type="button" class="opcion" (click)="elegirCliente(c)">
              <span class="mini-avatar" [style.background]="colorAvatar(c.nombre)">{{ iniciales(c.nombre) }}</span>
              {{ c.nombre }}
            </button>
          }
          <button type="button" class="opcion nuevo" (click)="empezarClienteNuevo()">
            <ion-icon name="person-add-outline"></ion-icon>
            {{ busqueda().trim() ? 'Crear "' + busqueda().trim() + '"' : 'Cliente nuevo' }}
          </button>
        </div>
      }

      <!-- 2. Productos -->
      <div class="paso"><span class="numero" [class.listo]="cantidadTotal() > 0">2</span> ¿Qué lleva?</div>
      @for (p of productos(); track p.id) {
        <div
          class="tarjeta fila producto"
          [class.con-cantidad]="cantidad(p.id) > 0"
          role="button"
          tabindex="0"
          (click)="cambiarCantidad(p.id, cantidad(p.id) + 1)"
          (keydown.enter)="tecla(p.id, $event)"
          (keydown.space)="tecla(p.id, $event)"
        >
          <div class="crece">
            <div class="nombre">{{ p.nombre }}</div>
            <div class="detalle">{{ dinero(precio(p.id)) }} c/u{{ p.activo && !p.eliminado ? '' : ' · Ya no se vende' }}</div>
          </div>
          <app-contador [valor]="cantidad(p.id)" (valorChange)="cambiarCantidad(p.id, $event)" />
        </div>
      } @empty {
        <div class="tarjeta">
          <p class="ayuda">Crea lo primero que vendes (lo puedes cambiar después en Inventario):</p>
          <ion-input
            class="campo"
            fill="outline"
            label="Nombre (ej. Lasaña boloñesa)"
            labelPlacement="floating"
            [ngModel]="productoNombre()"
            (ngModelChange)="productoNombre.set($event ?? '')"
          ></ion-input>
          <ion-input
            class="campo"
            fill="outline"
            label="Precio"
            labelPlacement="floating"
            type="number"
            inputmode="numeric"
            [ngModel]="productoPrecio() || null"
            (ngModelChange)="productoPrecio.set(redondear(+$event || 0))"
          ></ion-input>
          <ion-button
            expand="block"
            [disabled]="!productoNombre().trim() || productoPrecio() <= 0"
            (click)="crearProducto()"
          >
            <ion-icon slot="start" name="add-circle-outline"></ion-icon>Crear producto
          </ion-button>
        </div>
      }

      <!-- 3. Entrega -->
      <div class="paso"><span class="numero listo">3</span> ¿Cuándo se entrega?</div>
      <div class="opciones">
        @for (o of opcionesFecha; track o.valor) {
          <button
            type="button"
            class="opcion"
            [class.elegida]="opcionFecha() === o.valor"
            (click)="elegirFecha(o.valor)"
          >
            {{ o.texto }}
          </button>
        }
      </div>
      @if (opcionFecha() === 'otra') {
        <div class="tarjeta fila fecha-otra">
          <ion-icon name="calendar-outline"></ion-icon>
          <input
            type="date"
            [min]="hoyTexto"
            [value]="fechaEntrega()"
            (change)="fechaEntrega.set($any($event.target).value)"
          />
        </div>
      } @else if (fechaEntrega()) {
        <p class="fecha-elegida">{{ fechaCorta(fechaEntrega()) }}</p>
      }

      <!-- 4. Pago (solo al crear) -->
      @if (!id()) {
        <div class="paso"><span class="numero listo">4</span> ¿Ya pagó algo?</div>
        <div class="opciones">
          <button type="button" class="opcion" [class.elegida]="opcionPago() === 'no'" (click)="opcionPago.set('no')">
            Todavía no
          </button>
          <button
            type="button"
            class="opcion"
            [class.elegida]="opcionPago() === 'todo'"
            (click)="opcionPago.set('todo')"
          >
            Pagó todo
          </button>
          <button
            type="button"
            class="opcion"
            [class.elegida]="opcionPago() === 'abono'"
            (click)="opcionPago.set('abono')"
          >
            Dio un abono
          </button>
        </div>
        @if (opcionPago() !== 'no') {
          @if (opcionPago() === 'abono') {
            <div class="tarjeta">
              <ion-input
                class="campo"
                fill="outline"
                label="¿Cuánto abonó?"
                labelPlacement="floating"
                type="number"
                inputmode="numeric"
                [ngModel]="abono() || null"
                (ngModelChange)="abono.set(redondear(+$event || 0))"
              ></ion-input>
            </div>
          }
          <div class="metodos">
            @for (m of metodos; track m.valor) {
              <button type="button" class="opcion" [class.elegida]="metodo() === m.valor" (click)="metodo.set(m.valor)">
                <ion-icon [name]="iconosPago[m.valor]"></ion-icon>{{ m.nombre }}
              </button>
            }
          </div>
        }
      }

      <!-- Nota -->
      @if (mostrarNota() || notas()) {
        <div class="tarjeta">
          <ion-textarea
            fill="outline"
            label="Nota (sabor, dirección, hora…)"
            labelPlacement="floating"
            autoGrow
            [ngModel]="notas()"
            (ngModelChange)="notas.set($event ?? '')"
          ></ion-textarea>
        </div>
      } @else {
        <ion-button fill="clear" class="agregar-nota" (click)="mostrarNota.set(true)">
          <ion-icon slot="start" name="create-outline"></ion-icon>Agregar una nota
        </ion-button>
      }
    </ion-content>

    <ion-footer class="ion-no-border">
      @if (errorGuardado()) {
        <p class="error-guardado" role="alert">{{ errorGuardado() }}</p>
      }
      <div class="barra-total">
        <div class="resumen">
          <strong>{{ dinero(total()) }}</strong>
          <span>{{ faltante() || cantidadTotal() + ' lasaña' + (cantidadTotal() === 1 ? '' : 's') }}</span>
        </div>
        <ion-button size="large" [disabled]="!!faltante() || guardando()" (click)="guardar()">
          <ion-icon slot="start" name="checkmark-circle"></ion-icon>Guardar
        </ion-button>
      </div>
    </ion-footer>
  `,
  styles: `
    .error-guardado {
      margin: 0;
      padding: 10px 16px;
      background: #fde2e2;
      color: var(--ion-color-danger);
      font-weight: 700;
    }
    ion-content {
      --padding-bottom: 24px;
    }
    .paso {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 22px 16px 10px;
      font-size: 1.1rem;
      font-weight: 800;
      color: var(--pm-morado);
    }
    .numero {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: var(--pm-morado-suave);
      color: var(--pm-morado);
      font-size: 0.9rem;
    }
    .numero.listo {
      background: var(--pm-fucsia);
      color: #fff;
    }
    .buscador {
      padding: 0 12px 8px;
    }
    .mini-avatar {
      width: 26px;
      height: 26px;
      border-radius: 50%;
      color: #fff;
      display: grid;
      place-items: center;
      font-size: 0.7rem;
      font-weight: 800;
    }
    .opcion.nuevo {
      border-style: dashed;
      color: var(--pm-fucsia);
    }
    .icono-nuevo {
      font-size: 1.6rem;
      color: var(--pm-fucsia);
    }
    .campo {
      margin-top: 10px;
      --border-radius: 12px;
    }
    .producto {
      border: 2px solid transparent;
    }
    .producto.con-cantidad {
      border-color: var(--pm-fucsia);
      background: #fff9fc;
    }
    .ayuda {
      margin: 0 0 4px;
      color: var(--ion-color-medium);
    }
    .fecha-otra {
      margin-top: 10px;
    }
    .fecha-otra ion-icon {
      font-size: 1.4rem;
      color: var(--pm-fucsia);
    }
    .fecha-otra input {
      flex: 1;
      font: inherit;
      font-size: 1.1rem;
      border: 0;
      color: var(--pm-morado);
      background: transparent;
    }
    .fecha-elegida {
      margin: 8px 20px 0;
      color: var(--ion-color-medium);
      font-weight: 700;
    }
    .metodos {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 8px;
      padding: 10px 16px 0;
    }
    .metodos .opcion {
      justify-content: center;
      padding: 10px 6px;
      font-size: 0.9rem;
    }
    .agregar-nota {
      margin: 12px 8px 0;
    }
  `,
})
export class PedidoFormPage implements OnInit {
  /** Parámetro de ruta al editar. */
  readonly id = input<string>();
  /** Query param ?cliente= al crear desde un cliente. */
  readonly cliente = input<string>();

  readonly negocio = inject(Negocio);
  private readonly almacen = inject(Almacen);
  private readonly acciones = inject(Acciones);
  private readonly nav = inject(NavController);

  // Cliente
  readonly clienteId = signal('');
  readonly busqueda = signal('');
  readonly creandoCliente = signal(false);
  readonly nuevoNombre = signal('');
  readonly nuevoTelefono = signal('');
  readonly clienteElegido = computed(() => this.negocio.clientes().find((c) => c.id === this.clienteId()));
  readonly clienteListo = computed(() => this.clienteElegido() || (this.creandoCliente() && this.nuevoNombre().trim()));

  /** Sin búsqueda: los clientes con pedidos más recientes. Con búsqueda: los que coinciden. */
  readonly sugeridos = computed<Cliente[]>(() => {
    const texto = sinTildes(this.busqueda().trim());
    const clientes = this.negocio.clientes();
    if (texto) {
      return clientes
        .filter((c) => sinTildes(c.nombre).includes(texto) || (c.telefono ?? '').includes(texto))
        .slice(0, 8);
    }
    const recientes: Cliente[] = [];
    const vistos = new Set<string>();
    const porFecha = [...vivos(this.almacen.pedidos())].sort((a, b) => b.actualizadoEn.localeCompare(a.actualizadoEn));
    for (const p of porFecha) {
      const c = clientes.find((x) => x.id === p.clienteId);
      if (c && !vistos.has(c.id)) {
        vistos.add(c.id);
        recientes.push(c);
      }
      if (recientes.length === 6) break;
    }
    return recientes.length ? recientes : clientes.slice(0, 6);
  });

  // Productos: cantidad y precio por producto
  readonly cantidades = signal<Record<string, number>>({});
  private readonly preciosGuardados = signal<Record<string, number>>({});
  private readonly idsItems: Record<string, string> = {};
  readonly productoNombre = signal('');
  readonly productoPrecio = signal(0);

  /** Lo que se vende hoy, más lo que el pedido ya traía aunque se haya dejado de vender. */
  readonly productos = computed(() => {
    const delPedido = this.preciosGuardados();
    return this.almacen
      .productos()
      .filter((p) => (p.activo && !p.eliminado) || p.id in delPedido)
      .sort((a, b) => a.nombre.localeCompare(b.nombre));
  });
  readonly redondear = Math.round;

  readonly cantidadTotal = computed(() => Object.values(this.cantidades()).reduce((s, n) => s + n, 0));
  readonly total = computed(() => Object.entries(this.cantidades()).reduce((s, [id, n]) => s + n * this.precio(id), 0));

  // Entrega
  readonly hoyTexto = hoy();
  readonly opcionFecha = signal<OpcionFecha>('manana');
  readonly fechaEntrega = signal(enDias(1));
  readonly opcionesFecha: { valor: OpcionFecha; texto: string }[] = [
    { valor: 'hoy', texto: 'Hoy' },
    { valor: 'manana', texto: 'Mañana' },
    { valor: 'pasado', texto: 'Pasado mañana' },
    { valor: 'otra', texto: 'Otro día' },
    { valor: 'sin', texto: 'Sin fecha' },
  ];

  // Pago
  readonly opcionPago = signal<OpcionPago>('no');
  readonly abono = signal(0);
  readonly metodo = signal<MetodoPago>('EFECTIVO');
  readonly metodos = METODOS_PAGO;
  readonly iconosPago = ICONOS_PAGO;

  // Nota
  readonly notas = signal('');
  readonly mostrarNota = signal(false);

  readonly guardando = signal(false);
  readonly errorGuardado = signal('');

  /** Lo que falta para poder guardar, en palabras. Vacío si ya se puede. */
  readonly faltante = computed(() => {
    if (!this.clienteListo()) return 'Falta elegir el cliente';
    if (this.cantidadTotal() === 0) return 'Falta elegir qué lleva';
    if (this.opcionPago() === 'abono' && !(this.abono() > 0)) return 'Falta el valor del abono';
    if (this.opcionPago() === 'abono' && this.abono() > this.total()) return 'El abono es más que el total';
    return '';
  });

  readonly dinero = dinero;
  readonly fechaCorta = fechaCorta;
  readonly iniciales = iniciales;
  readonly colorAvatar = colorAvatar;

  constructor() {
    addIcons({
      addCircleOutline,
      calendarOutline,
      cardOutline,
      cashOutline,
      checkmarkCircle,
      closeCircle,
      createOutline,
      ellipsisHorizontalCircleOutline,
      personAddOutline,
      phonePortraitOutline,
      swapHorizontalOutline,
    });
  }

  async ngOnInit(): Promise<void> {
    await this.almacen.listo;
    const pedido = this.id() ? this.almacen.buscar('pedidos', this.id()!) : undefined;
    if (pedido) {
      this.clienteId.set(pedido.clienteId);
      this.notas.set(pedido.notas ?? '');
      const cantidades: Record<string, number> = {};
      const precios: Record<string, number> = {};
      for (const i of pedido.items) {
        cantidades[i.productoId] = (cantidades[i.productoId] ?? 0) + i.cantidad;
        precios[i.productoId] = i.precioUnitario;
        this.idsItems[i.productoId] = i.id;
      }
      this.cantidades.set(cantidades);
      this.preciosGuardados.set(precios);
      this.ponerFecha(pedido.fechaEntrega ?? '');
    } else if (this.cliente()) {
      this.clienteId.set(this.cliente()!);
    }
  }

  cantidad(productoId: string): number {
    return this.cantidades()[productoId] ?? 0;
  }

  /** Precio del pedido si se está editando (se respeta el precio pactado); si no, el del producto. */
  precio(productoId: string): number {
    return this.preciosGuardados()[productoId] ?? this.almacen.buscar('productos', productoId)?.precio ?? 0;
  }

  /** Solo si la tecla fue sobre la tarjeta, no sobre los botones − y +. */
  tecla(productoId: string, evento: Event): void {
    if (evento.target !== evento.currentTarget) return;
    evento.preventDefault();
    this.cambiarCantidad(productoId, this.cantidad(productoId) + 1);
  }

  cambiarCantidad(productoId: string, cantidad: number): void {
    this.cantidades.update((c) => ({ ...c, [productoId]: Math.max(0, cantidad) }));
  }

  elegirCliente(c: Cliente): void {
    this.clienteId.set(c.id);
    this.busqueda.set('');
  }

  quitarCliente(): void {
    this.clienteId.set('');
  }

  empezarClienteNuevo(): void {
    this.nuevoNombre.set(this.busqueda().trim());
    this.creandoCliente.set(true);
  }

  async crearProducto(): Promise<void> {
    const producto = await this.almacen.guardar('productos', {
      id: nuevoId(),
      nombre: this.productoNombre().trim(),
      precio: this.productoPrecio(),
      activo: true,
    });
    this.productoNombre.set('');
    this.productoPrecio.set(0);
    this.cambiarCantidad(producto.id, 1);
  }

  elegirFecha(opcion: OpcionFecha): void {
    this.opcionFecha.set(opcion);
    const fechas: Record<OpcionFecha, string> = {
      hoy: hoy(),
      manana: enDias(1),
      pasado: enDias(2),
      otra: this.fechaEntrega() || enDias(3),
      sin: '',
    };
    this.fechaEntrega.set(fechas[opcion]);
  }

  private ponerFecha(fecha: string): void {
    this.fechaEntrega.set(fecha);
    const opcion: OpcionFecha = !fecha
      ? 'sin'
      : fecha === hoy()
        ? 'hoy'
        : fecha === enDias(1)
          ? 'manana'
          : fecha === enDias(2)
            ? 'pasado'
            : 'otra';
    this.opcionFecha.set(opcion);
  }

  async guardar(): Promise<void> {
    if (this.faltante() || this.guardando()) return;
    this.guardando.set(true);
    this.errorGuardado.set('');
    try {
      const registros: RegistrosLocales = {};
      let clienteId = this.clienteId();
      let nombreCliente = this.clienteElegido()?.nombre ?? '';
      if (!clienteId) {
        const nuevo = {
          id: nuevoId(),
          nombre: this.nuevoNombre().trim(),
          telefono: this.nuevoTelefono().trim() || null,
        };
        registros.clientes = [nuevo];
        clienteId = nuevo.id;
        nombreCliente = nuevo.nombre;
      }

      const items: PedidoItem[] = Object.entries(this.cantidades())
        .filter(([, n]) => n > 0)
        .map(([productoId, cantidad]) => ({
          id: this.idsItems[productoId] ?? nuevoId(),
          productoId,
          cantidad,
          precioUnitario: this.precio(productoId),
        }));

      const existente = this.id() ? this.almacen.buscar('pedidos', this.id()!) : undefined;
      const pedido: Omit<Pedido, 'actualizadoEn' | 'eliminado'> = {
        id: existente?.id ?? nuevoId(),
        clienteId,
        fechaPedido: existente?.fechaPedido ?? hoy(),
        fechaEntrega: this.fechaEntrega() || null,
        estado: existente?.estado ?? 'PENDIENTE',
        notas: this.notas().trim() || null,
        items,
      };
      registros.pedidos = [pedido];

      const montoPago = this.opcionPago() === 'todo' ? this.total() : this.opcionPago() === 'abono' ? this.abono() : 0;
      const pago =
        !existente && montoPago > 0
          ? { id: nuevoId(), pedidoId: pedido.id, monto: montoPago, metodo: this.metodo(), fecha: hoy(), notas: null }
          : undefined;
      if (pago) registros.pagos = [pago];

      try {
        await this.almacen.guardarVarios(registros);
      } catch {
        this.errorGuardado.set('No se pudo guardar el pedido. Intenta de nuevo.');
        return;
      }

      if (existente) {
        await this.acciones.avisar('Cambios guardados');
      } else {
        await this.acciones.avisar(`Pedido de ${primerNombre(nombreCliente)} guardado`, () =>
          this.almacen.eliminarVarios({ pedidos: [pedido.id], pagos: pago ? [pago.id] : [] }),
        );
      }
      this.nav.back();
    } finally {
      this.guardando.set(false);
    }
  }
}
