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
  private enCurso: Promise<void> | null = null;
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

  async guardarConfig(config: ConfigServidor): Promise<void> {
    const limpia = { ...config, url: config.url.trim().replace(/\/+$/, '') };
    if (limpia.url !== this.config()?.url) {
      // Otro servidor: descargar todo desde cero.
      this.cursor = null;
      await this.persistencia.escribir('cursor', null);
    }
    this.config.set(limpia);
    await this.persistencia.escribir('config', limpia);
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

  /** Si ya hay una sincronización en curso, devuelve esa misma. */
  sincronizar(): Promise<void> {
    this.enCurso ??= this.ejecutar().finally(() => (this.enCurso = null));
    return this.enCurso;
  }

  private programar(ms: number): void {
    clearTimeout(this.programada);
    this.programada = setTimeout(() => void this.sincronizar(), ms);
  }

  private async ejecutar(): Promise<void> {
    const config = this.config();
    if (!config) {
      this.estado.set('sin-config');
      return;
    }
    this.estado.set('sincronizando');
    this.detalle.set('');
    try {
      const lote = this.almacen.lotePendiente();
      if (COLECCIONES.some((c) => lote[c].length > 0)) {
        const resultado = await this.pedir<ResultadoSync>(config, 'POST', '/api/sync', lote);
        await this.almacen.confirmarEnviados(lote, resultado.rechazados ?? []);
      }
      const ruta = '/api/sync' + (this.cursor ? `?desde=${encodeURIComponent(this.cursor)}` : '');
      const cambios = await this.pedir<CambiosSync>(config, 'GET', ruta);
      await this.almacen.aplicarRemotos(cambios);
      this.cursor = cambios.servidorHora ?? this.cursor;
      await this.persistencia.escribir('cursor', this.cursor);
      const ahora = new Date().toISOString();
      this.ultimaSync.set(ahora);
      await this.persistencia.escribir('ultimaSync', ahora);
      this.estado.set('al-dia');
      // Si se editó algo mientras se enviaba, mandarlo enseguida.
      if (this.almacen.cantidadPendientes() > 0) this.programar(500);
    } catch (e) {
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
    return (await respuesta.json()) as T;
  }
}

function base64(texto: string): string {
  return btoa(String.fromCharCode(...new TextEncoder().encode(texto)));
}
