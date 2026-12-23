import { TestBed } from '@angular/core/testing';

import { celdaCsv, fechaRelativa } from './formato';
import { Reloj } from './reloj.service';

describe('formato', () => {
  it('celdaCsv protege separadores, comillas y saltos de línea', () => {
    expect(celdaCsv('Lasaña')).toBe('Lasaña');
    expect(celdaCsv(45000)).toBe('45000');
    expect(celdaCsv('Lasaña; "familiar"')).toBe('"Lasaña; ""familiar"""');
    expect(celdaCsv('a\nb')).toBe('"a\nb"');
  });

  it('una entrega de "Mañana" pasa a "Hoy" al cambiar el día sin reabrir la app', () => {
    const reloj = TestBed.inject(Reloj);
    reloj.ahora.set(new Date(2026, 10, 28, 23, 59));
    expect(fechaRelativa('2026-11-29', reloj.dia()).texto).toBe('Mañana');
    reloj.ahora.set(new Date(2026, 10, 29, 0, 1));
    expect(fechaRelativa('2026-11-29', reloj.dia()).texto).toBe('Hoy');
  });
});
