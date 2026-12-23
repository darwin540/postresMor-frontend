import { TestBed } from '@angular/core/testing';
import { NavController } from '@ionic/angular';

import { Acciones } from '../datos/acciones.service';
import { Almacen } from '../datos/almacen.service';
import { PERSISTENCIA, PersistenciaEnMemoria } from '../datos/persistencia';

import { PedidoFormPage } from './pedido-form.page';

describe('PedidoFormPage', () => {
  let persistencia: PersistenciaEnMemoria;
  let almacen: Almacen;
  let pagina: PedidoFormPage;
  const back = vi.fn();
  const avisar = vi.fn();

  beforeEach(async () => {
    back.mockClear();
    avisar.mockClear();
    persistencia = new PersistenciaEnMemoria();
    TestBed.configureTestingModule({
      providers: [
        { provide: PERSISTENCIA, useValue: persistencia },
        { provide: Acciones, useValue: { avisar } },
        { provide: NavController, useValue: { back } },
      ],
    });
    almacen = TestBed.inject(Almacen);
    await almacen.guardar('productos', { id: 'p1', nombre: 'Lasaña', precio: 10, activo: true });
    pagina = TestBed.runInInjectionContext(() => new PedidoFormPage());
    pagina.empezarClienteNuevo();
    pagina.nuevoNombre.set('Ana');
    pagina.cambiarCantidad('p1', 1);
    pagina.opcionPago.set('abono');
    pagina.abono.set(5);
  });

  it('guarda el cliente, el pedido, el abono y su cola en una transacción', async () => {
    const antes = persistencia.transacciones;

    await pagina.guardar();

    const [cliente] = almacen.clientes();
    const [pedido] = almacen.pedidos();
    const [pago] = almacen.pagos();
    expect(persistencia.transacciones).toBe(antes + 1);
    expect(persistencia.datos.get('clientes')).toEqual([cliente]);
    expect(persistencia.datos.get('pedidos')).toEqual([pedido]);
    expect(persistencia.datos.get('pagos')).toEqual([pago]);
    expect(pedido.clienteId).toBe(cliente.id);
    expect(pago).toMatchObject({ pedidoId: pedido.id, monto: 5 });
    expect(persistencia.datos.get('pendientes')).toMatchObject({
      clientes: [cliente.id],
      pedidos: [pedido.id],
      pagos: [pago.id],
    });
    expect(back).toHaveBeenCalledOnce();
  });

  it('no deja guardar un abono mayor que el total', () => {
    pagina.abono.set(100);
    expect(pagina.faltante()).toBe('El abono es más que el total');
    pagina.abono.set(10);
    expect(pagina.faltante()).toBe('');
  });

  it('al editar muestra los productos del pedido que ya no se venden', async () => {
    await almacen.guardar('productos', { id: 'viejo', nombre: 'Vieja', precio: 20, activo: false });
    expect(pagina.productos().map((p) => p.id)).toEqual(['p1']);
    await almacen.guardar('pedidos', {
      id: 'o1',
      clienteId: 'c1',
      fechaPedido: '2026-11-28',
      estado: 'PENDIENTE',
      items: [{ id: 'i1', productoId: 'viejo', cantidad: 1, precioUnitario: 15 }],
    });
    const edicion = TestBed.runInInjectionContext(() => new PedidoFormPage());
    Object.defineProperty(edicion, 'id', { value: () => 'o1' });
    await edicion.ngOnInit();
    edicion.cambiarCantidad('viejo', 0);
    expect(edicion.productos().map((p) => p.id)).toEqual(['p1', 'viejo']);
    expect(edicion.total()).toBe(0);
  });

  it('mantiene el formulario y los datos previos si se aborta el guardado', async () => {
    const pendientes = persistencia.datos.get('pendientes');
    vi.spyOn(persistencia, 'escribirVarios').mockRejectedValueOnce(new Error('Escritura cancelada'));

    await pagina.guardar();

    expect(pagina.errorGuardado()).toContain('No se pudo guardar el pedido');
    expect(pagina.guardando()).toBe(false);
    expect(pagina.nuevoNombre()).toBe('Ana');
    expect(almacen.clientes()).toEqual([]);
    expect(almacen.pedidos()).toEqual([]);
    expect(almacen.pagos()).toEqual([]);
    expect(almacen.cantidadPendientes()).toBe(1);
    expect(persistencia.datos.get('pendientes')).toEqual(pendientes);
    expect(avisar).not.toHaveBeenCalled();
    expect(back).not.toHaveBeenCalled();

    await pagina.guardar();
    expect(pagina.errorGuardado()).toBe('');
    expect(almacen.pedidos()).toHaveLength(1);
  });
});
