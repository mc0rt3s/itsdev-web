'use client';

import { useState, useCallback } from 'react';
import { useToast } from '@/components/Toast';

interface FacturaRecibida {
  rutEmisor: string;
  razonSocial: string;
  tipoDte: number;
  folio: string;
  fechaEmision: string;
  montoNeto: number | null;
  iva: number | null;
  montoTotal: number;
}

const CLP = (n: number) =>
  new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(n);

const currentMonthStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

export default function FinanzasComprasSii() {
  const toast = useToast();
  const [periodo, setPeriodo] = useState(currentMonthStr());
  const [facturas, setFacturas] = useState<FacturaRecibida[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);

  const cargar = useCallback(async (p: string) => {
    setLoading(true);
    try {
      const r = await fetch(`/api/finanzas/rcv-sync?periodo=${p}`);
      if (r.ok) {
        setFacturas(await r.json());
        setLoaded(true);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const sincronizarMes = async () => {
    setSincronizando(true);
    try {
      const r = await fetch(`/api/finanzas/rcv-sync?mes=${periodo}`, { method: 'POST' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Error al sincronizar');
      toast.success(`${d.total} compras sincronizadas para ${periodo}`);
      await cargar(periodo);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al sincronizar');
    } finally {
      setSincronizando(false);
    }
  };

  const sincronizarAño = async () => {
    const año = periodo.split('-')[0];
    setSincronizando(true);
    try {
      const r = await fetch(`/api/finanzas/rcv-sync?desde=${año}-01&hasta=${año}-12`, { method: 'POST' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Error al sincronizar');
      toast.success(`Año ${año}: ${d.total} compras sincronizadas`);
      await cargar(periodo);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error al sincronizar');
    } finally {
      setSincronizando(false);
    }
  };

  const handlePeriodoChange = (p: string) => {
    setPeriodo(p);
    setLoaded(false);
    setFacturas([]);
  };

  const totalNeto = facturas.reduce((s, f) => s + (f.montoNeto ?? 0), 0);
  const totalIva = facturas.reduce((s, f) => s + (f.iva ?? 0), 0);
  const totalTotal = facturas.reduce((s, f) => s + f.montoTotal, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-4 items-end justify-between">
        <div>
          <p className="text-sm text-slate-400 mt-0.5">
            Facturas recibidas del Registro de Compras y Ventas (RCV SII)
          </p>
        </div>
        <div className="flex flex-wrap gap-3 items-end">
          <div>
            <label className="text-xs text-slate-400 mb-1 block">Período</label>
            <input
              type="month"
              value={periodo}
              onChange={e => handlePeriodoChange(e.target.value)}
              className="bg-slate-800/50 border border-slate-700/50 rounded-lg px-3 py-2 text-white text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
            />
          </div>
          <button
            onClick={() => cargar(periodo)}
            disabled={loading}
            className="px-4 py-2 rounded-lg bg-slate-700/50 border border-slate-600 text-slate-200 text-sm hover:bg-slate-700 disabled:opacity-50 transition-colors"
          >
            {loading ? 'Cargando…' : 'Ver período'}
          </button>
          <button
            onClick={sincronizarMes}
            disabled={sincronizando}
            className="px-4 py-2 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 text-sm hover:bg-cyan-500/20 disabled:opacity-50 transition-colors"
          >
            {sincronizando ? 'Sincronizando…' : 'Sync mes'}
          </button>
          <button
            onClick={sincronizarAño}
            disabled={sincronizando}
            className="px-4 py-2 rounded-lg bg-violet-500/10 border border-violet-500/30 text-violet-300 text-sm hover:bg-violet-500/20 disabled:opacity-50 transition-colors"
          >
            Sync año completo
          </button>
        </div>
      </div>

      {!loaded ? (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-16 text-center text-slate-500 text-sm">
          Selecciona un período y haz clic en <span className="text-slate-300">Ver período</span>, o sincroniza desde el SII.
        </div>
      ) : (
        <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-900/50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-bold text-slate-400 uppercase tracking-wider">Proveedor</th>
                  <th className="px-4 py-3 text-left text-xs font-bold text-slate-400 uppercase tracking-wider">RUT</th>
                  <th className="px-4 py-3 text-left text-xs font-bold text-slate-400 uppercase tracking-wider">Tipo DTE</th>
                  <th className="px-4 py-3 text-left text-xs font-bold text-slate-400 uppercase tracking-wider">Folio</th>
                  <th className="px-4 py-3 text-left text-xs font-bold text-slate-400 uppercase tracking-wider">Fecha</th>
                  <th className="px-4 py-3 text-right text-xs font-bold text-slate-400 uppercase tracking-wider">Neto</th>
                  <th className="px-4 py-3 text-right text-xs font-bold text-slate-400 uppercase tracking-wider">IVA</th>
                  <th className="px-4 py-3 text-right text-xs font-bold text-slate-400 uppercase tracking-wider">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-700/50">
                {facturas.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-12 text-center text-slate-500">
                      Sin compras sincronizadas para este período
                    </td>
                  </tr>
                ) : (
                  facturas.map((f, i) => (
                    <tr key={i} className="hover:bg-slate-700/30 transition-colors">
                      <td className="px-4 py-3 text-white max-w-[220px] truncate" title={f.razonSocial}>{f.razonSocial || '—'}</td>
                      <td className="px-4 py-3 text-slate-400 font-mono text-xs">{f.rutEmisor}</td>
                      <td className="px-4 py-3 text-slate-400">
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-xs bg-slate-700 text-slate-300">
                          DTE {f.tipoDte}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-400">{f.folio}</td>
                      <td className="px-4 py-3 text-slate-300">
                        {f.fechaEmision ? new Date(f.fechaEmision).toLocaleDateString('es-CL') : '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-300">
                        {f.montoNeto != null ? CLP(f.montoNeto) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right text-cyan-400">
                        {f.iva != null ? CLP(f.iva) : '—'}
                      </td>
                      <td className="px-4 py-3 text-right font-bold text-white">{CLP(f.montoTotal)}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {facturas.length > 0 && (
                <tfoot className="bg-slate-900/70 border-t-2 border-slate-600">
                  <tr>
                    <td colSpan={5} className="px-4 py-3 text-sm font-bold text-slate-300">
                      Total — {facturas.length} documentos
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-slate-300">{CLP(totalNeto)}</td>
                    <td className="px-4 py-3 text-right font-bold text-cyan-400">{CLP(totalIva)}</td>
                    <td className="px-4 py-3 text-right font-bold text-white">{CLP(totalTotal)}</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
