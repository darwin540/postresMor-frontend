import { computed, inject, Injectable, signal } from '@angular/core';

import { COLECCIONES, datosVacios } from './modelos';
import type { CambiosSync, Coleccion, Datos, RegistroRechazado } from './modelos';
import { PERSISTENCIA } from './persistencia';

type RegistroLocal<C extends Coleccion> = Omit<Datos[C][number], 'actualizadoEn' | 'eliminado'> & { eliminado?: boolean };
export type RegistrosLocales = { [C in Coleccion]?: RegistroLocal<C>[] };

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
  private escrituras: Promise<unknown> = Promise.resolve();
  private readonly oyentes: (() => void)[] = [];
  private readonly oyentesFallo: (() => void)[] = [];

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
    registro: RegistroLocal<C>,
  ): Promise<Datos[C][number]> {
    const guardados = await this.guardarVarios({ [coleccion]: [registro] });
    return guardados[coleccion][0];
  }

  /** Guarda todas las colecciones del lote y su cola en una sola transacción. */
  guardarVarios(registros: RegistrosLocales): Promise<Datos> {
    return this.enOrden(() => this.guardarLote(registros));
  }

  eliminar(coleccion: Coleccion, id: string, puedeEliminar?: () => boolean): Promise<boolean> {
    return this.enOrden(async () => {
      if (puedeEliminar && !puedeEliminar()) return false;
      await this.eliminarLote({ [coleccion]: [id] });
      return true;
    });
  }

  eliminarVarios(ids: Partial<Pendientes>): Promise<void> {
    return this.enOrden(() => this.eliminarLote(ids));
  }

  private async eliminarLote(ids: Partial<Pendientes>): Promise<void> {
    const registros: RegistrosLocales = {};
    for (const c of COLECCIONES) {
      const lista = ids[c];
      if (!lista) continue;
      registros[c] = lista.flatMap((id) => {
        const actual = this.buscar(c, id);
        return actual ? [{ ...actual, eliminado: true }] : [];
      }) as never;
    }
    await this.guardarLote(registros);
  }

  private enOrden<T>(operacion: () => Promise<T>): Promise<T> {
    const resultado = this.escrituras.then(() => this.listo).then(operacion);
    this.escrituras = resultado.catch(() => undefined);
    return resultado;
  }

  private async guardarLote(registros: RegistrosLocales): Promise<Datos> {
    const tocadas = COLECCIONES.filter((c) => registros[c]?.length);
    const guardados = datosVacios();
    if (!tocadas.length) return guardados;

    const datos = { ...this.datos() };
    const pendientes = { ...this.pendientes() };
    const actualizadoEn = new Date().toISOString();
    for (const c of tocadas) {
      const porId = new Map(registros[c]!.map((r) => [
        r.id,
        { ...r, eliminado: r.eliminado ?? false, actualizadoEn },
      ]));
      guardados[c] = [...porId.values()] as never;
      datos[c] = this.conRegistros(datos[c], guardados[c]) as never;
      pendientes[c] = [...new Set([...pendientes[c], ...porId.keys()])];
    }

    try {
      await this.persistir(tocadas, datos, pendientes);
    } catch (error) {
      this.oyentesFallo.forEach((o) => o());
      throw error;
    }
    this.datos.set(datos);
    this.pendientes.set(pendientes);
    this.oyentes.forEach((o) => o());
    return guardados;
  }

  /** Avisa cada vez que hay un cambio local (el Sincronizador lo usa para enviar pronto). */
  alCambiar(oyente: () => void): void {
    this.oyentes.push(oyente);
  }

  /** Avisa cuando un cambio local no se pudo guardar en el celular (por ejemplo, sin espacio). */
  alFallar(oyente: () => void): void {
    this.oyentesFallo.push(oyente);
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
  confirmarEnviados(lote: Datos, rechazados: RegistroRechazado[] = []): Promise<void> {
    return this.enOrden(() => this.confirmarLote(lote, rechazados));
  }

  private async confirmarLote(lote: Datos, rechazados: RegistroRechazado[]): Promise<void> {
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
  reintentarRechazado(rechazo: RegistroRechazado): Promise<void> {
    return this.enOrden(() => this.reencolarRechazado(rechazo));
  }

  private async reencolarRechazado(rechazo: RegistroRechazado): Promise<void> {
    const coleccion = rechazo.coleccion;
    if (!esColeccion(coleccion)) return;
    const registro = this.buscar(coleccion, rechazo.id);
    if (!registro) {
      await this.quitarRechazado(rechazo);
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

  descartarRechazado(rechazo: RegistroRechazado): Promise<void> {
    return this.enOrden(() => this.quitarRechazado(rechazo));
  }

  private async quitarRechazado(rechazo: RegistroRechazado): Promise<void> {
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
  aplicarRemotos(cambios: CambiosSync): Promise<void> {
    return this.enOrden(() => this.integrarRemotos(cambios));
  }

  private async integrarRemotos(cambios: CambiosSync): Promise<void> {
    const tocadas: Coleccion[] = [];
    for (const c of COLECCIONES) {
      const remotos = (cambios[c] ?? []) as Datos[typeof c][number][];
      const aceptados = remotos.filter((r) => {
        const local = this.buscar(c, r.id);
        return !local || instante(r.actualizadoEn) >= instante(local.actualizadoEn);
      });
      if (aceptados.length === 0) continue;
      this.datos.update((d) => ({ ...d, [c]: this.conRegistros(d[c], aceptados) }));
      // Si el servidor ya tiene una versión igual o más nueva, lo local en cola ya no hace falta enviarlo.
      const ids = new Set(aceptados.map((r) => r.id));
      this.pendientes.update((p) => ({ ...p, [c]: p[c].filter((id) => !ids.has(id)) }));
      tocadas.push(c);
    }
    if (tocadas.length) await this.persistir(tocadas);
  }

  private conRegistros(
    actuales: Datos[Coleccion][number][],
    registros: Datos[Coleccion][number][],
  ): Datos[Coleccion][number][] {
    const porId = new Map(actuales.map((r) => [r.id, r]));
    for (const r of registros) porId.set(r.id, r);
    return [...porId.values()];
  }

  /**
   * Datos, cola y rechazados en una sola transacción: si Android cierra la app a mitad,
   * no puede quedar un registro guardado que nunca entró a la cola de envío.
   */
  private async persistir(
    colecciones: Coleccion[],
    datos = this.datos(),
    pendientes = this.pendientes(),
  ): Promise<void> {
    await this.persistencia.escribirVarios([
      ...colecciones.map((c) => [c, datos[c]] as [string, unknown]),
      ['pendientes', pendientes],
      ['rechazados', this.rechazados()],
    ]);
  }
}
