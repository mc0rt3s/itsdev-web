'use client';

import { useState, useEffect } from 'react';
import Image from 'next/image';
import { useToast } from '@/components/Toast';
import ConfirmDialog from '@/components/ConfirmDialog';
import GastosCharts from '@/components/admin/GastosCharts';

interface Gasto {
    id: string;
    monto: number;
    motivo: string;
    categoria: string;
    fecha: string;
    proveedor: string | null;
    comprobante: string | null;
    notas: string | null;
    iva?: number | null;
    moneda?: string | null;
    montoOriginal?: number | null;
    tipoCambio?: number | null;
    tipoDocumento?: string | null;
    createdAt: string;
    updatedAt: string;
}

const categorias = [
    { value: 'servicios', label: 'Servicios' },
    { value: 'insumos', label: 'Insumos' },
    { value: 'software', label: 'Software' },
    { value: 'hardware', label: 'Hardware' },
    { value: 'marketing', label: 'Marketing' },
    { value: 'otros', label: 'Otros' },
];

interface DashboardMetrics {
    totalMesActual: number;
    totalMesAnterior: number;
    variacionPorcentual: number;
    totalGeneral: number;
    totalRegistros: number;
    promedioMensual: number;
    porCategoria: Array<{ categoria: string; total: number; cantidad: number }>;
    porProveedor: Array<{ proveedor: string; total: number; cantidad: number }>;
    tendenciaMensual: Array<{ mes: string; total: number; cantidad: number }>;
}

