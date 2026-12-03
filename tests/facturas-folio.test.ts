import assert from 'node:assert/strict';
import { test } from 'node:test';
import { siguienteFolio } from '../src/lib/facturas-utils.ts';

test('folio = máximo + 1, ignora formatos viejos y otros años', () => {
    const lista = [{ numero: 'FAC-2026-0001' }, { numero: 'FAC-2026-002' }, { numero: 'FAC-2026-007' }, { numero: 'FAC-2025-050' }];
    assert.equal(siguienteFolio(lista, 2026), 'FAC-2026-008');
    assert.equal(siguienteFolio([], 2026), 'FAC-2026-001');
});
