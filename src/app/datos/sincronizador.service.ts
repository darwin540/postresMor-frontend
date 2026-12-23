import { inject, Injectable, signal } from '@angular/core';

import { Almacen } from './almacen.service';
import { COLECCIONES } from './modelos';
import type { CambiosSync, Datos, ResultadoSync } from './modelos';
import { PERSISTENCIA } from './persistencia';

export interface ConfigServidor {
  url: string;
  usuario: string;
  clave: string;
}

export type EstadoSync = 'sin-config' | 'sincronizando' | 'al-dia' | 'sin-conexion' | 'error-clave' | 'error';

/** Render gratis puede tardar ~1 minuto en despertar. */
const ESPERA_MAXIMA_MS = 90_000;
const INTERVALO_MS = 60_000;

class ErrorClave extends Error {}
class RespuestaInvalida extends Error {}

/**
 * Envía la cola de cambios del celular y baja lo nuevo del servidor.
 * Si el servidor no responde, no se pierde nada: la cola sigue en el celular y se reintenta.
 * Si un registro es rechazado, sale de la cola (no frena al resto) y queda en Ajustes.
 */
@Injectable({ providedIn: 'root' })
export class Sincronizador {
  private readonly almacen = inject(Almacen);
  private readonly persistencia = inject(PERSISTENCIA);

  readonly config = signal<ConfigServidor | null>(null);
  readonly estado = signal<EstadoSync>('sin-config');
  readonly detalle = signal('');
  readonly ultimaSync = signal<string | null>(null);

  private cursor: string | null = null;
  private enCurso: { config: ConfigServidor; promesa: Promise<void> } | null = null;
  private escrituras: Promise<unknown> = Promise.resolve();
  private programada?: ReturnType<typeof setTimeout>;
  private iniciado = false;

  async iniciar(): Promise<void> {
    if (this.iniciado) return;
    this.iniciado = true;
    await this.almacen.listo;
    this.config.set((await this.persistencia.leer<ConfigServidor>('config')) ?? null);
    this.cursor = (await this.persistencia.leer<string>('cursor')) ?? null;
    this.ultimaSync.set((await this.persistencia.leer<string>('ultimaSync')) ?? null);

    this.almacen.alCambiar(() => this.programar(1500));
    window.addEventListener('online', () => this.sincronizar());
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void this.sincronizar();
    });
    setInterval(() => void this.sincronizar(), INTERVALO_MS);
    void this.sincronizar();
  }

  guardarConfig(config: ConfigServidor): Promise<void> {
    const limpia = { ...config, url: config.url.trim().replace(/\/+$/, '') };
    return this.enOrden(async () => {
      if (limpia.url !== this.config()?.url) {
        // Otro servidor: descargar todo desde cero.
        await this.persistencia.escribirVarios([['config', limpia], ['cursor', null]]);
        this.cursor = null;
      } else {
        await this.persistencia.escribir('config', limpia);
      }
      this.config.set(limpia);
    });
  }

  private enOrden<T>(operacion: () => Promise<T>): Promise<T> {
    const resultado = this.escrituras.then(operacion);
    this.escrituras = resultado.catch(() => undefined);
    return resultado;
  }

  /** Despierta el servidor y prueba usuario/clave. */
  async probar(config: ConfigServidor): Promise<string> {
    try {
      await this.pedir(config, 'GET', '/api/sync?desde=2999-01-01T00:00:00Z');
      return 'Conexión correcta';
    } catch (e) {
      return e instanceof ErrorClave ? 'Usuario o clave incorrectos' : `No responde: ${(e as Error).message}`;
    }
  }

  /** Comparte la ejecución en curso para la misma configuración. */
  sincronizar(): Promise<void> {
    const config = this.config();
    if (!config) {
      this.estado.set('sin-config');
      return Promise.resolve();
    }
    if (this.enCurso) {
      const curso = this.enCurso;
      return curso.config === config ? curso.promesa : curso.promesa.then(() => this.sincronizar());
    }
    const promesa = this.ejecutar(config).finally(() => {
      this.enCurso = null;
    });
    this.enCurso = { config, promesa };
    return promesa;
  }

  private programar(ms: number): void {
    clearTimeout(this.programada);
    this.programada = setTimeout(() => void this.sincronizar(), ms);
  }

  private async ejecutar(config: ConfigServidor): Promise<void> {
    this.estado.set('sincronizando');
    this.detalle.set('');
    try {
      const lote = this.almacen.lotePendiente();
      if (COLECCIONES.some((c) => lote[c].length > 0)) {
        const resultado = await this.pedir<ResultadoSync>(config, 'POST', '/api/sync', lote);
        await this.enOrden(async () => {
          if (config !== this.config()) return;
          const rechazados = resultado?.rechazados ?? [];
          if (
            !Number.isFinite(resultado?.guardados) ||
            !Array.isArray(rechazados) ||
            rechazados.some(
              (r) => typeof r?.coleccion !== 'string' || typeof r.id !== 'string' || typeof r.motivo !== 'string',
            )
          ) {
            throw new RespuestaInvalida('El servidor devolvió una confirmación de envío inválida.');
          }
          await this.almacen.confirmarEnviados(lote, rechazados);
        });
      }
      if (config !== this.config()) return;
      const ruta = '/api/sync' + (this.cursor ? `?desde=${encodeURIComponent(this.cursor)}` : '');
      const cambios = await this.pedir<CambiosSync>(config, 'GET', ruta);
      await this.enOrden(async () => {
        if (config !== this.config()) return;
        await this.almacen.aplicarRemotos(cambios);
        const cursor = cambios.servidorHora ?? this.cursor;
        const ahora = new Date().toISOString();
        await this.persistencia.escribirVarios([['cursor', cursor], ['ultimaSync', ahora]]);
        this.cursor = cursor;
        this.ultimaSync.set(ahora);
        this.estado.set('al-dia');
        // Si se editó algo mientras se enviaba, mandarlo enseguida.
        if (this.almacen.cantidadPendientes() > 0) this.programar(500);
      });
    } catch (e) {
      if (config !== this.config()) return;
      if (e instanceof ErrorClave) {
        this.estado.set('error-clave');
      } else if (e instanceof RespuestaInvalida) {
        this.estado.set('error');
        this.detalle.set(e.message);
      } else {
        this.estado.set('sin-conexion');
        this.detalle.set((e as Error).message);
      }
    }
  }

  private async pedir<T>(config: ConfigServidor, metodo: 'GET' | 'POST', ruta: string, cuerpo?: Datos): Promise<T> {
    const respuesta = await fetch(config.url + ruta, {
      method: metodo,
      headers: {
        Authorization: 'Basic ' + base64(`${config.usuario}:${config.clave}`),
        'Content-Type': 'application/json',
      },
      body: cuerpo ? JSON.stringify(cuerpo) : undefined,
      signal: AbortSignal.timeout(ESPERA_MAXIMA_MS),
    });
    if (respuesta.status === 401) throw new ErrorClave('Usuario o clave incorrectos');
    if (respuesta.status === 400)
      throw new RespuestaInvalida(`El servidor rechazó los datos (${await respuesta.text()})`);
    if (!respuesta.ok) throw new Error(`Error del servidor (${respuesta.status})`);
    try {
      return (await respuesta.json()) as T;
    } catch {
      throw new RespuestaInvalida('El servidor devolvió una respuesta JSON inválida.');
    }
  }
}

function base64(texto: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(texto)));
}
