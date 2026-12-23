import { deudores, informeMes, inventario, repartirPago, resumen, saldoPedido, totalPedido } from './calculos';
import type { Cliente, Pago, Pedido, Produccion, Producto } from './modelos';

const base = { actualizadoEn: '2026-11-28T10:00:00.000Z', eliminado: false };
const bolo: Producto = { ...base, id: 'bolo', nombre: 'Boloñesa', precio: 40000, activo: true };
const pollo: Producto = { ...base, id: 'pollo', nombre: 'Pollo', precio: 45000, activo: true };
const ana: Cliente = { ...base, id: 'ana', nombre: 'Ana' };
const luis: Cliente = { ...base, id: 'luis', nombre: 'Luis' };

function pedido(id: string, clienteId: string, estado: Pedido['estado'], items: [string, number, number][]): Pedido {
  return {
    ...base,
    id,
    clienteId,
    estado,
    fechaPedido: '2026-11-28',
    items: items.map(([productoId, cantidad, precioUnitario], i) => ({
      id: `${id}-${i}`,
      productoId,
      cantidad,
      precioUnitario,
    })),
  };
}

const hechas = (productoId: string, cantidad: number, eliminado = false): Produccion => ({
  ...base,
  eliminado,
  id: `${productoId}-${cantidad}`,
  productoId,
  cantidad,
  tipo: 'PRODUCCION',
  fecha: '2026-11-28',
});

const pago = (pedidoId: string, monto: number, eliminado = false): Pago => ({
  ...base,
  eliminado,
  id: `${pedidoId}-${monto}`,
  pedidoId,
  monto,
  metodo: 'EFECTIVO',
  fecha: '2026-11-28',
});

describe('calculos', () => {
  it('total del pedido suma cantidad × precio', () => {
    expect(
      totalPedido(
        pedido('p', 'ana', 'PENDIENTE', [
          ['bolo', 2, 40000],
          ['pollo', 1, 45000],
        ]),
      ),
    ).toBe(125000);
  });

  it('un pedido cancelado no tiene saldo', () => {
    expect(saldoPedido(pedido('p', 'ana', 'CANCELADO', [['bolo', 1, 40000]]), 0)).toBe(0);
  });

  it('inventario: hechas = producido − entregado; disponibles = hechas − encargadas', () => {
    const pedidos = [
      pedido('entregado', 'ana', 'ENTREGADO', [['bolo', 2, 40000]]),
      pedido('pendiente', 'luis', 'PENDIENTE', [['bolo', 3, 40000]]),
      pedido('cancelado', 'luis', 'CANCELADO', [['bolo', 5, 40000]]),
    ];
    const producciones = [hechas('bolo', 6), hechas('bolo', -1), hechas('bolo', 10, true)];

    const [fila] = inventario([bolo], producciones, pedidos);

    expect(fila).toMatchObject({ hechas: 3, encargadas: 3, disponibles: 0 });
  });

  it('inventario oculta productos inactivos sin movimiento', () => {
    expect(inventario([{ ...pollo, activo: false }], [], [])).toEqual([]);
  });

  it('deudores agrupa saldos por cliente y descuenta abonos', () => {
    const pedidos = [
      pedido('a1', 'ana', 'ENTREGADO', [['bolo', 1, 40000]]),
      pedido('a2', 'ana', 'PENDIENTE', [['pollo', 2, 45000]]),
      pedido('l1', 'luis', 'ENTREGADO', [['bolo', 1, 40000]]),
    ];
    const pagos = [pago('a1', 40000), pago('a2', 30000), pago('l1', 10000), pago('l1', 30000, true)];

    const lista = deudores([ana, luis], pedidos, pagos);

    expect(lista.map((d) => [d.cliente.nombre, d.saldo, d.pedidos])).toEqual([
      ['Ana', 60000, 1],
      ['Luis', 30000, 1],
    ]);
    expect(resumen([], lista).porCobrar).toBe(90000);
  });

  it('resumen: lo que sobra de un producto no tapa lo que falta de otro', () => {
    const fila = (producto: Producto, hechas: number, encargadas: number) => ({
      producto,
      hechas,
      encargadas,
      disponibles: hechas - encargadas,
    });
    expect(resumen([fila(bolo, 1, 3), fila(pollo, 5, 1)], [])).toMatchObject({ faltan: 2, libres: 4 });
  });

  it('repartirPago paga primero el pedido más antiguo', () => {
    const pedidos = [
      { id: 'nuevo', saldo: 45000, fecha: '2026-11-28' },
      { id: 'viejo', saldo: 30000, fecha: '2026-11-20' },
      { id: 'pagado', saldo: 0, fecha: '2026-11-01' },
    ];
    expect(repartirPago(50000, pedidos)).toEqual([
      { pedidoId: 'viejo', monto: 30000 },
      { pedidoId: 'nuevo', monto: 20000 },
    ]);
  });

  it('repartirPago no pierde dinero si pagan de más', () => {
    expect(repartirPago(50000, [{ id: 'a', saldo: 40000, fecha: '2026-11-20' }])).toEqual([
      { pedidoId: 'a', monto: 50000 },
    ]);
  });

  it('informeMes no cuenta como cobrado el pago de un pedido borrado', () => {
    const borrado = { ...pedido('x', 'ana', 'ENTREGADO', [['bolo', 1, 40000]]), eliminado: true };
    const pagos = [{ ...pago('x', 40000), fecha: '2026-11-12' }];
    expect(informeMes([bolo], [borrado], pagos, '2026-11').cobrado).toBe(0);
  });

  it('informeMes suma ventas entregadas, cobrado por método y lo pendiente', () => {
    const pedidosMes = [
      { ...pedido('e1', 'ana', 'ENTREGADO', [['bolo', 2, 40000]]), fechaPedido: '2026-11-10', fechaEntrega: '2026-11-12' },
      { ...pedido('e2', 'luis', 'ENTREGADO', [['pollo', 1, 45000]]), fechaPedido: '2026-11-15', fechaEntrega: '2026-11-16' },
      { ...pedido('pend', 'ana', 'PENDIENTE', [['bolo', 1, 40000]]), fechaPedido: '2026-11-20' },
      { ...pedido('otro', 'luis', 'ENTREGADO', [['bolo', 1, 40000]]), fechaPedido: '2026-10-01', fechaEntrega: '2026-10-02' },
    ];
    const pagosMes = [
      { ...pago('e1', 50000), metodo: 'NEQUI' as const, fecha: '2026-11-12' },
      { ...pago('e2', 45000), metodo: 'EFECTIVO' as const, fecha: '2026-11-16' },
      { ...pago('otro', 40000), metodo: 'NEQUI' as const, fecha: '2026-10-02' },
    ];

    const informe = informeMes([bolo, pollo], pedidosMes, pagosMes, '2026-11');

    expect(informe.ventas).toBe(125000);
    expect(informe.unidades).toBe(3);
    expect(informe.cobrado).toBe(95000);
    expect(informe.porCobrar).toBe(30000);
    expect(informe.porProducto.map((p) => [p.nombre, p.unidades])).toEqual([
      ['Boloñesa', 2],
      ['Pollo', 1],
    ]);
    expect(informe.porMetodo.map((m) => [m.metodo, m.monto])).toEqual([
      ['NEQUI', 50000],
      ['EFECTIVO', 45000],
    ]);
  });
});
