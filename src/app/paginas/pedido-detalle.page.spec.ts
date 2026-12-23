import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ActionSheetController, AlertController } from '@ionic/angular';

import { Hojas } from '../componentes/hojas.service';
import { Acciones } from '../datos/acciones.service';
import { Almacen } from '../datos/almacen.service';
import { PERSISTENCIA, PersistenciaEnMemoria } from '../datos/persistencia';

import { PedidoDetallePage } from './pedido-detalle.page';

describe('PedidoDetallePage', () => {
  it.each(['CANCELADO', 'ENTREGADO'] as const)('muestra el paso Pagado con saldo cero y estado %s', async (estado) => {
    TestBed.configureTestingModule({
      imports: [PedidoDetallePage],
      providers: [
        provideRouter([]),
        { provide: PERSISTENCIA, useValue: new PersistenciaEnMemoria() },
        { provide: Acciones, useValue: {} },
        { provide: Hojas, useValue: {} },
        { provide: AlertController, useValue: {} },
        { provide: ActionSheetController, useValue: {} },
      ],
    });
    const almacen = TestBed.inject(Almacen);
    const pedido = await almacen.guardar('pedidos', {
      id: 'o1',
      clienteId: 'c1',
      fechaPedido: '2026-11-28',
      estado,
      items: [{ id: 'i1', productoId: 'p1', cantidad: 1, precioUnitario: 10 }],
    });
    if (estado === 'ENTREGADO') {
      await almacen.guardar('pagos', {
        id: 'a1', pedidoId: pedido.id, fecha: pedido.fechaPedido, monto: 10, metodo: 'EFECTIVO',
      });
    }

    const fixture = TestBed.createComponent(PedidoDetallePage);
    fixture.componentRef.setInput('id', pedido.id);
    fixture.detectChanges();

    expect(fixture.componentInstance.vista()?.saldo).toBe(0);
    const elemento: HTMLElement = fixture.nativeElement;
    const paso = elemento.querySelector('.pasos .paso:last-child');
    const completo = estado === 'ENTREGADO';
    expect(paso?.textContent).toContain('Pagado');
    expect(paso?.classList.contains('hecho')).toBe(completo);
    expect(paso?.previousElementSibling?.classList.contains('hecha')).toBe(completo);
    expect(paso?.querySelector('span')?.textContent).toBe(completo ? '✓' : '3');
  });

  it('borra el pedido con sus pagos y Deshacer restaura ambos', async () => {
    let deshacer: () => Promise<unknown> = () => Promise.resolve();
    const alerta = { present: vi.fn(), onDidDismiss: () => Promise.resolve({ role: 'confirm' }) };
    TestBed.configureTestingModule({
      imports: [PedidoDetallePage],
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        { provide: PERSISTENCIA, useValue: new PersistenciaEnMemoria() },
        { provide: Acciones, useValue: { avisar: (_: string, f: () => Promise<unknown>) => (deshacer = f) } },
        { provide: Hojas, useValue: {} },
        { provide: AlertController, useValue: { create: () => Promise.resolve(alerta) } },
        { provide: ActionSheetController, useValue: {} },
      ],
    });
    const almacen = TestBed.inject(Almacen);
    await almacen.guardar('pedidos', {
      id: 'o1',
      clienteId: 'c1',
      fechaPedido: '2026-11-28',
      estado: 'PENDIENTE',
      items: [{ id: 'i1', productoId: 'p1', cantidad: 1, precioUnitario: 10 }],
    });
    await almacen.guardar('pagos', { id: 'a1', pedidoId: 'o1', fecha: '2026-11-28', monto: 5, metodo: 'EFECTIVO' });
    const fixture = TestBed.createComponent(PedidoDetallePage);
    fixture.componentRef.setInput('id', 'o1');

    await fixture.componentInstance.borrarPedido();
    expect([almacen.pedidos()[0].eliminado, almacen.pagos()[0].eliminado]).toEqual([true, true]);

    await deshacer();
    expect([almacen.pedidos()[0].eliminado, almacen.pagos()[0].eliminado]).toEqual([false, false]);
  });
});