export default function FinanzasGastos() {
    const toast = useToast();
    const [gastos, setGastos] = useState<Gasto[]>([]);
    const [loading, setLoading] = useState(true);
    const [loadingMetrics, setLoadingMetrics] = useState(true);
    const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
    const [proveedores, setProveedores] = useState<string[]>([]);
    const [showModal, setShowModal] = useState(false);
    const [viewingGasto, setViewingGasto] = useState<Gasto | null>(null);
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [confirmDialog, setConfirmDialog] = useState<{
        isOpen: boolean;
        title: string;
        message: string;
        onConfirm: () => void;
        type?: 'danger' | 'warning' | 'info';
    }>({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: () => {},
        type: 'info'
    });

    const [formData, setFormData] = useState({
        monto: '',
        iva: '',
        moneda: 'CLP' as 'CLP' | 'USD' | 'UF',
        montoOriginal: '',
        tipoCambio: '',
        tipoDocumento: 'otro' as 'factura' | 'boleta' | 'silvestre' | 'suscripcion' | 'otro',
        motivo: '',
        categoria: 'otros',
        fecha: new Date().toISOString().split('T')[0],
        proveedor: '',
        notas: '',
        comprobante: null as string | null,
    });

    const [comprobanteFile, setComprobanteFile] = useState<File | null>(null);
    const [comprobantePreview, setComprobantePreview] = useState<string | null>(null);


    const fetchProveedores = async () => {
        try {
            const res = await fetch('/api/gastos/proveedores');
            if (res.ok) {
                const data = await res.json();
                setProveedores(Array.isArray(data) ? data : []);
            }
        } catch {
            setProveedores([]);
        }
    };

    const fetchData = async () => {
        try {
            const res = await fetch('/api/gastos');
            if (res.ok) {
                const data = await res.json();
                setGastos(data);
            }
        } catch (error) {
            console.error('Error:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchMetrics = async () => {
        try {
            const res = await fetch('/api/gastos/dashboard');
            if (res.ok) {
                const data = await res.json();
                setMetrics(data);
            }
        } catch (error) {
            console.error('Error al cargar métricas:', error);
        } finally {
            setLoadingMetrics(false);
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setComprobanteFile(file);
            // Crear preview para imágenes
            if (file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onloadend = () => {
                    setComprobantePreview(reader.result as string);
                };
                reader.readAsDataURL(file);
            } else {
                setComprobantePreview(null);
            }
        }
    };

    const uploadComprobante = async (): Promise<string | null> => {
        if (!comprobanteFile) return formData.comprobante;

        setUploading(true);
        try {
            const uploadFormData = new FormData();
            uploadFormData.append('file', comprobanteFile);

            const res = await fetch('/api/gastos/upload', {
                method: 'POST',
                body: uploadFormData,
            });

            if (res.ok) {
                const data = await res.json();
                return data.path;
            } else {
                const error = await res.json();
                throw new Error(error.error || 'Error al subir comprobante');
            }
        } catch (error: unknown) {
            toast.error(error instanceof Error ? error.message : 'Error al subir comprobante');
            return null;
        } finally {
            setUploading(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);

        try {
            // Subir comprobante si hay uno nuevo
            let comprobantePath = formData.comprobante;
            if (comprobanteFile) {
                const uploadedPath = await uploadComprobante();
                if (!uploadedPath) {
                    setSaving(false);
                    return;
                }
                comprobantePath = uploadedPath;
            }

            const payload = {
                monto: formData.moneda === 'CLP' ? parseFloat(formData.monto) : 0,
                iva: formData.tipoDocumento === 'factura' && formData.iva !== '' ? parseFloat(formData.iva) : null,
                moneda: formData.moneda,
                montoOriginal: formData.moneda === 'CLP' ? null : parseFloat(formData.montoOriginal),
                tipoCambio: formData.moneda === 'CLP' ? null : parseFloat(formData.tipoCambio),
                tipoDocumento: formData.tipoDocumento,
                motivo: formData.motivo,
                categoria: formData.categoria,
                fecha: formData.fecha,
                proveedor: formData.proveedor || null,
                notas: formData.notas || null,
                comprobante: comprobantePath,
            };

            if (viewingGasto) {
                // Actualizar
                const res = await fetch(`/api/gastos/${viewingGasto.id}`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        ...payload,
                        comprobanteAnterior: viewingGasto.comprobante,
                    }),
                });

                if (res.ok) {
                    toast.success('Gasto actualizado');
                    closeModal();
                    fetchData();
                    fetchMetrics();
                    fetchProveedores();
                } else {
                    const error = await res.json();
                    toast.error(error.error || 'Error al actualizar gasto');
                }
            } else {
                // Crear
                const res = await fetch('/api/gastos', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload),
                });

                if (res.ok) {
                    toast.success('Gasto registrado');
                    closeModal();
                    fetchData();
                    fetchMetrics();
                    fetchProveedores();
                } else {
                    const error = await res.json();
                    toast.error(error.error || 'Error al registrar gasto');
                }
            }
        } catch {
            toast.error('Error al guardar gasto');
        } finally {
            setSaving(false);
        }
    };

    const openNewModal = () => {
        setFormData({
            monto: '',
            iva: '',
            moneda: 'CLP' as 'CLP' | 'USD' | 'UF',
            montoOriginal: '',
            tipoCambio: '',
            tipoDocumento: 'otro' as 'factura' | 'boleta' | 'silvestre' | 'suscripcion' | 'otro',
            motivo: '',
            categoria: 'otros',
            fecha: new Date().toISOString().split('T')[0],
            proveedor: '',
            notas: '',
            comprobante: null,
        });
        setComprobanteFile(null);
        setComprobantePreview(null);
        setViewingGasto(null);
        setShowModal(true);
    };

    const openDetailModal = (gasto: Gasto) => {
        setViewingGasto(gasto);
        setFormData({
            monto: gasto.monto.toString(),
            iva: gasto.iva != null ? gasto.iva.toString() : '',
            moneda: (gasto.moneda ?? 'CLP') as 'CLP' | 'USD' | 'UF',
            montoOriginal: gasto.montoOriginal != null ? gasto.montoOriginal.toString() : '',
            tipoCambio: gasto.tipoCambio != null ? gasto.tipoCambio.toString() : '',
            tipoDocumento: (gasto.tipoDocumento ?? 'otro') as 'factura' | 'boleta' | 'silvestre' | 'suscripcion' | 'otro',
            motivo: gasto.motivo,
            categoria: gasto.categoria,
            fecha: new Date(gasto.fecha).toISOString().split('T')[0],
            proveedor: gasto.proveedor || '',
            notas: gasto.notas || '',
            comprobante: gasto.comprobante,
        });
        setComprobanteFile(null);
        setComprobantePreview(gasto.comprobante || null);
        setShowModal(true);
    };

    const closeModal = () => {
        setShowModal(false);
        setViewingGasto(null);
        setComprobanteFile(null);
        setComprobantePreview(null);
    };

    const handleDelete = (id: string) => {
        setConfirmDialog({
            isOpen: true,
            title: 'Eliminar Gasto',
            message: '¿Estás seguro de que deseas eliminar este gasto? Esta acción no se puede deshacer.',
            type: 'danger',
            onConfirm: async () => {
                setConfirmDialog({ ...confirmDialog, isOpen: false });
                try {
                    const res = await fetch(`/api/gastos/${id}`, { method: 'DELETE' });
                    if (res.ok) {
                        toast.success('Gasto eliminado');
                        fetchData();
                        fetchMetrics();
                        fetchProveedores();
                    } else {
                        const error = await res.json();
                        toast.error(error.error || 'Error al eliminar gasto');
                    }
                } catch {
                    toast.error('Error al eliminar gasto');
                }
            }
        });
    };

    const formatPrice = (price: number) => {
        return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' }).format(price);
    };

    const getCategoriaLabel = (categoria: string) => {
        return categorias.find(c => c.value === categoria)?.label || categoria;
    };

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch inicial en mount, no hay estado externo que sincronizar
        fetchData();
        fetchMetrics();
        fetchProveedores();
    }, []);

    if (loading || loadingMetrics) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="text-slate-400">Cargando...</div>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold text-white">Gastos</h1>
                    <p className="text-slate-400 mt-1">Registro de gastos y pagos a proveedores</p>
                </div>
                <button
                    onClick={openNewModal}
                    className="bg-gradient-to-r from-cyan-500 to-violet-500 text-white font-bold px-6 py-3 rounded-xl hover:shadow-lg hover:shadow-cyan-500/25 transition-all"
                >
                    + Nuevo Gasto
                </button>
            </div>

            {/* Dashboard de Métricas */}
            {metrics && (
                <>
                    {/* Tarjetas de Resumen */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div className="bg-gradient-to-br from-red-500/10 to-red-600/10 backdrop-blur-sm border border-red-500/30 rounded-xl p-6">
                            <p className="text-slate-400 text-sm mb-1">Gastos Mes Actual</p>
                            <p className="text-2xl font-bold text-white mt-2">{formatPrice(metrics.totalMesActual)}</p>
                            {metrics.variacionPorcentual !== 0 && (
                                <p className={`text-xs mt-2 ${metrics.variacionPorcentual > 0 ? 'text-red-400' : 'text-emerald-400'}`}>
                                    {metrics.variacionPorcentual > 0 ? '↑' : '↓'} {Math.abs(metrics.variacionPorcentual).toFixed(1)}% vs mes anterior
                                </p>
                            )}
                        </div>
                        <div className="bg-gradient-to-br from-slate-500/10 to-slate-600/10 backdrop-blur-sm border border-slate-500/30 rounded-xl p-6">
                            <p className="text-slate-400 text-sm mb-1">Total General</p>
                            <p className="text-2xl font-bold text-white mt-2">{formatPrice(metrics.totalGeneral)}</p>
                            <p className="text-xs text-slate-400 mt-2">{metrics.totalRegistros} registros</p>
                        </div>
                        <div className="bg-gradient-to-br from-cyan-500/10 to-cyan-600/10 backdrop-blur-sm border border-cyan-500/30 rounded-xl p-6">
                            <p className="text-slate-400 text-sm mb-1">Promedio Mensual</p>
                            <p className="text-2xl font-bold text-white mt-2">{formatPrice(metrics.promedioMensual)}</p>
                            <p className="text-xs text-slate-400 mt-2">Últimos 6 meses</p>
                        </div>
                        <div className="bg-gradient-to-br from-violet-500/10 to-violet-600/10 backdrop-blur-sm border border-violet-500/30 rounded-xl p-6">
                            <p className="text-slate-400 text-sm mb-1">Mes Anterior</p>
                            <p className="text-2xl font-bold text-white mt-2">{formatPrice(metrics.totalMesAnterior)}</p>
                            <p className="text-xs text-slate-400 mt-2">Comparación</p>
                        </div>
                    </div>

                    {/* Gráficos */}
                    <GastosCharts
                        porCategoria={metrics.porCategoria}
                        porProveedor={metrics.porProveedor}
                        tendenciaMensual={metrics.tendenciaMensual}
                    />
                </>
            )}

            {/* Lista de gastos */}
            <div className="bg-slate-800 rounded-xl border border-slate-700/50 overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead className="bg-slate-900/50">
                            <tr>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-400 uppercase">Fecha</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-400 uppercase">Motivo</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-400 uppercase">Categoría</th>
                                <th className="px-6 py-3 text-left text-xs font-bold text-slate-400 uppercase">Proveedor</th>
                                <th className="px-6 py-3 text-right text-xs font-bold text-slate-400 uppercase">Monto</th>
                                <th className="px-6 py-3 text-center text-xs font-bold text-slate-400 uppercase">Comprobante</th>
                                <th className="px-6 py-3 text-center text-xs font-bold text-slate-400 uppercase">Acciones</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-700/50">
                            {gastos.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-6 py-12 text-center text-slate-400">
                                        No hay gastos registrados
                                    </td>
                                </tr>
                            ) : (
                                gastos.map((gasto) => (
                                    <tr key={gasto.id} className="hover:bg-slate-700/30 transition-colors">
                                        <td className="px-6 py-4 text-sm text-slate-300">
                                            {new Date(gasto.fecha).toLocaleDateString('es-CL')}
                                        </td>
                                        <td className="px-6 py-4 text-sm text-white font-medium">{gasto.motivo}</td>
                                        <td className="px-6 py-4">
                                            <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-cyan-500/20 text-cyan-300">
                                                {getCategoriaLabel(gasto.categoria)}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-sm text-slate-300">{gasto.proveedor || '-'}</td>
                                        <td className="px-6 py-4 text-sm text-right font-bold text-white">
                                            {formatPrice(gasto.monto)}
                                        </td>
                                        <td className="px-6 py-4 text-center">
                                            {gasto.comprobante ? (
                                                <a
                                                    href={`/api/uploads/comprobantes/${gasto.comprobante.replace('/uploads/comprobantes/', '')}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-cyan-400 hover:text-cyan-300"
                                                >
                                                    <svg className="w-5 h-5 inline" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
                                                    </svg>
                                                </a>
                                            ) : (
                                                <span className="text-slate-500">-</span>
                                            )}
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex justify-center gap-2">
                                                <button
                                                    onClick={() => openDetailModal(gasto)}
                                                    className="text-cyan-400 hover:text-cyan-300"
                                                >
                                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                                    </svg>
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(gasto.id)}
                                                    className="text-red-400 hover:text-red-300"
                                                >
                                                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                                    </svg>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modal */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
                    <div className="bg-slate-800 rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
                        <div className="p-6 border-b border-slate-700/50 flex justify-between items-center sticky top-0 bg-slate-800 z-10">
                            <h2 className="text-xl font-bold text-white">
                                {viewingGasto ? 'Editar Gasto' : 'Nuevo Gasto'}
                            </h2>
                            <button onClick={closeModal} className="text-slate-400 hover:text-white">
                                <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-8 space-y-6">
                            <div className="grid grid-cols-2 gap-6">
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">Tipo de documento *</label>
                                    <select
                                        value={formData.tipoDocumento}
                                        onChange={(e) => setFormData({ ...formData, tipoDocumento: e.target.value as typeof formData.tipoDocumento, iva: e.target.value === 'factura' ? formData.iva : '' })}
                                        className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                    >
                                        <option value="otro">Otro</option>
                                        <option value="factura">Factura (con IVA)</option>
                                        <option value="boleta">Boleta</option>
                                        <option value="silvestre">Boleta silvestre</option>
                                        <option value="suscripcion">Suscripción</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">Moneda</label>
                                    <select
                                        value={formData.moneda}
                                        onChange={(e) => setFormData({ ...formData, moneda: e.target.value as 'CLP' | 'USD' | 'UF' })}
                                        className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                    >
                                        <option value="CLP">CLP</option>
                                        <option value="USD">USD</option>
                                        <option value="UF">UF</option>
                                    </select>
                                </div>
                                {formData.moneda === 'CLP' ? (
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-2">Monto (CLP) *</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            required
                                            value={formData.monto}
                                            onChange={(e) => setFormData({ ...formData, monto: e.target.value })}
                                            className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                            placeholder="0.00"
                                        />
                                    </div>
                                ) : (
                                    <>
                                        <div>
                                            <label className="block text-sm font-medium text-slate-300 mb-2">Monto ({formData.moneda}) *</label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                required
                                                value={formData.montoOriginal}
                                                onChange={(e) => setFormData({ ...formData, montoOriginal: e.target.value })}
                                                className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                                placeholder="0.00"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-slate-300 mb-2">Tipo de cambio (CLP por {formData.moneda}) *</label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                required
                                                value={formData.tipoCambio}
                                                onChange={(e) => setFormData({ ...formData, tipoCambio: e.target.value })}
                                                className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                                placeholder="0.00"
                                            />
                                        </div>
                                    </>
                                )}
                                {formData.tipoDocumento === 'factura' && (
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-2">IVA crédito fiscal (opcional)</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min="0"
                                            value={formData.iva}
                                            onChange={(e) => setFormData({ ...formData, iva: e.target.value })}
                                            className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                            placeholder="0.00"
                                        />
                                    </div>
                                )}
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">Fecha *</label>
                                    <input
                                        type="date"
                                        required
                                        value={formData.fecha}
                                        onChange={(e) => setFormData({ ...formData, fecha: e.target.value })}
                                        className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">Motivo *</label>
                                <input
                                    type="text"
                                    required
                                    value={formData.motivo}
                                    onChange={(e) => setFormData({ ...formData, motivo: e.target.value })}
                                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                    placeholder="Descripción del gasto"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-6">
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">Categoría *</label>
                                    <select
                                        required
                                        value={formData.categoria}
                                        onChange={(e) => setFormData({ ...formData, categoria: e.target.value })}
                                        className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                    >
                                        {categorias.map((cat) => (
                                            <option key={cat.value} value={cat.value}>
                                                {cat.label}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">Proveedor</label>
                                    <input
                                        type="text"
                                        list="proveedores-list"
                                        value={formData.proveedor}
                                        onChange={(e) => setFormData({ ...formData, proveedor: e.target.value })}
                                        className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                        placeholder="Nombre del proveedor (o elegir de la lista)"
                                        autoComplete="off"
                                    />
                                    <datalist id="proveedores-list">
                                        {proveedores.map((p) => (
                                            <option key={p} value={p} />
                                        ))}
                                    </datalist>
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">Comprobante</label>
                                <input
                                    type="file"
                                    accept="image/*,.pdf"
                                    onChange={handleFileChange}
                                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-cyan-500 outline-none file:mr-4 file:py-2 file:px-4 file:rounded-lg file:border-0 file:text-sm file:font-semibold file:bg-cyan-500 file:text-white hover:file:bg-cyan-600"
                                />
                                {comprobantePreview && (
                                    <div className="mt-4">
                                        {comprobantePreview.startsWith('data:') ? (
                                            <Image
                                                src={comprobantePreview}
                                                alt="Preview"
                                                width={800}
                                                height={300}
                                                unoptimized
                                                className="max-w-full h-48 w-auto object-contain rounded-lg border border-slate-600"
                                            />
                                        ) : comprobantePreview.startsWith('/uploads/comprobantes/') ? (
                                            <div>
                                                <a 
                                                    href={`/api/uploads/comprobantes/${comprobantePreview.replace('/uploads/comprobantes/', '')}`} 
                                                    target="_blank" 
                                                    rel="noopener noreferrer" 
                                                    className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-2"
                                                >
                                                    Ver comprobante actual
                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                                                    </svg>
                                                </a>
                                            </div>
                                        ) : null}
                                    </div>
                                )}
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">Notas</label>
                                <textarea
                                    value={formData.notas}
                                    onChange={(e) => setFormData({ ...formData, notas: e.target.value })}
                                    rows={3}
                                    className="w-full bg-slate-900 border border-slate-600 rounded-lg px-4 py-2 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                    placeholder="Notas adicionales"
                                />
                            </div>

                            <div className="flex gap-4 pt-4">
                                <button type="button" onClick={closeModal} className="flex-1 bg-slate-700 hover:bg-slate-600 text-white py-3 rounded-xl transition-colors">
                                    Cancelar
                                </button>
                                <button type="submit" disabled={saving || uploading} className="flex-1 bg-gradient-to-r from-cyan-500 to-violet-500 text-white font-bold py-3 rounded-xl hover:shadow-lg hover:shadow-cyan-500/25 transition-all disabled:opacity-50">
                                    {saving || uploading ? 'Guardando...' : viewingGasto ? 'Actualizar' : 'Registrar Gasto'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Confirm Dialog */}
            <ConfirmDialog
                isOpen={confirmDialog.isOpen}
                title={confirmDialog.title}
                message={confirmDialog.message}
                type={confirmDialog.type}
                onConfirm={confirmDialog.onConfirm}
                onCancel={() => setConfirmDialog({ ...confirmDialog, isOpen: false })}
            />
        </div>
    );
}
