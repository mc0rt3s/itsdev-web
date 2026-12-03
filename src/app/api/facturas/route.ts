import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma';
import { auth } from '@/lib/auth';
import { facturaSchema } from '@/lib/schemas';
import { buildFacturaWhere, calcularTotalesFactura } from '@/lib/facturas-utils';
import { checkAuth } from '@/lib/api-auth';

// GET - Listar todas las facturas
export async function GET(request: NextRequest) {
    const ok = await checkAuth(request);

    if (!ok) {
        return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    try {
        const { searchParams } = new URL(request.url);
        const clienteId = searchParams.get('clienteId');
        const estado = searchParams.get('estado');

        const where: Prisma.FacturaWhereInput = buildFacturaWhere(clienteId, estado);

        const facturas = await prisma.factura.findMany({
            where,
            include: {
                cliente: {
                    select: { razonSocial: true, rut: true }
                },
                items: true,
            },
            orderBy: { fechaEmision: 'desc' },
        });

        return NextResponse.json(facturas);
    } catch (error) {
        console.error('Error al obtener facturas:', error);
        return NextResponse.json({ error: 'Error al obtener facturas' }, { status: 500 });
    }
}

// POST - Crear nueva factura
export async function POST(request: NextRequest) {
    const ok = await checkAuth(request);

    if (!ok) {
        return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    try {
        const data = await request.json();
        const validationResult = facturaSchema.safeParse(data);

        if (!validationResult.success) {
            return NextResponse.json(
                { error: validationResult.error.issues[0].message },
                { status: 400 }
            );
        }

        const { clienteId, numero, numeroSII, fechaEmision, fechaVenc, estado, formaPago, moneda, notas, ordenCompra, proyectoId, items } = validationResult.data;

        const { itemsWithTotal, subtotal, impuesto, total } = calcularTotalesFactura(items);

        const factura = await prisma.factura.create({
            data: {
                clienteId,
                numero,
                numeroSII,
                fechaEmision: new Date(`${fechaEmision}T12:00:00`),
                fechaVenc: new Date(`${fechaVenc}T12:00:00`),
                estado,
                formaPago,
                moneda,
                notas,
                ordenCompra,
                proyectoId,
                subtotal,
                impuesto,
                total,
                items: {
                    create: itemsWithTotal
                }
            },
            include: {
                items: true
            }
        });

        return NextResponse.json(factura, { status: 201 });
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            return NextResponse.json({ error: 'Ya existe una factura con ese número. Cambia el folio.' }, { status: 409 });
        }
        console.error('Error al crear factura:', error);
        return NextResponse.json({ error: 'Error al crear factura' }, { status: 500 });
    }
}
