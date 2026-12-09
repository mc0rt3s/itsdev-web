import { NextRequest, NextResponse } from 'next/server';
import { checkAuth } from '@/lib/api-auth';
import { sincronizarComprasRango } from '@/lib/dte/rcv-sync';

const MES = /^\d{4}-(0[1-9]|1[0-2])$/;
// Tope por request: cada mes son ~5 s de pausa al SII; más largo se pasa del timeout de la ruta.
const MAX_MESES = 12;

// POST /api/finanzas/rcv-sync?mes=YYYY-MM                → un período
// POST /api/finanzas/rcv-sync?desde=YYYY-MM&hasta=YYYY-MM → rango (incluye ambos extremos, máx. 12 meses)
export async function POST(request: NextRequest) {
    const ok = await checkAuth(request, ['admin']);
    if (!ok) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const sp = new URL(request.url).searchParams;
    const desde = sp.get('desde') ?? sp.get('mes');
    const hasta = sp.get('hasta') ?? desde;
    if (!desde || !hasta || !MES.test(desde) || !MES.test(hasta)) {
        return NextResponse.json({ error: 'usa mes=YYYY-MM o desde/hasta=YYYY-MM' }, { status: 400 });
    }

    const [ai, mi] = desde.split('-').map(Number);
    const [af, mf] = hasta.split('-').map(Number);
    const meses = (af - ai) * 12 + (mf - mi) + 1;
    if (meses < 1) return NextResponse.json({ error: 'hasta debe ser igual o posterior a desde' }, { status: 400 });
    if (meses > MAX_MESES) return NextResponse.json({ error: `máximo ${MAX_MESES} meses por consulta` }, { status: 400 });

    const periodos = Array.from({ length: meses }, (_, i) => {
        const t = mi - 1 + i;
        return { anio: ai + Math.floor(t / 12), mes: (t % 12) + 1 };
    });

    try {
        const resumen = await sincronizarComprasRango(periodos);
        return NextResponse.json({ resumen, total: resumen.reduce((s, r) => s + r.total, 0) });
    } catch (error) {
        console.error('Error sincronizando RCV:', error);
        const msg = error instanceof Error ? error.message : 'Error al sincronizar RCV';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
