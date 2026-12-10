'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts';
import FinanzasFacturas from '@/components/admin/FinanzasFacturas';
import FinanzasGastos from '@/components/admin/FinanzasGastos';
import FinanzasComprasSii from '@/components/admin/FinanzasComprasSii';

type Tab = 'dashboard' | 'facturas' | 'gastos' | 'compras-sii';

interface CompraTop {
  razonSocial: string;
  rutEmisor: string;
  tipoDte: number;
  folio: string;
  montoNeto: number | null;
  iva: number | null;
  montoTotal: number;
}

interface DashData {
  mes: string;
  año: number;
  ingresos: number;
  gastosManual: number;
  comprasSii: number;
  creditoSii: number;
  balance: number;
  pendiente: number;
  ingresosPrev: number;
  gastosManualPrev: number;
  comprasSiiPrev: number;
  balancePrev: number;
  gastosPorCategoria: { name: string; value: number }[];
  comprasSiiTop: CompraTop[];
  trend: { mes: string; ingresos: number; gastosManual: number; comprasSii: number }[];
}

const CLP = (n: number) =>
  new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(n);

const UFFormat = (n: number) =>
  new Intl.NumberFormat('es-CL', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(n);

const pct = (current: number, prev: number) => {
  if (prev === 0) return current > 0 ? '+100%' : '0%';
  const change = ((current - prev) / Math.abs(prev)) * 100;
  return `${change >= 0 ? '+' : ''}${change.toFixed(1)}%`;
};

const PIE_COLORS = ['#06b6d4', '#8b5cf6', '#f59e0b', '#10b981', '#ef4444', '#ec4899', '#6366f1'];

const currentMonthStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
};

// ── IVA Card ────────────────────────────────────────────────────────────────

function IvaCard({ periodo, onSync }: { periodo: string; onSync?: () => void }) {
  const [iva, setIva] = useState<{
    periodo: string; vencimiento: string; debito: number; credito: number; saldo: number; proyeccionProximo: number | null;
  } | null>(null);
  const [ivaError, setIvaError] = useState(false);
  const [sincronizando, setSincronizando] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    setIvaError(false);
    setIva(null);
    const r = await fetch(`/api/finanzas/iva?mes=${periodo}`);
    if (!r.ok) throw new Error('iva');
    setIva(await r.json());
  }, [periodo]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- re-fetch when period changes
    cargar().catch(() => setIvaError(true));
  }, [cargar]);

  const sincronizar = async () => {
    setSincronizando(true);
    setSyncMsg(null);
    try {
      const r = await fetch(`/api/finanzas/rcv-sync?mes=${periodo}`, { method: 'POST' });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || 'Error al sincronizar');
      setSyncMsg(`${d.total} compras sincronizadas`);
      await cargar();
      onSync?.();
    } catch (e) {
      setSyncMsg(e instanceof Error ? e.message : 'Error al sincronizar');
    } finally {
      setSincronizando(false);
    }
  };

  if (ivaError) {
    return (
      <div className="bg-slate-800/50 border border-red-500/30 rounded-2xl p-6 text-sm text-red-300">
        No se pudo cargar el IVA del período. Recarga para intentar de nuevo.
      </div>
    );
  }
  if (!iva) {
    return (
      <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-6 text-sm text-slate-400">
        Cargando IVA…
      </div>
    );
  }

  const aPagar = iva.saldo > 0;
  return (
    <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-base font-bold text-white">IVA {iva.periodo}</h2>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400">Vence {iva.vencimiento}</span>
          <button
            onClick={sincronizar}
            disabled={sincronizando}
            className="text-xs px-3 py-1.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/20 disabled:opacity-50 transition-colors"
          >
            {sincronizando ? 'Sincronizando…' : 'Sync compras SII'}
          </button>
        </div>
      </div>
      {syncMsg && <p className="text-xs text-slate-400 mb-3">{syncMsg}</p>}
      <div className="grid grid-cols-3 gap-4">
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">Débito (ventas)</p>
          <p className="text-xl font-bold text-emerald-400">{CLP(iva.debito)}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">Crédito (compras SII)</p>
          <p className="text-xl font-bold text-cyan-400">{CLP(iva.credito)}</p>
        </div>
        <div>
          <p className="text-xs text-slate-400 uppercase tracking-wider mb-1">
            {aPagar ? 'A pagar al SII' : 'Remanente a favor'}
          </p>
          <p className={`text-xl font-bold ${aPagar ? 'text-rose-400' : 'text-emerald-400'}`}>
            {CLP(Math.abs(iva.saldo))}
          </p>
        </div>
      </div>
      {iva.proyeccionProximo !== null && (
        <p className="text-xs text-slate-500 mt-3">
          Proyección próximo: {iva.proyeccionProximo > 0 ? 'a pagar' : 'remanente'} ~{CLP(Math.abs(iva.proyeccionProximo))} (promedio 3 meses)
        </p>
      )}
    </div>
  );
}

