import { InjectionToken } from '@angular/core';

/** Almacén clave-valor del celular. En producción es IndexedDB (persiste en la WebView de Android). */
export interface Persistencia {
  leer<T>(clave: string): Promise<T | undefined>;
  escribir(clave: string, valor: unknown): Promise<void>;
  /** Escribe varias claves en una sola transacción: o quedan todas o ninguna. */
  escribirVarios(entradas: [clave: string, valor: unknown][]): Promise<void>;
}

export const PERSISTENCIA = new InjectionToken<Persistencia>('Persistencia', {
  providedIn: 'root',
  factory: () => new PersistenciaIndexedDb(),
});

const BASE = 'postres-mor';
const TABLA = 'kv';

export class PersistenciaIndexedDb implements Persistencia {
  private base?: Promise<IDBDatabase>;

  leer<T>(clave: string): Promise<T | undefined> {
    return this.operar('readonly', (t) => t.get(clave)) as Promise<T | undefined>;
  }

  escribir(clave: string, valor: unknown): Promise<void> {
    return this.escribirVarios([[clave, valor]]);
  }

  /** Se resuelve cuando la transacción terminó (oncomplete), no apenas cada put responde. */
  async escribirVarios(entradas: [clave: string, valor: unknown][]): Promise<void> {
    const base = await this.abrir();
    await new Promise<void>((resolver, rechazar) => {
      const transaccion = base.transaction(TABLA, 'readwrite');
      const tabla = transaccion.objectStore(TABLA);
      transaccion.oncomplete = () => resolver();
      transaccion.onabort = () => rechazar(transaccion.error ?? new Error('Escritura cancelada'));
      try {
        for (const [clave, valor] of entradas) tabla.put(valor, clave);
      } catch (error) {
        transaccion.abort();
        rechazar(error);
      }
    });
  }

  private async operar(modo: IDBTransactionMode, accion: (t: IDBObjectStore) => IDBRequest): Promise<unknown> {
    const base = await this.abrir();
    return new Promise((resolver, rechazar) => {
      const peticion = accion(base.transaction(TABLA, modo).objectStore(TABLA));
      peticion.onsuccess = () => resolver(peticion.result);
      peticion.onerror = () => rechazar(peticion.error);
    });
  }

  private abrir(): Promise<IDBDatabase> {
    this.base ??= new Promise((resolver, rechazar) => {
      const peticion = indexedDB.open(BASE, 1);
      peticion.onupgradeneeded = () => peticion.result.createObjectStore(TABLA);
      peticion.onsuccess = () => resolver(peticion.result);
      peticion.onerror = () => rechazar(peticion.error);
    });
    return this.base;
  }
}

/** Para pruebas. */
export class PersistenciaEnMemoria implements Persistencia {
  readonly datos = new Map<string, unknown>();

  async leer<T>(clave: string): Promise<T | undefined> {
    return structuredClone(this.datos.get(clave)) as T | undefined;
  }

  /** Cantidad de transacciones de escritura (para comprobar que se guarda todo junto). */
  transacciones = 0;

  async escribir(clave: string, valor: unknown): Promise<void> {
    await this.escribirVarios([[clave, valor]]);
  }

  async escribirVarios(entradas: [clave: string, valor: unknown][]): Promise<void> {
    this.transacciones++;
    for (const [clave, valor] of entradas) this.datos.set(clave, structuredClone(valor));
  }
}
