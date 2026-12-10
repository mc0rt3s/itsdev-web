import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/lib/api-auth';
import { rangoMesChile } from '@/lib/iva-utils';

export async function GET(request: NextRequest) {
  const ok = await checkAuth(request);
  if (!ok) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

  const ahora = new Date();
  const { searchParams } = new URL(request.url);
  const monthParam = searchParams.get('month');

  let year = ahora.getFullYear();
  let month = ahora.getMonth(); // 0-indexed

  if (monthParam) {
    const [y, m] = monthParam.split('-').map(Number);
    year = y;
    month = m - 1;
  }

  const { desde: inicioMes, hasta: finMesEx } = rangoMesChile(year, month + 1);
  const prevRange = rangoMesChile(year, month); // month (0-indexed) = previous month in 1-indexed
  const prevYear = prevRange.desde.getFullYear();
  const prevMonth = prevRange.desde.getMonth() + 1; // 1-indexed

  const nombresMeses = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];

  try {
    const [
      agIngresos, agGastos,
      agIngresosPrev, agGastosPrev,
      agComprasSii, agComprasSiiPrev,
      agPendiente,
      comprasSiiTop,
      gastosCat,
    ] = await Promise.all([
      prisma.factura.aggregate({
        where: { estado: { not: 'cancelada' }, fechaEmision: { gte: inicioMes, lt: finMesEx } },
        _sum: { total: true },
      }),
      prisma.gasto.aggregate({
        where: { fecha: { gte: inicioMes, lt: finMesEx } },
        _sum: { monto: true },
      }),
      prisma.factura.aggregate({
        where: { estado: { not: 'cancelada' }, fechaEmision: { gte: prevRange.desde, lt: prevRange.hasta } },
        _sum: { total: true },
      }),
      prisma.gasto.aggregate({
        where: { fecha: { gte: prevRange.desde, lt: prevRange.hasta } },
        _sum: { monto: true },
      }),
      prisma.facturaRecibida.aggregate({
        where: { periodoAnio: year, periodoMes: month + 1 },
        _sum: { montoTotal: true, iva: true },
      }),
      prisma.facturaRecibida.aggregate({
        where: { periodoAnio: prevYear, periodoMes: prevMonth },
        _sum: { montoTotal: true },
      }),
      prisma.factura.aggregate({
        where: { estado: { notIn: ['pagada', 'cancelada'] }, fechaVenc: { gte: new Date() } },
        _sum: { total: true },
      }),
      prisma.facturaRecibida.findMany({
        where: { periodoAnio: year, periodoMes: month + 1 },
        orderBy: { montoTotal: 'desc' },
        take: 8,
        select: { razonSocial: true, rutEmisor: true, tipoDte: true, folio: true, montoNeto: true, iva: true, montoTotal: true },
      }),
      prisma.gasto.groupBy({
        by: ['categoria'],
        where: { fecha: { gte: inicioMes, lt: finMesEx } },
        _sum: { monto: true },
        orderBy: { _sum: { monto: 'desc' } },
      }),
    ]);

    const ingresos = agIngresos._sum.total ?? 0;
    const gastosManual = agGastos._sum.monto ?? 0;
    const ingresosPrev = agIngresosPrev._sum.total ?? 0;
    const gastosManualPrev = agGastosPrev._sum.monto ?? 0;
    const comprasSii = agComprasSii._sum.montoTotal ?? 0;
    const creditoSii = agComprasSii._sum.iva ?? 0;
    const comprasSiiPrev = agComprasSiiPrev._sum.montoTotal ?? 0;
    const pendiente = agPendiente._sum.total ?? 0;
    const balance = ingresos - comprasSii - gastosManual;
    const balancePrev = ingresosPrev - comprasSiiPrev - gastosManualPrev;

    // Trend - 6 months, all months in parallel
    const trend = await Promise.all(
      Array.from({ length: 6 }, (_, i) => {
        const offset = 5 - i;
        const { desde: d, hasta: dEnd } = rangoMesChile(year, month - offset + 1);
        const tAnio = d.getFullYear();
        const tMes = d.getMonth() + 1;
        return Promise.all([
          prisma.factura.aggregate({ where: { estado: { not: 'cancelada' }, fechaEmision: { gte: d, lt: dEnd } }, _sum: { total: true } }),
          prisma.gasto.aggregate({ where: { fecha: { gte: d, lt: dEnd } }, _sum: { monto: true } }),
          prisma.facturaRecibida.aggregate({ where: { periodoAnio: tAnio, periodoMes: tMes }, _sum: { montoTotal: true } }),
        ]).then(([fi, gi, ri]) => ({
          mes: nombresMeses[d.getMonth()].slice(0, 3),
          ingresos: fi._sum.total ?? 0,
          gastosManual: gi._sum.monto ?? 0,
          comprasSii: ri._sum.montoTotal ?? 0,
        }));
      })
    );

    return NextResponse.json({
      mes: nombresMeses[month],
      año: year,
      ingresos,
      gastosManual,
      comprasSii,
      creditoSii,
      balance,
      pendiente,
      ingresosPrev,
      gastosManualPrev,
      comprasSiiPrev,
      balancePrev,
      gastosPorCategoria: gastosCat.map(g => ({
        name: g.categoria.charAt(0).toUpperCase() + g.categoria.slice(1),
        value: g._sum.monto ?? 0,
      })),
      comprasSiiTop,
      trend,
    });
  } catch (error) {
    console.error('Error finanzas dashboard:', error);
    return NextResponse.json({ error: 'Error al obtener datos financieros' }, { status: 500 });
  }
}
