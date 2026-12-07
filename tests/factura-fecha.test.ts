import assert from 'node:assert/strict';
import { test } from 'node:test';
import { facturaSchema } from '../src/lib/schemas.ts';

// Regresión: facturaSchema convertía fechas a Date y la ruta volvía a armar
// `new Date(`${fecha}T12:00:00`)` con ese Date, dando Invalid Date (prod, 2026-12-06).
test('fechas de factura llegan como string válido para la ruta', () => {
    const r = facturaSchema.safeParse({
        clienteId: 'c1', numero: 'FAC-2026-009', fechaEmision: '2026-12-06', fechaVenc: '2026-12-20',
        items: [{ descripcion: 'Office 365 Noviembre', cantidad: 1, precioUnit: 273929 }],
    });
    assert.equal(r.success, true);
    assert.equal(typeof r.data.fechaEmision, 'string');
    const d = new Date(`${r.data.fechaEmision}T12:00:00`);
    assert.equal(Number.isNaN(d.getTime()), false);
});
