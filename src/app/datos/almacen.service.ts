import { computed, inject, Injectable, signal } from '@angular/core';

import { COLECCIONES, datosVacios } from './modelos';
import type { CambiosSync, Coleccion, Datos, RegistroRechazado } from './modelos';
import { PERSISTENCIA } from './persistencia';

type Pendientes = Record<Coleccion, string[]>;

const pendientesVacios = (): Pendientes => ({
  productos: [],
  clientes: [],
  pedidos: [],
  pagos: [],
  producciones: [],
});

const instante = (iso: string) => Date.parse(iso);

function esColeccion(valor: string): valor is Coleccion {
  return (COLECCIONES as readonly string[]).includes(valor);
}

/**
 * Fuente de verdad en el celular ("primero local").
 *
 * Toda edición se guarda aquí al instante y su id queda en la cola de pendientes.
 * El Sincronizador envía esa cola cuando el servidor responde y baja lo nuevo.
 */
@Injectable({ providedIn: 'root' })
export class Almacen {
  private readonly persistencia = inject(PERSISTENCIA);
  private readonly datos = signal<Datos>(datosVacios());
  private readonly pendientes = signal<Pendientes>(pendientesVacios());
  private readonly rechazados = signal<RegistroRechazado[]>([]);
  private readonly oyentes: (() => void)[] = [];

  readonly productos = computed(() => this.datos().productos);
  readonly clientes = computed(() => this.datos().clientes);
  readonly pedidos = computed(() => this.datos().pedidos);
  readonly pagos = computed(() => this.datos().pagos);
  readonly producciones = computed(() => this.datos().producciones);

  readonly cantidadPendientes = computed(() => COLECCIONES.reduce((suma, c) => suma + this.pendientes()[c].length, 0));
  readonly listaRechazados = computed(() => this.rechazados());
  readonly cantidadRechazados = computed(() => this.rechazados().length);

  /** Se resuelve cuando terminó de leer lo guardado en el celular. */
  readonly listo: Promise<void> = this.cargar();

  private async cargar(): Promise<void> {
    const datos = datosVacios();
    for (const c of COLECCIONES) {
      datos[c] = ((await this.persistencia.leer<Datos[typeof c]>(c)) ?? []) as never;
    }
    this.datos.set(datos);
    this.pendientes.set({ ...pendientesVacios(), ...(await this.persistencia.leer<Pendientes>('pendientes')) });
    this.rechazados.set((await this.persistencia.leer<RegistroRechazado[]>('rechazados')) ?? []);
  }

  buscar<C extends Coleccion>(coleccion: C, id: string): Datos[C][number] | undefined {
    return (this.datos()[coleccion] as Datos[C][number][]).find((r) => r.id === id);
  }

  /** Crea o actualiza un registro localmente y lo deja en cola para enviar. */
  async guardar<C extends Coleccion>(
    coleccion: C,
    registro: Omit<Datos[C][number], 'actualizadoEn' | 'eliminado'> & { eliminado?: boolean },
  ): Promise<Datos[C][number]> {
    await this.listo;
    const final = {
      ...registro,
      eliminado: registro.eliminado ?? false,
      actualizadoEn: new Date().toISOString(),
    } as Datos[C][number];
    this.reemplazar(coleccion, [final]);
    this.pendientes.update((p) =>
      p[coleccion].includes(final.id) ? p : { ...p, [coleccion]: [...p[coleccion], final.id] },
    );
    await this.persistir([coleccion]);
    this.oyentes.forEach((o) => o());
    return final;
  }

  async eliminar(coleccion: Coleccion, id: string): Promise<void> {
    const actual = this.buscar(coleccion, id);
    if (actual) await this.guardar(coleccion, { ...actual, eliminado: true });
  }

  /** Avisa cada vez que hay un cambio local (el Sincronizador lo usa para enviar pronto). */
  alCambiar(oyente: () => void): void {
    this.oyentes.push(oyente);
  }

  /** Copia de los registros en cola, lista para enviar. */
  lotePendiente(): Datos {
    const lote = datosVacios();
    const pendientes = this.pendientes();
    for (const c of COLECCIONES) {
      lote[c] = pendientes[c].map((id) => this.buscar(c, id)).filter((r) => r !== undefined) as never;
    }
    return lote;
  }

