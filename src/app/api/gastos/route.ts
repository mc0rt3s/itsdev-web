import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { gastoSchema } from '@/lib/schemas';
import { checkAuth } from '@/lib/api-auth';
import { normalizarGasto } from '@/lib/gastos-utils';

// GET - Listar todos los gastos
export async function GET(request: NextRequest) {
    const ok = await checkAuth(request);
    if (!ok) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    try {
        const { searchParams } = new URL(request.url);
        const categoria = searchParams.get('categoria');
        const fechaDesde = searchParams.get('fechaDesde');
        const fechaHasta = searchParams.get('fechaHasta');

        const proveedor = searchParams.get('proveedor');

        const where: Prisma.GastoWhereInput = {};
        if (categoria) where.categoria = categoria;
        if (proveedor) where.proveedor = { contains: proveedor, mode: 'insensitive' };
        if (fechaDesde || fechaHasta) {
            where.fecha = {};
            if (fechaDesde) where.fecha.gte = new Date(fechaDesde);
            if (fechaHasta) where.fecha.lte = new Date(fechaHasta);
        }

        const gastos = await prisma.gasto.findMany({
            where,
            orderBy: { fecha: 'desc' }
        });

        return NextResponse.json(gastos);
    } catch (error) {
        console.error('Error al obtener gastos:', error);
        return NextResponse.json({ error: 'Error al obtener gastos' }, { status: 500 });
    }
}

// POST - Crear un nuevo gasto
export async function POST(request: NextRequest) {
    const ok = await checkAuth(request);
    if (!ok) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    try {
        const data = await request.json();
        const validationResult = gastoSchema.safeParse(data);

        if (!validationResult.success) {
            return NextResponse.json(
                { error: validationResult.error.issues[0].message },
                { status: 400 }
            );
        }

        const { monto, iva, motivo, categoria, fecha, proveedor, notas, moneda, montoOriginal, tipoCambio, tipoDocumento } = validationResult.data;
        const norm = normalizarGasto({ monto, iva, moneda, montoOriginal, tipoCambio, tipoDocumento });
        if (!norm.ok) return NextResponse.json({ error: norm.error }, { status: 400 });
        const comprobante = data.comprobante || null;

        const gasto = await prisma.gasto.create({
            data: {
                monto: norm.data.monto,
                iva: norm.data.iva,
                moneda,
                montoOriginal: norm.data.montoOriginal,
                tipoCambio: norm.data.tipoCambio,
                tipoDocumento,
                motivo,
                categoria,
                fecha,
                proveedor: proveedor || null,
                comprobante: comprobante || null,
                notas: notas || null,
            }
        });

        return NextResponse.json(gasto, { status: 201 });
    } catch (error: unknown) {
        console.error('Error al crear gasto:', error);
        return NextResponse.json({ error: 'Error al crear gasto' }, { status: 500 });
    }
}
