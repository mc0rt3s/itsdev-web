'use client';

import { useState, useEffect, useCallback } from 'react';
import { useToast } from '@/components/Toast';
import ConfirmDialog from '@/components/ConfirmDialog';

interface Comunicacion {
    id: string;
    cliente: { id: string; razonSocial: string };
    usuario: { name: string; email: string };
    tipo: string;
    fecha: string;
    duracionMin: number | null;
    resumen: string;
    detalle: string | null;
    resultado: string | null;
    objetivo: string | null;
    proximoPaso: string | null;
    fechaProximaAccion: string | null;
    estadoSeguimiento: string | null;
}

interface Cliente {
    id: string;
    razonSocial: string;
}

interface InformePreview {
    cliente: { id: string; razonSocial: string; email?: string | null };
    monthLabel: string;
    totalInteracciones: number;
    totalMinutos: number;
    pendientes: number;
    items: Array<{
        id: string;
        fecha: string;
        tipo: string;
        resumen: string;
        duracionMin: number | null;
        estadoSeguimiento: string | null;
        objetivo?: string | null;
        proximoPaso?: string | null;
    }>;
}

export default function ComunicacionesPage() {
    const toast = useToast();
    const [comunicaciones, setComunicaciones] = useState<Comunicacion[]>([]);
    const [clientes, setClientes] = useState<Cliente[]>([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [selectedComunicacion, setSelectedComunicacion] = useState<Comunicacion | null>(null);
    const [filtroCliente, setFiltroCliente] = useState<string>('');
    const [vistaTimeline, setVistaTimeline] = useState<'normal' | 'diaria'>('normal');
    const [fechaFiltro, setFechaFiltro] = useState<string>(new Date().toISOString().split('T')[0]);
    const [informeClienteId, setInformeClienteId] = useState<string>('');
    const [informeMes, setInformeMes] = useState<string>(new Date().toISOString().slice(0, 7));
    const [informeDestinatario, setInformeDestinatario] = useState<string>('');
    const [sendingInforme, setSendingInforme] = useState(false);
    const [loadingInforme, setLoadingInforme] = useState(false);
    const [previewInforme, setPreviewInforme] = useState<InformePreview | null>(null);
    const [previewPdfBlobUrl, setPreviewPdfBlobUrl] = useState<string>('');
    const [formData, setFormData] = useState({
        clienteId: '',
        tipo: 'email',
        fecha: new Date().toISOString().slice(0, 16), // YYYY-MM-DDTHH:mm
        duracionMin: 0,
        resumen: '',
        detalle: '',
        resultado: '',
        objetivo: '',
        proximoPaso: '',
        fechaProximaAccion: '',
        estadoSeguimiento: 'pendiente',
    });
    const [formError, setFormError] = useState('');
    const [saving, setSaving] = useState(false);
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

    // Filtrar comunicaciones
    const comunicacionesFiltradas = comunicaciones.filter(com => {
        // Filtro por cliente
        if (filtroCliente && com.cliente.id !== filtroCliente) return false;
        
        // Filtro por fecha en vista diaria
        if (vistaTimeline === 'diaria') {
            const comFecha = new Date(com.fecha).toISOString().split('T')[0];
            return comFecha === fechaFiltro;
        }
        
        return true;
    });

    // Agrupar comunicaciones por día para vista diaria
    const comunicacionesPorDia = () => {
        const grupos: Record<string, Comunicacion[]> = {};
        comunicacionesFiltradas.forEach(com => {
            const fechaCom = new Date(com.fecha);
            const fechaKey = fechaCom.toLocaleDateString('es-CL', { 
                weekday: 'long', 
                year: 'numeric', 
                month: 'long', 
                day: 'numeric' 
            });
            if (!grupos[fechaKey]) grupos[fechaKey] = [];
            grupos[fechaKey].push(com);
        });
        return grupos;
    };

    const fetchData = useCallback(async () => {
        try {
            const url = filtroCliente 
                ? `/api/comunicaciones?clienteId=${filtroCliente}`
                : '/api/comunicaciones';
            
            const [comsRes, clientesRes] = await Promise.all([
                fetch(url),
                fetch('/api/clientes')
            ]);

            if (comsRes.ok) {
                const data = await comsRes.json();
                setComunicaciones(data);
            }
            if (clientesRes.ok) setClientes(await clientesRes.json());
        } catch (error) {
            console.error('Error fetching data:', error);
        } finally {
            setLoading(false);
        }
    }, [filtroCliente]);

    useEffect(() => {
        // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch inicial en mount
        fetchData();
    }, [fetchData]);

    useEffect(() => {
        return () => {
            if (previewPdfBlobUrl) {
                URL.revokeObjectURL(previewPdfBlobUrl);
            }
        };
    }, [previewPdfBlobUrl]);

    const openModal = (comunicacion?: Comunicacion) => {
        if (comunicacion) {
            setSelectedComunicacion(comunicacion);
            setFormData({
                clienteId: comunicacion.cliente.id || '',
                tipo: comunicacion.tipo,
                fecha: new Date(comunicacion.fecha).toISOString().slice(0, 16),
                resumen: comunicacion.resumen,
                detalle: comunicacion.detalle || '',
                resultado: comunicacion.resultado || '',
                duracionMin: comunicacion.duracionMin || 0,
                objetivo: comunicacion.objetivo || '',
                proximoPaso: comunicacion.proximoPaso || '',
                fechaProximaAccion: comunicacion.fechaProximaAccion ? new Date(comunicacion.fechaProximaAccion).toISOString().slice(0, 16) : '',
                estadoSeguimiento: comunicacion.estadoSeguimiento || 'pendiente',
            });
        } else {
            setSelectedComunicacion(null);
            setFormData({
                clienteId: '',
                tipo: 'email',
                fecha: new Date().toISOString().slice(0, 16),
                duracionMin: 0,
                resumen: '',
                detalle: '',
                resultado: '',
                objetivo: '',
                proximoPaso: '',
                fechaProximaAccion: '',
                estadoSeguimiento: 'pendiente',
            });
        }
        setFormError('');
        setShowModal(true);
    };

    const closeModal = () => {
        setShowModal(false);
        setSelectedComunicacion(null);
        setFormError('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        setFormError('');

        try {
            const url = selectedComunicacion 
                ? `/api/comunicaciones/${selectedComunicacion.id}`
                : '/api/comunicaciones';
            const method = selectedComunicacion ? 'PATCH' : 'POST';

            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            });

            if (res.ok) {
                toast.success(selectedComunicacion ? 'Comunicación actualizada' : 'Comunicación registrada');
                closeModal();
                fetchData();
            } else {
                const error = await res.json();
                setFormError(error.error || 'Error al guardar');
                toast.error(error.error || 'Error al guardar');
            }
        } catch (error) {
            console.error('Error:', error);
            setFormError('Error al guardar');
            toast.error('Error al guardar');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        setConfirmDialog({
            isOpen: true,
            title: 'Eliminar Comunicación',
            message: '¿Estás seguro de que deseas eliminar este registro? Esta acción no se puede deshacer.',
            type: 'danger',
            onConfirm: async () => {
                setConfirmDialog({ ...confirmDialog, isOpen: false });
                try {
                    const res = await fetch(`/api/comunicaciones/${id}`, { method: 'DELETE' });
                    if (res.ok) {
                        toast.success('Comunicación eliminada');
                        fetchData();
                    } else {
                        const error = await res.json();
                        toast.error(error.error || 'Error al eliminar');
                    }
                } catch (error) {
                    console.error('Error:', error);
                    toast.error('Error al eliminar');
                }
            }
        });
    };

    const enviarInformeMensual = async () => {
        if (!informeClienteId) {
            toast.error('Selecciona un cliente para enviar el informe');
            return;
        }
        setSendingInforme(true);
        try {
            const res = await fetch('/api/comunicaciones/informe-mensual', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    clienteId: informeClienteId,
                    month: informeMes,
                    destinatario: informeDestinatario || undefined
                })
            });
            const data = await res.json();
            if (!res.ok) {
                toast.error(data.error || 'Error al enviar informe');
                return;
            }
            toast.success(`Informe enviado a ${data.destinatario}`);
        } catch {
            toast.error('Error al enviar informe mensual');
        } finally {
            setSendingInforme(false);
        }
    };

    const cargarPreviewInforme = async () => {
        if (!informeClienteId) {
            toast.error('Selecciona un cliente para ver el informe');
            return;
        }
        setLoadingInforme(true);
        try {
            const resumenRes = await fetch(`/api/comunicaciones/informe-mensual?clienteId=${informeClienteId}&month=${informeMes}`, {
                cache: 'no-store'
            });
            const data = await resumenRes.json();
            if (!resumenRes.ok) {
                toast.error(data.error || 'Error al cargar vista previa');
                return;
            }

            const pdfRes = await fetch(
                `/api/comunicaciones/informe-mensual?clienteId=${informeClienteId}&month=${informeMes}&format=pdf&ts=${Date.now()}`,
                { cache: 'no-store' }
            );

            if (!pdfRes.ok) {
                let errorMessage = 'Error al cargar PDF del informe';
                const contentType = pdfRes.headers.get('content-type') || '';
                if (contentType.includes('application/json')) {
                    const errorData = await pdfRes.json();
                    errorMessage = errorData.error || errorMessage;
                }
                toast.error(errorMessage);
                return;
            }

            const pdfBlob = await pdfRes.blob();
            if (pdfBlob.type !== 'application/pdf') {
                toast.error('La vista previa no devolvió un PDF válido');
                return;
            }

            if (previewPdfBlobUrl) {
                URL.revokeObjectURL(previewPdfBlobUrl);
            }

            setPreviewInforme(data);
            setPreviewPdfBlobUrl(URL.createObjectURL(pdfBlob));
        } catch {
            toast.error('Error al cargar vista previa');
        } finally {
            setLoadingInforme(false);
        }
    };

    const abrirPdfInforme = () => {
        if (!previewPdfBlobUrl) {
            toast.error('Primero genera la vista previa del informe');
            return;
        }

        window.open(previewPdfBlobUrl, '_blank', 'noopener,noreferrer');
    };

    const descargarPdfInforme = () => {
        if (!previewPdfBlobUrl || !previewInforme) {
            toast.error('Primero genera la vista previa del informe');
            return;
        }

        const link = document.createElement('a');
        const clienteSlug = previewInforme.cliente.razonSocial.replace(/\s+/g, '-');
        const monthSlug = informeMes || new Date().toISOString().slice(0, 7);
        link.href = previewPdfBlobUrl;
        link.download = `Informe-Comunicaciones-${clienteSlug}-${monthSlug}.pdf`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const getTypeIcon = (type: string) => {
        switch (type) {
            case 'email':
                return (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                    </svg>
                );
            case 'telefono':
                return (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                    </svg>
                );
            case 'reunion':
                return (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                    </svg>
                );
            case 'whatsapp':
                return (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                    </svg>
                );
            default: // other
                return (
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                    </svg>
                );
        }
    };

    const getBgColor = (type: string) => {
        switch (type) {
            case 'email': return 'bg-blue-500/20 text-blue-400';
            case 'telefono': return 'bg-green-500/20 text-green-400';
            case 'reunion': return 'bg-purple-500/20 text-purple-400';
            case 'whatsapp': return 'bg-emerald-500/20 text-emerald-400';
            default: return 'bg-slate-500/20 text-slate-400';
        }
    }

    const totalInteracciones = comunicacionesFiltradas.length;
    const totalMinutos = comunicacionesFiltradas.reduce((sum, com) => sum + (com.duracionMin || 0), 0);
    const seguimientosPendientes = comunicacionesFiltradas.filter(
        (com) => com.estadoSeguimiento && com.estadoSeguimiento !== 'cerrado'
    ).length;

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold text-white">Comunicaciones</h1>
                    <p className="text-slate-400 mt-1">Historial de interacciones con clientes</p>
                </div>
                <button
                    onClick={() => openModal()}
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-violet-500 hover:from-cyan-400 hover:to-violet-400 text-white font-semibold rounded-xl shadow-lg shadow-cyan-500/25 hover:shadow-cyan-500/40 transition-all"
                >
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" />
                    </svg>
                    Registrar Comunicación
                </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-4">
                    <p className="text-xs text-slate-400 uppercase tracking-wide">Interacciones</p>
                    <p className="text-2xl text-white font-bold">{totalInteracciones}</p>
                </div>
                <div className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-4">
                    <p className="text-xs text-slate-400 uppercase tracking-wide">Minutos Registrados</p>
                    <p className="text-2xl text-cyan-400 font-bold">{totalMinutos}</p>
                </div>
                <div className="bg-slate-800/40 border border-slate-700/50 rounded-xl p-4">
                    <p className="text-xs text-slate-400 uppercase tracking-wide">Pendientes</p>
                    <p className="text-2xl text-amber-400 font-bold">{seguimientosPendientes}</p>
                </div>
            </div>

            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-4">
                <h2 className="text-lg font-semibold text-white mb-3">Informe Mensual al Cliente</h2>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                    <select
                        value={informeClienteId}
                        onChange={(e) => setInformeClienteId(e.target.value)}
                        className="px-3 py-2 bg-slate-900/50 border border-slate-600/50 rounded-lg text-white text-sm"
                    >
                        <option value="">Selecciona cliente</option>
                        {clientes.map((cliente) => (
                            <option key={cliente.id} value={cliente.id}>{cliente.razonSocial}</option>
                        ))}
                    </select>
                    <input
                        type="month"
                        value={informeMes}
                        onChange={(e) => setInformeMes(e.target.value)}
                        className="px-3 py-2 bg-slate-900/50 border border-slate-600/50 rounded-lg text-white text-sm"
                    />
                    <input
                        type="email"
                        value={informeDestinatario}
                        onChange={(e) => setInformeDestinatario(e.target.value)}
                        placeholder="Email destino (opcional)"
                        className="px-3 py-2 bg-slate-900/50 border border-slate-600/50 rounded-lg text-white text-sm placeholder:text-slate-500"
                    />
                    <div className="flex gap-2">
                        <button
                            onClick={cargarPreviewInforme}
                            disabled={loadingInforme}
                            className="px-4 py-2 rounded-lg border border-slate-600 bg-slate-900/50 text-white font-semibold disabled:opacity-60"
                        >
                            {loadingInforme ? 'Cargando...' : 'Ver Informe'}
                        </button>
                        <button
                            onClick={enviarInformeMensual}
                            disabled={sendingInforme}
                            className="px-4 py-2 rounded-lg bg-gradient-to-r from-cyan-500 to-violet-500 text-white font-semibold disabled:opacity-60"
                        >
                            {sendingInforme ? 'Enviando...' : 'Enviar Informe'}
                        </button>
                    </div>
                </div>
            </div>

            {previewInforme && (
                <div className="grid grid-cols-1 xl:grid-cols-[360px_minmax(0,1fr)] gap-4">
                    <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-4 space-y-3">
                        <div>
                            <h3 className="text-lg font-semibold text-white">Vista Previa</h3>
                            <p className="text-sm text-slate-400">{previewInforme.monthLabel}</p>
                        </div>
                        <div className="grid grid-cols-3 gap-3">
                            <div className="rounded-lg bg-slate-900/60 p-3">
                                <p className="text-[11px] uppercase tracking-wide text-slate-500">Interacciones</p>
                                <p className="text-xl font-bold text-white">{previewInforme.totalInteracciones}</p>
                            </div>
                            <div className="rounded-lg bg-slate-900/60 p-3">
                                <p className="text-[11px] uppercase tracking-wide text-slate-500">Minutos</p>
                                <p className="text-xl font-bold text-cyan-400">{previewInforme.totalMinutos}</p>
                            </div>
                            <div className="rounded-lg bg-slate-900/60 p-3">
                                <p className="text-[11px] uppercase tracking-wide text-slate-500">Pendientes</p>
                                <p className="text-xl font-bold text-amber-400">{previewInforme.pendientes}</p>
                            </div>
                        </div>
                        <div className="rounded-lg border border-slate-700/60 bg-slate-900/40 p-3">
                            <p className="text-sm text-slate-400">Cliente</p>
                            <p className="text-white font-semibold">{previewInforme.cliente.razonSocial}</p>
                            <p className="text-sm text-slate-400">{previewInforme.cliente.email || 'Sin email registrado'}</p>
                        </div>
                        <div className="space-y-2 max-h-[420px] overflow-auto pr-1">
                            {previewInforme.items.map((item) => (
                                <div key={item.id} className="rounded-lg border border-slate-700/60 bg-slate-900/40 p-3">
                                    <div className="flex items-center justify-between gap-3">
                                        <span className="text-sm font-medium text-white capitalize">{item.tipo}</span>
                                        <span className="text-xs text-slate-400">{new Date(item.fecha).toLocaleDateString('es-CL')}</span>
                                    </div>
                                    <p className="mt-2 text-sm text-slate-200">{item.resumen}</p>
                                    <div className="mt-2 flex flex-wrap gap-3 text-xs text-slate-400">
                                        <span>{item.duracionMin || 0} min</span>
                                        <span className="capitalize">{(item.estadoSeguimiento || 'pendiente').replace('_', ' ')}</span>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-6 min-h-[420px] flex flex-col justify-between">
                        <div className="space-y-4">
                            <div>
                                <h3 className="text-xl font-semibold text-white">PDF listo para revisión</h3>
                                <p className="text-sm text-slate-400 mt-1">
                                    La vista previa embebida se eliminó para evitar bloqueos de seguridad por CSP.
                                    Revisa el resumen aquí y abre el PDF en una pestaña nueva cuando lo necesites.
                                </p>
                            </div>
                            <div className="rounded-2xl border border-slate-700/60 bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 p-6">
                                <div className="flex items-start justify-between gap-4">
                                    <div>
                                        <p className="text-xs uppercase tracking-[0.24em] text-cyan-400">ITSDev</p>
                                        <h4 className="mt-2 text-2xl font-semibold text-white">Informe mensual de comunicaciones</h4>
                                        <p className="mt-2 text-sm text-slate-400">{previewInforme.cliente.razonSocial}</p>
                                        <p className="text-sm text-slate-500">{previewInforme.monthLabel}</p>
                                    </div>
                                    <div className="rounded-xl border border-slate-700/60 bg-slate-950/50 px-4 py-3 text-right">
                                        <p className="text-xs uppercase tracking-wide text-slate-500">Estado</p>
                                        <p className="mt-1 text-sm font-semibold text-emerald-400">Generado</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                        <div className="mt-6 flex flex-wrap gap-3">
                            <button
                                onClick={abrirPdfInforme}
                                className="px-4 py-2 rounded-lg bg-white text-slate-900 font-semibold hover:bg-slate-100 transition-colors"
                            >
                                Abrir PDF
                            </button>
                            <button
                                onClick={descargarPdfInforme}
                                className="px-4 py-2 rounded-lg border border-slate-600 bg-slate-900/50 text-white font-semibold hover:bg-slate-800/70 transition-colors"
                            >
                                Descargar PDF
                            </button>
                            <p className="self-center text-sm text-slate-500">
                                El envío por correo adjuntará este mismo archivo.
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* Filtros y Vista */}
            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-3">
                <div className="flex flex-wrap items-center gap-4">
                    <div className="flex items-center gap-2">
                        <label className="text-sm font-medium text-slate-300 whitespace-nowrap">Cliente:</label>
                        <select
                            value={filtroCliente}
                            onChange={(e) => setFiltroCliente(e.target.value)}
                            className="px-3 py-1.5 text-sm bg-slate-900/50 border border-slate-600/50 rounded-lg text-white focus:ring-2 focus:ring-cyan-500 outline-none min-w-[180px]"
                        >
                            <option value="">Todos los clientes</option>
                            {clientes.map(cliente => (
                                <option key={cliente.id} value={cliente.id}>{cliente.razonSocial}</option>
                            ))}
                        </select>
                    </div>
                    <div className="flex items-center gap-2">
                        <label className="text-sm font-medium text-slate-300 whitespace-nowrap">Vista:</label>
                        <div className="flex gap-1 bg-slate-900/50 rounded-lg p-0.5">
                            <button
                                onClick={() => setVistaTimeline('normal')}
                                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                                    vistaTimeline === 'normal'
                                        ? 'bg-cyan-500 text-white'
                                        : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                                }`}
                            >
                                Normal
                            </button>
                            <button
                                onClick={() => setVistaTimeline('diaria')}
                                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap ${
                                    vistaTimeline === 'diaria'
                                        ? 'bg-cyan-500 text-white'
                                        : 'text-slate-400 hover:text-white hover:bg-slate-800/50'
                                }`}
                            >
                                Diaria
                            </button>
                        </div>
                    </div>
                    {vistaTimeline === 'diaria' && (
                        <div className="flex items-center gap-2">
                            <label className="text-sm font-medium text-slate-300 whitespace-nowrap">Fecha:</label>
                            <input
                                type="date"
                                value={fechaFiltro}
                                onChange={(e) => setFechaFiltro(e.target.value)}
                                className="px-3 py-1.5 text-sm bg-slate-900/50 border border-slate-600/50 rounded-lg text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                            />
                        </div>
                    )}
                </div>
            </div>

            <div className="relative">
                <div className="absolute top-0 bottom-0 left-8 w-px bg-slate-700/50"></div>

                {loading ? (
                    <div className="flex items-center justify-center py-20 pl-16">
                        <svg className="animate-spin w-8 h-8 text-cyan-500" fill="none" viewBox="0 0 24 24">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                        </svg>
                    </div>
                ) : comunicacionesFiltradas.length === 0 ? (
                    <div className="pl-16 py-10 text-slate-400">
                        <p>{vistaTimeline === 'diaria' ? 'No hay comunicaciones para esta fecha.' : 'No hay comunicaciones registradas.'}</p>
                    </div>
                ) : (
                    <div className="space-y-8">
                        {vistaTimeline === 'diaria' ? (
                            // Vista agrupada por día
                            Object.entries(comunicacionesPorDia())
                                .map(([fecha, coms]) => (
                                    <div key={fecha} className="space-y-4">
                                        <div className="pl-16">
                                            <div className="bg-slate-800/30 border border-slate-700/30 rounded-lg px-4 py-2 inline-block">
                                                <h3 className="text-lg font-bold text-cyan-400 capitalize">{fecha}</h3>
                                            </div>
                                        </div>
                                        {coms.sort((a, b) => new Date(b.fecha).getTime() - new Date(a.fecha).getTime()).map((com) => renderComunicacion(com))}
                                    </div>
                                ))
                        ) : (
                            // Vista normal
                            comunicacionesFiltradas.map((com) => renderComunicacion(com))
                        )}
                    </div>
                )}
            </div>

            {/* Modal */}
            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={closeModal} />
                    <div className="relative bg-slate-800 border border-slate-700/50 rounded-2xl shadow-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
                        <div className="sticky top-0 bg-slate-800 border-b border-slate-700/50 px-6 py-4 flex items-center justify-between">
                            <h2 className="text-xl font-bold text-white">
                                {selectedComunicacion ? 'Editar Comunicación' : 'Registrar Comunicación'}
                            </h2>
                            <button onClick={closeModal} className="p-2 text-slate-400 hover:text-white hover:bg-slate-700/50 rounded-lg transition-all">
                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                </svg>
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-5">
                            {formError && (
                                <div className="bg-red-500/10 border border-red-500/50 text-red-400 px-4 py-3 rounded-xl text-sm">
                                    {formError}
                                </div>
                            )}

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">Cliente <span className="text-red-400">*</span></label>
                                <select
                                    value={formData.clienteId}
                                    onChange={(e) => setFormData({ ...formData, clienteId: e.target.value })}
                                    className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-600/50 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 transition-all"
                                    required
                                >
                                    <option value="">Selecciona un cliente</option>
                                    {clientes.map(cliente => (
                                        <option key={cliente.id} value={cliente.id}>{cliente.razonSocial}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">Tipo</label>
                                    <select
                                        value={formData.tipo}
                                        onChange={(e) => setFormData({ ...formData, tipo: e.target.value })}
                                        className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-600/50 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 transition-all"
                                    >
                                        <option value="email">Email</option>
                                        <option value="telefono">Teléfono</option>
                                        <option value="reunion">Reunión</option>
                                        <option value="whatsapp">WhatsApp</option>
                                        <option value="otro">Otro</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">Fecha</label>
                                    <input
                                        type="datetime-local"
                                        value={formData.fecha}
                                        onChange={(e) => setFormData({ ...formData, fecha: e.target.value })}
                                        className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-600/50 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 transition-all"
                                        required
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">Duración (min)</label>
                                    <input
                                        type="number"
                                        min={0}
                                        value={formData.duracionMin}
                                        onChange={(e) => setFormData({ ...formData, duracionMin: Number(e.target.value) || 0 })}
                                        className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-600/50 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 transition-all"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">Estado Seguimiento</label>
                                    <select
                                        value={formData.estadoSeguimiento}
                                        onChange={(e) => setFormData({ ...formData, estadoSeguimiento: e.target.value })}
                                        className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-600/50 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 transition-all"
                                    >
                                        <option value="pendiente">Pendiente</option>
                                        <option value="en_progreso">En Progreso</option>
                                        <option value="cerrado">Cerrado</option>
                                        <option value="bloqueado">Bloqueado</option>
                                    </select>
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">Resumen <span className="text-red-400">*</span></label>
                                <input
                                    type="text"
                                    value={formData.resumen}
                                    onChange={(e) => setFormData({ ...formData, resumen: e.target.value })}
                                    placeholder="Ej: Reunión de avance proyecto"
                                    className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-600/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 transition-all"
                                    required
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">Detalle</label>
                                <textarea
                                    value={formData.detalle}
                                    onChange={(e) => setFormData({ ...formData, detalle: e.target.value })}
                                    placeholder="Descripción detallada..."
                                    rows={3}
                                    className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-600/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 transition-all resize-none"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">Resultado / Acuerdos</label>
                                <input
                                    type="text"
                                    value={formData.resultado}
                                    onChange={(e) => setFormData({ ...formData, resultado: e.target.value })}
                                    placeholder="Ej: Cliente aprueba presupuesto"
                                    className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-600/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 transition-all"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-slate-300 mb-2">Objetivo</label>
                                <input
                                    type="text"
                                    value={formData.objetivo}
                                    onChange={(e) => setFormData({ ...formData, objetivo: e.target.value })}
                                    placeholder="Ej: validar avance y definir próximos hitos"
                                    className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-600/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 transition-all"
                                />
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">Próximo Paso</label>
                                    <input
                                        type="text"
                                        value={formData.proximoPaso}
                                        onChange={(e) => setFormData({ ...formData, proximoPaso: e.target.value })}
                                        placeholder="Ej: enviar propuesta técnica"
                                        className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-600/50 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 transition-all"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-slate-300 mb-2">Fecha Próxima Acción</label>
                                    <input
                                        type="datetime-local"
                                        value={formData.fechaProximaAccion}
                                        onChange={(e) => setFormData({ ...formData, fechaProximaAccion: e.target.value })}
                                        className="w-full px-4 py-2.5 bg-slate-900/50 border border-slate-600/50 rounded-xl text-white focus:outline-none focus:ring-2 focus:ring-cyan-500/50 focus:border-cyan-500/50 transition-all"
                                    />
                                </div>
                            </div>

                            <div className="flex gap-3 pt-4">
                                <button type="button" onClick={closeModal} className="flex-1 px-4 py-2.5 bg-slate-700/50 hover:bg-slate-700 text-white font-medium rounded-xl transition-all">Cancelar</button>
                                <button type="submit" disabled={saving} className="flex-1 px-4 py-2.5 bg-gradient-to-r from-cyan-500 to-violet-500 hover:from-cyan-400 hover:to-violet-400 text-white font-semibold rounded-xl shadow-lg shadow-cyan-500/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2">
                                    {saving ? 'Guardando...' : selectedComunicacion ? 'Actualizar' : 'Registrar'}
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

    function renderComunicacion(com: Comunicacion) {
        return (
            <div key={com.id} className="relative pl-16">
                <div className={`absolute left-4 top-2 -ml-2.5 w-9 h-9 rounded-full border-4 border-slate-900 flex items-center justify-center ${getBgColor(com.tipo)}`}>
                    {getTypeIcon(com.tipo)}
                </div>
                <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-xl p-5 hover:border-slate-600/50 transition-all">
                    <div className="flex justify-between items-start mb-2">
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="font-bold text-white text-lg">{com.cliente.razonSocial}</h3>
                                <span className="text-xs px-2 py-0.5 rounded bg-slate-700 text-slate-300 capitalize">{com.tipo}</span>
                            </div>
                            <span className="text-sm text-cyan-400 font-medium">{com.resumen}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-500">{new Date(com.fecha).toLocaleString('es-CL')}</span>
                            <button 
                                onClick={() => openModal(com)} 
                                className="text-slate-500 hover:text-cyan-400 transition-colors"
                                title="Editar"
                            >
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                                </svg>
                            </button>
                            <button onClick={() => handleDelete(com.id)} className="text-slate-500 hover:text-red-400 transition-colors" title="Eliminar">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                                </svg>
                            </button>
                        </div>
                    </div>
                    {com.detalle && <p className="text-slate-300 text-sm mb-3 bg-slate-900/30 p-3 rounded-lg">{com.detalle}</p>}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs mb-3">
                        <span className="text-slate-400">Duración: <span className="text-slate-200">{com.duracionMin || 0} min</span></span>
                        <span className="text-slate-400">Seguimiento: <span className="text-slate-200 capitalize">{(com.estadoSeguimiento || 'pendiente').replace('_', ' ')}</span></span>
                        {com.objetivo && <span className="text-slate-400 md:col-span-2">Objetivo: <span className="text-slate-200">{com.objetivo}</span></span>}
                        {com.proximoPaso && <span className="text-slate-400 md:col-span-2">Próximo paso: <span className="text-slate-200">{com.proximoPaso}</span></span>}
                        {com.fechaProximaAccion && <span className="text-slate-400 md:col-span-2">Próxima acción: <span className="text-slate-200">{new Date(com.fechaProximaAccion).toLocaleString('es-CL')}</span></span>}
                    </div>
                    <div className="flex justify-between items-center text-xs border-t border-slate-700/50 pt-3 mt-3">
                        <span className="text-slate-500">Registrado por <span className="text-slate-400">{com.usuario.name}</span></span>
                        {com.resultado && (
                            <span className="text-emerald-400">Resultado: {com.resultado}</span>
                        )}
                    </div>
                </div>
            </div>
        );
    }
}
