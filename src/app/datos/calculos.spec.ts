import { deudores, inventario, repartirPago, resumen, saldoPedido, totalPedido } from './calculos';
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
});
