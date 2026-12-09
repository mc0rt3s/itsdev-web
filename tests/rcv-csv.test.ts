import test from 'node:test';
import assert from 'node:assert/strict';
import { parsearCompras } from '../src/lib/dte/rcv-csv.ts';

// Cabecera real del export getDetalleCompraExport (27 columnas) + una fila sintética.
const CABECERA = 'Nro;Tipo Doc;Tipo Compra;RUT Proveedor;Razon Social;Folio;Fecha Docto;Fecha Recepcion;Fecha Acuse;Monto Exento;Monto Neto;Monto IVA Recuperable;Monto Iva No Recuperable;Codigo IVA No Rec.;Monto Total;Monto Neto Activo Fijo;IVA Activo Fijo;IVA uso Comun;Impto. Sin Derecho a Credito;IVA No Retenido;Tabacos Puros;Tabacos Cigarrillos;Tabacos Elaborados;NCE o NDE sobre Fact. de Compra;Codigo Otro Impuesto;Valor Otro Impuesto;Tasa Otro Impuesto';

test('parsearCompras: mapea columnas por posición', () => {
  const fila = '1;33;Del giro;12345678-9;PROVEEDOR SA;3800924;05/12/2026;06/12/2026;;0;74802;14212;;;89014;;;;;;;;;;;;;';
  const [c] = parsearCompras(`${CABECERA}\n${fila}`);
  assert.equal(c.tipoDte, 33);
  assert.equal(c.rutEmisor, '12345678-9');
  assert.equal(c.folio, 3800924);
  assert.equal(c.montoNeto, 74802);
  assert.equal(c.iva, 14212);
  assert.equal(c.montoTotal, 89014);
  assert.equal(c.fechaEmision.getUTCDate(), 5);
  assert.equal(c.fechaEmision.getUTCMonth(), 11);
});

test('parsearCompras: neto + iva + exento = total en cada fila', () => {
  const fila = '1;33;Del giro;12345678-9;PROVEEDOR SA;3800924;05/12/2026;06/12/2026;;0;74802;14212;;;89014;;;;;;;;;;;;;';
  for (const c of parsearCompras(`${CABECERA}\n${fila}`)) {
    assert.equal(c.montoNeto + c.iva + c.montoExento, c.montoTotal);
  }
});
