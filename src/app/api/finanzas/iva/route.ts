import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { checkAuth } from '@/lib/api-auth';
import { proyectarSaldo, rangoMesChile, resumenIva } from '@/lib/iva-utils';

// GET /api/finanzas/iva?mes=YYYY-MM
// Declaración F29 del mes: débito = IVA facturado en el mes anterior, crédito = IVA de gastos del mes anterior.
// Ej: mes=2026-11 declara ventas de octubre y gastos de octubre (vence ~12 de noviembre).
export async function GET(request: NextRequest) {
    const ok = await checkAuth(request);
    if (!ok) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const mes = new URL(request.url).searchParams.get('mes');
    if (!mes || !/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
        return NextResponse.json({ error: 'mes debe ser YYYY-MM' }, { status: 400 });
    }

    try {
        const [anio, m] = mes.split('-').map(Number);
        // Período declarado = mes anterior al mes de vencimiento
        const periodo = m === 1 ? { anio: anio - 1, mes: 12 } : { anio, mes: m - 1 };

        // Crédito = compras del RCV del SII (FacturaRecibida), no Gasto.iva.
        const f29 = async (p: { anio: number; mes: number }) => {
            const { desde, hasta } = rangoMesChile(p.anio, p.mes);
            const [facturas, compras] = await Promise.all([
                prisma.factura.findMany({
                    where: { fechaEmision: { gte: desde, lt: hasta }, estado: { not: 'cancelada' } },
                    select: { impuesto: true },
                }),
                prisma.facturaRecibida.findMany({
                    where: { periodoAnio: p.anio, periodoMes: p.mes },
                    select: { iva: true },
                }),
            ]);
            return resumenIva(facturas, compras);
        };

        // Proyección: saldo promedio de los 3 F29 anteriores al período declarado.
        const pasados = [1, 2, 3].map(i => {
            const t = new Date(Date.UTC(periodo.anio, periodo.mes - 1 - i, 1));
            return { anio: t.getUTCFullYear(), mes: t.getUTCMonth() + 1 };
        });
        const [actual, ...historia] = await Promise.all([f29(periodo), ...pasados.map(f29)]);
        const proyeccion = proyectarSaldo(historia.map(h => h.saldo));

        return NextResponse.json({
            periodo: `${periodo.anio}-${String(periodo.mes).padStart(2, '0')}`,
            vencimiento: `${anio}-${String(m).padStart(2, '0')}-12`,
            ...actual,
            proyeccionProximo: proyeccion,
        });
    } catch (error) {
        console.error('Error calculando IVA:', error);
        return NextResponse.json({ error: 'Error al calcular IVA' }, { status: 500 });
    }
}