  /**
   * Quita de la cola lo que el servidor aceptó. Los rechazados salen de pendientes
   * y quedan en la lista de rechazados (para no frenar el resto).
   */
  async confirmarEnviados(lote: Datos, rechazados: RegistroRechazado[] = []): Promise<void> {
    // Un rechazo vale para la versión enviada. Si el registro se editó mientras viajaba el lote,
    // la edición nueva sigue en la cola y el rechazo viejo se ignora.
    const sinCambiosDesdeElEnvio = (c: Coleccion, id: string): boolean => {
      const enviado = (lote[c] as { id: string; actualizadoEn: string }[]).find((r) => r.id === id);
      return enviado !== undefined && enviado.actualizadoEn === this.buscar(c, id)?.actualizadoEn;
    };
    const vigentes = rechazados.filter((r) => esColeccion(r.coleccion) && sinCambiosDesdeElEnvio(r.coleccion, r.id));
    const idsRechazados = new Set(vigentes.map((r) => `${r.coleccion}:${r.id}`));
    this.pendientes.update((p) => {
      const nuevo = { ...p };
      for (const c of COLECCIONES) {
        const enviados = new Map(lote[c].map((r) => [r.id, r.actualizadoEn]));
        nuevo[c] = p[c].filter((id) => {
          if (idsRechazados.has(`${c}:${id}`)) return false;
          return enviados.get(id) !== this.buscar(c, id)?.actualizadoEn;
        });
      }
      return nuevo;
    });
    if (vigentes.length) {
      this.rechazados.update((actual) => {
        const porClave = new Map(actual.map((r) => [`${r.coleccion}:${r.id}`, r]));
        for (const r of vigentes) {
          if (!esColeccion(r.coleccion)) continue;
          porClave.set(`${r.coleccion}:${r.id}`, r);
        }
        return [...porClave.values()];
      });
    }
    await this.persistir([]);
  }

  /** Vuelve a poner un rechazado en la cola de envío. */
  async reintentarRechazado(rechazo: RegistroRechazado): Promise<void> {
    const coleccion = rechazo.coleccion;
    if (!esColeccion(coleccion)) return;
    const registro = this.buscar(coleccion, rechazo.id);
    if (!registro) {
      await this.descartarRechazado(rechazo);
      return;
    }
    this.pendientes.update((p) =>
      p[coleccion].includes(rechazo.id) ? p : { ...p, [coleccion]: [...p[coleccion], rechazo.id] },
    );
    this.rechazados.update((lista) =>
      lista.filter((r) => !(r.coleccion === rechazo.coleccion && r.id === rechazo.id)),
    );
    await this.persistir([]);
    this.oyentes.forEach((o) => o());
  }

  async descartarRechazado(rechazo: RegistroRechazado): Promise<void> {
    this.rechazados.update((lista) =>
      lista.filter((r) => !(r.coleccion === rechazo.coleccion && r.id === rechazo.id)),
    );
    await this.persistencia.escribir('rechazados', this.rechazados());
  }

  async reintentarTodosRechazados(): Promise<void> {
    const lista = [...this.rechazados()];
    for (const r of lista) await this.reintentarRechazado(r);
  }

  /** Aplica lo que bajó del servidor. Gana la última edición. */
  async aplicarRemotos(cambios: CambiosSync): Promise<void> {
    const tocadas: Coleccion[] = [];
    for (const c of COLECCIONES) {
      const remotos = (cambios[c] ?? []) as Datos[typeof c][number][];
      const aceptados = remotos.filter((r) => {
        const local = this.buscar(c, r.id);
        return !local || instante(r.actualizadoEn) >= instante(local.actualizadoEn);
      });
      if (aceptados.length === 0) continue;
      this.reemplazar(c, aceptados);
      // Si el servidor ya tiene una versión igual o más nueva, lo local en cola ya no hace falta enviarlo.
      const ids = new Set(aceptados.map((r) => r.id));
      this.pendientes.update((p) => ({ ...p, [c]: p[c].filter((id) => !ids.has(id)) }));
      tocadas.push(c);
    }
    if (tocadas.length) await this.persistir(tocadas);
  }

  private reemplazar<C extends Coleccion>(coleccion: C, registros: Datos[C][number][]): void {
    this.datos.update((d) => {
      const porId = new Map(registros.map((r) => [r.id, r]));
      const lista = (d[coleccion] as Datos[C][number][]).map((r) => porId.get(r.id) ?? r);
      const existentes = new Set(lista.map((r) => r.id));
      for (const r of registros) if (!existentes.has(r.id)) lista.push(r);
      return { ...d, [coleccion]: lista };
    });
  }

  /**
   * Datos, cola y rechazados en una sola transacción: si Android cierra la app a mitad,
   * no puede quedar un registro guardado que nunca entró a la cola de envío.
   */
  private async persistir(colecciones: Coleccion[]): Promise<void> {
    await this.persistencia.escribirVarios([
      ...colecciones.map((c) => [c, this.datos()[c]] as [string, unknown]),
      ['pendientes', this.pendientes()],
      ['rechazados', this.rechazados()],
    ]);
  }
}
