import { TestBed } from '@angular/core/testing';
import { AlertController } from '@ionic/angular';

import { Hojas } from '../componentes/hojas.service';
import { Acciones } from '../datos/acciones.service';
import { Almacen } from '../datos/almacen.service';
import { PERSISTENCIA, PersistenciaEnMemoria } from '../datos/persistencia';

import { InventarioPage } from './inventario.page';

describe('InventarioPage', () => {
  const fecha = '2026-11-28';
  let almacen: Almacen;
  let pagina: InventarioPage;
  const avisar = vi.fn();
  const crearAlerta = vi.fn();

  beforeEach(() => {
    avisar.mockReset();
    crearAlerta.mockReset();
    crearAlerta.mockResolvedValue({
      present: vi.fn(),
      onDidDismiss: vi.fn().mockResolvedValue({ role: 'destructive' }),
    });
    TestBed.configureTestingModule({
      providers: [
        { provide: PERSISTENCIA, useValue: new PersistenciaEnMemoria() },
        { provide: AlertController, useValue: { create: crearAlerta } },
        { provide: Acciones, useValue: { avisar } },
        { provide: Hojas, useValue: {} },
      ],
    });
    almacen = TestBed.inject(Almacen);
    pagina = TestBed.runInInjectionContext(() => new InventarioPage());
  });

  it.each(['existencias', 'pedidos pendientes'])('bloquea la eliminación si hay %s', async (motivo) => {
    const producto = await almacen.guardar('productos', { id: 'p1', nombre: 'Lasaña', precio: 10, activo: true });
    if (motivo === 'existencias') {
      await almacen.guardar('producciones', {
        id: 'pr1', productoId: producto.id, cantidad: 1, tipo: 'PRODUCCION', fecha,
      });
    } else {
      await almacen.guardar('pedidos', {
        id: 'o1', clienteId: 'c1', fechaPedido: fecha, estado: 'PENDIENTE',
        items: [{ id: 'i1', productoId: producto.id, cantidad: 1, precioUnitario: 10 }],
      });
    }

    await pagina.editarProducto(producto);

    expect(almacen.buscar('productos', producto.id)?.eliminado).toBe(false);
    expect(crearAlerta).toHaveBeenNthCalledWith(2, expect.objectContaining({
      message: expect.stringContaining('Dejar de vender'),
    }));
    expect(avisar).not.toHaveBeenCalled();
  });

  it('permite eliminar un producto sin existencias ni pedidos pendientes', async () => {
    const producto = await almacen.guardar('productos', { id: 'p1', nombre: 'Lasaña', precio: 10, activo: true });

    await pagina.editarProducto(producto);

    expect(almacen.buscar('productos', producto.id)?.eliminado).toBe(true);
    expect(crearAlerta).toHaveBeenCalledTimes(1);
  });
});