// ── Dashboard Tab ────────────────────────────────────────────────────────────

function DashboardTab({ setTab }: { setTab: (t: Tab) => void }) {
  const [month, setMonth] = useState(currentMonthStr());
  const [data, setData] = useState<DashData | null>(null);
  const [uf, setUf] = useState<{ valor: number } | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async (m: string) => {
    setLoading(true);
    const [dashRes, ufRes] = await Promise.all([
      fetch(`/api/finanzas/dashboard?month=${m}`),
      fetch('/api/finanzas/uf'),
    ]);
    if (dashRes.ok) setData(await dashRes.json());
    if (ufRes.ok) setUf(await ufRes.json());
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on month change
    fetchData(month);
  }, [month, fetchData]);

  const kpis = data ? [
    {
      label: 'Ingresos',
      value: data.ingresos,
      prev: data.ingresosPrev,
      sub: data.pendiente > 0 ? `Por cobrar: ${CLP(data.pendiente)}` : null,
      color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/20', positive: true,
    },
    {
      label: 'Compras SII',
      value: data.comprasSii,
      prev: data.comprasSiiPrev,
      sub: data.creditoSii > 0 ? `Crédito IVA: ${CLP(data.creditoSii)}` : null,
      color: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/20', positive: false,
    },
    {
      label: 'Gastos manuales',
      value: data.gastosManual,
      prev: data.gastosManualPrev,
      sub: null,
      color: 'text-rose-400', bg: 'bg-rose-500/10', border: 'border-rose-500/20', positive: false,
    },
    {
      label: 'Balance',
      value: data.balance,
      prev: data.balancePrev,
      sub: null,
      color: data.balance >= 0 ? 'text-emerald-400' : 'text-rose-400',
      bg: data.balance >= 0 ? 'bg-emerald-500/10' : 'bg-rose-500/10',
      border: data.balance >= 0 ? 'border-emerald-500/20' : 'border-rose-500/20',
      positive: true,
    },
  ] : [];

  return (
    <div className="space-y-6">
      {/* Period + UF */}
      <div className="flex items-center gap-4 flex-wrap">
        {uf && (
          <div>
            <p className="text-xs text-slate-500">UF hoy</p>
            <p className="text-lg font-bold text-cyan-400">$ {UFFormat(uf.valor)}</p>
          </div>
        )}
        <input
          type="month"
          value={month}
          onChange={e => setMonth(e.target.value)}
          className="px-4 py-2 bg-slate-800/50 border border-slate-700/50 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/50"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-slate-400">Cargando datos…</div>
      ) : data && (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {kpis.map(kpi => (
              <div key={kpi.label} className={`${kpi.bg} border ${kpi.border} rounded-2xl p-5`}>
                <p className="text-slate-400 text-xs font-medium mb-1">{kpi.label}</p>
                <p className={`text-2xl font-bold ${kpi.color}`}>{CLP(kpi.value)}</p>
                {kpi.prev !== null && (
                  <p className="text-xs text-slate-500 mt-1">
                    vs. anterior:{' '}
                    <span className={
                      (kpi.value >= kpi.prev && kpi.positive) || (kpi.value <= kpi.prev && !kpi.positive)
                        ? 'text-emerald-400' : 'text-rose-400'
                    }>
                      {pct(kpi.value, kpi.prev)}
                    </span>
                  </p>
                )}
                {kpi.sub && <p className="text-xs text-slate-500 mt-0.5">{kpi.sub}</p>}
              </div>
            ))}
          </div>

          {/* IVA */}
          <IvaCard periodo={month} onSync={() => fetchData(month)} />

          {/* Top Compras SII */}
          {data.comprasSiiTop.length > 0 && (
            <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-bold text-white">Principales compras SII — {data.mes} {data.año}</h2>
                <button
                  onClick={() => setTab('compras-sii')}
                  className="text-xs text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  Ver todas →
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-slate-500 border-b border-slate-700/50">
                      <th className="text-left pb-2 pr-4">Proveedor</th>
                      <th className="text-left pb-2 pr-4">RUT</th>
                      <th className="text-right pb-2 pr-4">Neto</th>
                      <th className="text-right pb-2 pr-4">IVA</th>
                      <th className="text-right pb-2">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.comprasSiiTop.map((f, i) => (
                      <tr key={i} className="border-b border-slate-700/30 hover:bg-slate-700/20">
                        <td className="py-1.5 pr-4 text-white max-w-[200px] truncate" title={f.razonSocial}>
                          {f.razonSocial || '—'}
                        </td>
                        <td className="py-1.5 pr-4 text-slate-400 font-mono">{f.rutEmisor}</td>
                        <td className="py-1.5 pr-4 text-right text-slate-300">
                          {f.montoNeto != null ? CLP(f.montoNeto) : '—'}
                        </td>
                        <td className="py-1.5 pr-4 text-right text-cyan-400">
                          {f.iva != null ? CLP(f.iva) : '—'}
                        </td>
                        <td className="py-1.5 text-right font-bold text-white">{CLP(f.montoTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 bg-slate-800/50 border border-slate-700/50 rounded-2xl p-6">
              <h2 className="text-base font-bold text-white mb-4">Tendencia 6 meses</h2>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={data.trend} margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="mes" tick={{ fill: '#94a3b8', fontSize: 12 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#94a3b8', fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={v => `$${(v / 1000000).toFixed(1)}M`} />
                  <Tooltip
                    contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 12 }}
                    labelStyle={{ color: '#fff' }}
                    formatter={v => [CLP(Number(v) || 0)]}
                  />
                  <Legend wrapperStyle={{ color: '#94a3b8', fontSize: 12 }} />
                  <Bar dataKey="ingresos" name="Ingresos" fill="#10b981" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="comprasSii" name="Compras SII" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="gastosManual" name="Gastos manuales" fill="#ef4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="bg-slate-800/50 border border-slate-700/50 rounded-2xl p-6">
              <h2 className="text-base font-bold text-white mb-4">Gastos manuales por categoría</h2>
              {data.gastosPorCategoria.length === 0 ? (
                <p className="text-slate-500 text-sm text-center py-8">Sin gastos en este período</p>
              ) : (
                <>
                  <ResponsiveContainer width="100%" height={160}>
                    <PieChart>
                      <Pie data={data.gastosPorCategoria} cx="50%" cy="50%" innerRadius={40} outerRadius={70} dataKey="value">
                        {data.gastosPorCategoria.map((_, i) => (
                          <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        contentStyle={{ background: '#1e293b', border: '1px solid #334155', borderRadius: 8 }}
                        formatter={v => [CLP(Number(v) || 0)]}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="space-y-1 mt-2">
                    {data.gastosPorCategoria.map((cat, i) => (
                      <div key={cat.name} className="flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2">
                          <span className="w-2 h-2 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                          <span className="text-slate-400">{cat.name}</span>
                        </div>
                        <span className="text-white font-medium">{CLP(cat.value)}</span>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function FinanzasPage() {
  const [tab, setTab] = useState<Tab>('dashboard');

  const tabs: { id: Tab; label: string }[] = [
    { id: 'dashboard', label: 'Resumen' },
    { id: 'facturas', label: 'Facturas' },
    { id: 'gastos', label: 'Gastos' },
    { id: 'compras-sii', label: 'Compras SII' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-bold text-white">Finanzas</h1>
      </div>

      <div className="flex gap-1 border-b border-slate-700/50">
        {tabs.map(t => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-6 py-3 font-medium text-sm transition-all ${
              tab === t.id
                ? 'text-cyan-400 border-b-2 border-cyan-400'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'dashboard' && <DashboardTab setTab={setTab} />}
      {tab === 'facturas' && (
        <Suspense fallback={<div className="text-slate-400 py-10 text-center">Cargando…</div>}>
          <FinanzasFacturas />
        </Suspense>
      )}
      {tab === 'gastos' && <FinanzasGastos />}
      {tab === 'compras-sii' && <FinanzasComprasSii />}
    </div>
  );
}
