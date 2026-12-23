import { TestBed } from '@angular/core/testing';
import { AlertController, ToastController } from '@ionic/angular';

import { Acciones } from './acciones.service';
import { Almacen } from './almacen.service';
import { PERSISTENCIA, PersistenciaEnMemoria } from './persistencia';

describe('Acciones', () => {
  it('guarda y deshace un pago repartido en una transacción por operación', async () => {
    const persistencia = new PersistenciaEnMemoria();
    TestBed.configureTestingModule({
      providers: [
        { provide: PERSISTENCIA, useValue: persistencia },
        { provide: AlertController, useValue: {} },
        { provide: ToastController, useValue: {} },
      ],
    });
    const almacen = TestBed.inject(Almacen);
    const acciones = TestBed.inject(Acciones);
    const avisar = vi.spyOn(acciones, 'avisar').mockResolvedValue(undefined);
    await almacen.guardarVarios({
      pedidos: ['2026-11-27', '2026-11-28'].map((fechaPedido, i) => ({
        id: 'o' + i,
        clienteId: 'c1',
        fechaPedido,
        estado: 'PENDIENTE',
        items: [{ id: 'i' + i, productoId: 'p1', cantidad: 1, precioUnitario: 10 }],
      })),
    });
    const antes = persistencia.transacciones;

    await acciones.registrarPagoCliente('c1', 15, 'EFECTIVO');

    expect(persistencia.transacciones).toBe(antes + 1);
    expect(persistencia.datos.get('pagos')).toMatchObject([
      { pedidoId: 'o0', monto: 10, eliminado: false },
      { pedidoId: 'o1', monto: 5, eliminado: false },
    ]);
    const [, deshacer] = avisar.mock.calls[0];
    expect(deshacer).toBeDefined();

    await deshacer?.();

    expect(persistencia.transacciones).toBe(antes + 2);
    expect(persistencia.datos.get('pagos')).toMatchObject([{ eliminado: true }, { eliminado: true }]);
    expect(persistencia.datos.get('pendientes')).toMatchObject({ pagos: almacen.pagos().map((p) => p.id) });
  });
});
