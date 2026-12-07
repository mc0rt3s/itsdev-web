import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import { writeAuditLog } from '@/lib/audit';
import { requireSession } from '@/lib/api-auth';

const METODOS = ['transferencia', 'tarjeta', 'efectivo', 'cheque'];

// Registra un pago. Si el total pagado iguala o supera el total, la factura pasa a 'pagada'.
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    const session = await requireSession(request);
    if (!session) {
        return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    }

    const { id } = await params;
    const body = await request.json().catch(() => null);
    const monto = Number(body?.monto);
    const metodo = typeof body?.metodo === 'string' ? body.metodo : '';
    const referencia = typeof body?.referencia === 'string' && body.referencia.trim() ? body.referencia.trim() : null;
    const notas = typeof body?.notas === 'string' && body.notas.trim() ? body.notas.trim() : null;
    const fecha = body?.fecha ? new Date(`${body.fecha}T12:00:00`) : new Date();

    if (!Number.isFinite(monto) || monto <= 0) {
        return NextResponse.json({ error: 'El monto debe ser mayor a 0' }, { status: 400 });
    }
    if (!METODOS.includes(metodo)) {
        return NextResponse.json({ error: 'Método de pago inválido' }, { status: 400 });
    }
    if (Number.isNaN(fecha.getTime())) {
        return NextResponse.json({ error: 'Fecha de pago inválida' }, { status: 400 });
    }

    try {
        const factura = await prisma.factura.findUnique({
            where: { id },
            include: { pagos: { select: { monto: true } } },
        });
        if (!factura) {
            return NextResponse.json({ error: 'Factura no encontrada' }, { status: 404 });
        }
        if (factura.estado === 'cancelada') {
            return NextResponse.json({ error: 'No se pueden registrar pagos en una factura cancelada' }, { status: 400 });
        }

        const pagado = factura.pagos.reduce((s, p) => s + p.monto, 0);
        const saldo = Math.round((factura.total - pagado) * 100) / 100;
        if (saldo <= 0) {
            return NextResponse.json({ error: 'La factura ya está pagada en su totalidad' }, { status: 400 });
        }
        if (monto > saldo + 0.5) {
            return NextResponse.json({ error: `El monto supera el saldo pendiente (${saldo})` }, { status: 400 });
        }

        const nuevoPagado = pagado + monto;
        const completa = nuevoPagado >= factura.total - 0.5;

        const [pago] = await prisma.$transaction([
            prisma.pago.create({
                data: { facturaId: id, monto, fecha, metodo, referencia, notas },
            }),
            ...(completa ? [prisma.factura.update({ where: { id }, data: { estado: 'pagada' } })] : []),
        ]);

        await writeAuditLog({
            action: 'factura_pago_registrado',
            entity: 'factura',
            entityId: id,
            actorId: session.user.id,
            metadata: { monto, metodo, saldoAnterior: saldo, pagadaCompleta: completa },
        });

        return NextResponse.json({ pago, pagadaCompleta: completa }, { status: 201 });
    } catch (error) {
        console.error('Error registrando pago:', error);
        return NextResponse.json({ error: 'Error al registrar pago' }, { status: 500 });
    }
}
