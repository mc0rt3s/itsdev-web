import prisma from '@/lib/prisma';
import { getSiiConfig } from './index';
import { comprasHttpRango } from './rcv-http';

export interface ResumenMes { periodo: string; total: number }

/**
 * Trae compras del RCV del SII para uno o más períodos (una sola sesión) y las guarda en FacturaRecibida.
 * HTTP puro. Solo compras: las ventas ya están en Factura.
 */
export async function sincronizarComprasRango(periodos: { anio: number; mes: number }[]): Promise<ResumenMes[]> {
  const cfg = await getSiiConfig();
  if (!cfg.claveTributaria) throw new Error('Falta la clave tributaria SII. Ve a Configuración → SII.');

  const datos = await comprasHttpRango(cfg.rutEmpresa, cfg.claveTributaria, periodos);

  const resumen: ResumenMes[] = [];
  for (const { anio, mes, compras } of datos) {
    for (const c of compras) {
      const fila = {
        rutEmisor: c.rutEmisor,
        razonSocial: c.razonSocial,
        tipoDte: c.tipoDte,
        folio: c.folio,
        fechaEmision: c.fechaEmision,
        periodoAnio: anio,
        periodoMes: mes,
        montoNeto: c.montoNeto,
        montoExento: c.montoExento,
        iva: c.iva,
        montoTotal: c.montoTotal,
        estadoContab: 'REGISTRO',
      };
      await prisma.facturaRecibida.upsert({
        where: { rutEmisor_tipoDte_folio: { rutEmisor: fila.rutEmisor, tipoDte: fila.tipoDte, folio: fila.folio } },
        create: fila,
        update: fila,
      });
    }
    resumen.push({ periodo: `${anio}-${String(mes).padStart(2, '0')}`, total: compras.length });
  }
  return resumen;
}
