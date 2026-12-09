// Parser del CSV de compras del RCV (getDetalleCompraExport). Separador ';', cabecera en la primera línea.
// Columnas por posición, verificadas contra export real (2026-12-09): ver scripts/sii-rcv-http.sh.

export interface CompraRcv {
  rutEmisor: string;
  razonSocial: string;
  tipoDte: number;
  folio: number;
  fechaEmision: Date;
  montoExento: number;
  montoNeto: number;
  iva: number;
  montoTotal: number;
}

const COL = { tipo: 1, rut: 3, razon: 4, folio: 5, fecha: 6, exento: 9, neto: 10, iva: 11, total: 14 } as const;

// ponytail: el CSV del SII usa punto como miles y coma decimal; hoy llegan enteros, add when aparezca decimal.
const num = (s: string) => Number(s.replace(/\./g, '').replace(',', '.')) || 0;

// Fecha DD/MM/AAAA del SII, al mediodía Chile para no caer en otro día por zona horaria.
const fecha = (s: string) => {
  const [d, m, a] = s.split('/').map(Number);
  return new Date(Date.UTC(a, m - 1, d, 16));
};

export function parsearCompras(csv: string): CompraRcv[] {
  const filas = csv.trim().split(/\r?\n/).slice(1).filter(Boolean);
  return filas.map(linea => {
    const c = linea.split(';');
    return {
      rutEmisor: c[COL.rut],
      razonSocial: c[COL.razon],
      tipoDte: Number(c[COL.tipo]),
      folio: Number(c[COL.folio]),
      fechaEmision: fecha(c[COL.fecha]),
      montoExento: num(c[COL.exento]),
      montoNeto: num(c[COL.neto]),
      iva: num(c[COL.iva]),
      montoTotal: num(c[COL.total]),
    };
  });
}
