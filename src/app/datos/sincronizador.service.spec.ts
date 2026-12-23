import { TestBed } from '@angular/core/testing';

import { Almacen } from './almacen.service';
import type { CambiosSync, Cliente } from './modelos';
import { PERSISTENCIA, PersistenciaEnMemoria } from './persistencia';
import { Sincronizador } from './sincronizador.service';

const config = { url: 'https://postres.example', usuario: 'mor', clave: 'secreta' };

function respuesta(status: number, cuerpo: unknown = {}): Response {
  return new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });
}

describe('Sincronizador', () => {
  let persistencia: PersistenciaEnMemoria;
  let almacen: Almacen;
  let sync: Sincronizador;
  let fetchFalso: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    persistencia = new PersistenciaEnMemoria();
    TestBed.configureTestingModule({ providers: [{ provide: PERSISTENCIA, useValue: persistencia }] });
    almacen = TestBed.inject(Almacen);
    sync = TestBed.inject(Sincronizador);
    await almacen.listo;
    await sync.guardarConfig(config);
    fetchFalso = vi.fn();
    vi.stubGlobal('fetch', fetchFalso);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('si el servidor no responde, el cambio queda guardado en el celular y en cola', async () => {
    fetchFalso.mockRejectedValue(new TypeError('Failed to fetch'));

    await almacen.guardar('clientes', { id: 'c1', nombre: 'Ana' });
    await sync.sincronizar();

    expect(sync.estado()).toBe('sin-conexion');
    expect(almacen.cantidadPendientes()).toBe(1);
    expect((persistencia.datos.get('clientes') as Cliente[])[0].nombre).toBe('Ana');
    expect(persistencia.datos.get('pendientes')).toMatchObject({ clientes: ['c1'] });
  });

  it('cuando el servidor responde, envía la cola, la vacía y baja lo nuevo', async () => {
    await almacen.guardar('clientes', { id: 'c1', nombre: 'Ana' });
    const remoto: CambiosSync = {
      servidorHora: '2026-11-28T15:00:00Z',
      clientes: [{ id: 'c2', nombre: 'Luis', actualizadoEn: '2026-11-28T14:00:00Z', eliminado: false }],
    };
    fetchFalso.mockResolvedValueOnce(respuesta(200, { guardados: 1, rechazados: [] })).mockResolvedValueOnce(respuesta(200, remoto));

    await sync.sincronizar();

    const [urlPost, opcionesPost] = fetchFalso.mock.calls[0];
    expect(urlPost).toBe('https://postres.example/api/sync');
    expect(opcionesPost.method).toBe('POST');
    expect(opcionesPost.headers.Authorization).toBe('Basic ' + btoa('mor:secreta'));
    expect(JSON.parse(opcionesPost.body).clientes[0].nombre).toBe('Ana');
    expect(sync.estado()).toBe('al-dia');
    expect(almacen.cantidadPendientes()).toBe(0);
    expect(
      almacen
        .clientes()
        .map((c) => c.nombre)
        .sort(),
    ).toEqual(['Ana', 'Luis']);
    expect(persistencia.datos.get('cursor')).toBe('2026-11-28T15:00:00Z');
  });

  it.each([null, {}, { rechazados: [] }, { guardados: '1', rechazados: [] }, { guardados: 1, rechazados: [null] }])(
    'conserva la cola ante una confirmación inválida (%j)',
    async (cuerpo) => {
      await almacen.guardar('clientes', { id: 'c1', nombre: 'Ana' });
      fetchFalso.mockResolvedValueOnce(respuesta(200, cuerpo));

      await sync.sincronizar();

      expect(sync.estado()).toBe('error');
      expect(fetchFalso).toHaveBeenCalledTimes(1);
      expect(almacen.cantidadPendientes()).toBe(1);
      expect(persistencia.datos.get('pendientes')).toMatchObject({ clientes: ['c1'] });
    },
  );

  it('conserva la cola ante un 503 y la envía en la siguiente sincronización', async () => {
    await almacen.guardar('clientes', { id: 'c1', nombre: 'Ana' });
    fetchFalso.mockResolvedValueOnce(respuesta(503));

    await sync.sincronizar();

    expect(sync.estado()).toBe('sin-conexion');
    expect(almacen.cantidadPendientes()).toBe(1);
    expect(persistencia.datos.get('pendientes')).toMatchObject({ clientes: ['c1'] });
    expect(fetchFalso).toHaveBeenCalledTimes(1);

    fetchFalso
      .mockResolvedValueOnce(respuesta(200, { guardados: 1, rechazados: [] }))
      .mockResolvedValueOnce(respuesta(200, { servidorHora: '2026-11-28T15:00:00Z' }));
    await sync.sincronizar();

    expect(sync.estado()).toBe('al-dia');
    expect(almacen.cantidadPendientes()).toBe(0);
  });

  it('descarta la descarga del servidor anterior y arranca sin cursor con el nuevo', async () => {
    fetchFalso.mockResolvedValueOnce(respuesta(200, { servidorHora: '2026-11-28T15:00:00Z' }));
    await sync.sincronizar();
    const ultimaSync = sync.ultimaSync();
    const otroServidor = { ...config, url: 'https://otro.example' };
    fetchFalso.mockImplementationOnce(async () => {
      await sync.guardarConfig(otroServidor);
      return respuesta(200, {
        servidorHora: '2026-11-28T16:00:00Z',
        clientes: [{ id: 'c2', nombre: 'Luis', actualizadoEn: '2026-11-28T16:00:00Z', eliminado: false }],
      });
    });

    await sync.sincronizar();

    expect(almacen.buscar('clientes', 'c2')).toBeUndefined();
    expect(persistencia.datos.get('clientes')).toBeUndefined();
    expect(persistencia.datos.get('cursor')).toBeNull();
    expect(sync.ultimaSync()).toBe(ultimaSync);

    fetchFalso.mockResolvedValueOnce(respuesta(200, { servidorHora: '2026-11-29T15:00:00Z' }));
    await sync.sincronizar();
    expect(fetchFalso.mock.calls[2][0]).toBe('https://otro.example/api/sync');
  });

  it('descarta la confirmación POST si cambió el servidor y conserva el lote', async () => {
    await almacen.guardar('clientes', { id: 'c1', nombre: 'Ana' });
    fetchFalso.mockImplementationOnce(async () => {
      await sync.guardarConfig({ ...config, url: 'https://otro.example' });
      return respuesta(200, { guardados: 1, rechazados: [] });
    });

    await sync.sincronizar();

    expect(fetchFalso).toHaveBeenCalledTimes(1);
    expect(almacen.cantidadPendientes()).toBe(1);
    expect(persistencia.datos.get('pendientes')).toMatchObject({ clientes: ['c1'] });
  });

  it('la siguiente descarga pide solo lo cambiado desde el cursor', async () => {
    fetchFalso.mockResolvedValue(respuesta(200, { servidorHora: '2026-11-28T15:00:00Z' }));
    await sync.sincronizar();
    await sync.sincronizar();

    expect(fetchFalso.mock.calls[1][0]).toBe(
      'https://postres.example/api/sync?desde=' + encodeURIComponent('2026-11-28T15:00:00Z'),
    );
  });

  it('una versión vieja del servidor no pisa una edición local más nueva', async () => {
    const local = await almacen.guardar('clientes', { id: 'c1', nombre: 'Ana nueva' });
    await almacen.aplicarRemotos({
      clientes: [{ id: 'c1', nombre: 'Ana vieja', actualizadoEn: '2000-01-01T00:00:00Z', eliminado: false }],
    });

    expect(almacen.buscar('clientes', 'c1')).toEqual(local);
    expect(almacen.cantidadPendientes()).toBe(1);
  });

  it('clave incorrecta se informa y no vacía la cola', async () => {
    fetchFalso.mockResolvedValue(respuesta(401));
    await almacen.guardar('clientes', { id: 'c1', nombre: 'Ana' });

    await sync.sincronizar();

    expect(sync.estado()).toBe('error-clave');
    expect(almacen.cantidadPendientes()).toBe(1);
  });

  it('un registro rechazado sale de la cola y no frena al resto', async () => {
    await almacen.guardar('clientes', { id: 'c1', nombre: 'Ana' });
    await almacen.guardar('clientes', { id: 'c2', nombre: 'Luis' });
    fetchFalso
      .mockResolvedValueOnce(
        respuesta(200, {
          guardados: 1,
          rechazados: [{ coleccion: 'clientes', id: 'c2', motivo: "Falta 'nombre' en cliente" }],
        }),
      )
      .mockResolvedValueOnce(respuesta(200, { servidorHora: '2026-11-28T15:00:00Z' }));

    await sync.sincronizar();

    expect(sync.estado()).toBe('al-dia');
    expect(almacen.cantidadPendientes()).toBe(0);
    expect(almacen.cantidadRechazados()).toBe(1);
    expect(almacen.listaRechazados()[0]).toMatchObject({ id: 'c2', coleccion: 'clientes' });
    expect(almacen.buscar('clientes', 'c1')?.nombre).toBe('Ana');
    expect(almacen.buscar('clientes', 'c2')?.nombre).toBe('Luis');
  });

  it('reintentar un rechazado lo vuelve a la cola y queda guardado aunque se cierre la app', async () => {
    await almacen.guardar('clientes', { id: 'c2', nombre: 'Luis' });
    fetchFalso
      .mockResolvedValueOnce(
        respuesta(200, { guardados: 0, rechazados: [{ coleccion: 'clientes', id: 'c2', motivo: 'x' }] }),
      )
      .mockResolvedValueOnce(respuesta(200, { servidorHora: '2026-11-28T15:00:00Z' }));
    await sync.sincronizar();

    await almacen.reintentarTodosRechazados();

    // Lo que quedó escrito en el celular (como si la app se cerrara ahora mismo).
    expect(persistencia.datos.get('pendientes')).toMatchObject({ clientes: ['c2'] });
    expect(persistencia.datos.get('rechazados')).toEqual([]);
  });
  it('guardar un registro escribe el dato y la cola de envío en una sola transacción', async () => {
    const antes = persistencia.transacciones;

    await almacen.guardar('clientes', { id: 'c1', nombre: 'Ana' });

    expect(persistencia.transacciones).toBe(antes + 1);
    expect((persistencia.datos.get('clientes') as Cliente[])[0].nombre).toBe('Ana');
    expect(persistencia.datos.get('pendientes')).toMatchObject({ clientes: ['c1'] });
  });

  it('si se edita un registro mientras se envía y el servidor rechaza la versión vieja, la edición nueva sigue en cola', async () => {
    await almacen.guardar('clientes', { id: 'c1', nombre: 'Ana' });
    fetchFalso
      .mockImplementationOnce(async () => {
        // Mientras viaja el lote, se corrige el nombre en el celular.
        await new Promise((r) => setTimeout(r, 5));
        await almacen.guardar('clientes', { id: 'c1', nombre: 'Ana María' });
        return respuesta(200, { guardados: 0, rechazados: [{ coleccion: 'clientes', id: 'c1', motivo: 'x' }] });
      })
      .mockResolvedValueOnce(respuesta(200, { servidorHora: '2026-11-28T15:00:00Z' }));

    await sync.sincronizar();

    expect(almacen.cantidadRechazados()).toBe(0);
    expect(persistencia.datos.get('pendientes')).toMatchObject({ clientes: ['c1'] });
    expect(almacen.lotePendiente().clientes[0].nombre).toBe('Ana María');
  });
});
