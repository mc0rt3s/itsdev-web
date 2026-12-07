'use client';

import { useState, useEffect, useCallback } from 'react';
import { useSearchParams, useRouter, usePathname } from 'next/navigation';
import { useToast } from '@/components/Toast';
import ConfirmDialog from '@/components/ConfirmDialog';
import { siguienteFolio } from '@/lib/facturas-utils';

interface Factura {
    id: string;
    numero: string;
    numeroSII?: string | null;
    dteProveedor?: string | null;
    dteTipo?: number | null;
    dteTrackId?: string | null;
    dteEstado?: string | null;
    dteAmbiente?: string | null;
    dteUltimaRespuesta?: string | null;
    dteEmitidaAt?: string | null;
    cliente: { razonSocial: string };
    clienteId: string;
    fechaEmision: string;
    fechaVenc: string;
    estado: string;
    formaPago: 'CONTADO' | 'CREDITO' | 'SIN_COSTO';
    subtotal: number;
    impuesto: number;
    total: number;
    items: ItemFactura[];
    cotizacion?: { numero: string } | null;
    notas?: string | null;
    ordenCompra?: string | null;
}

interface ItemFactura {
    id?: string;
    descripcion: string;
    cantidad: number;
    precioUnit: number;
    total?: number;
    servicioId?: string | null;
}

interface Cliente {
    id: string;
    razonSocial: string;
}

interface DashboardData {
    flujoCaja: {
        totalEmitido: number;
        totalPagado: number;
        totalPendiente: number;
        totalVencido: number;
        totalCancelado: number;
    };
    porEstado: Record<string, number>;
    topClientes: Array<{ nombre: string; total: number; cantidad: number }>;
    topServicios: Array<{ nombre: string; categoria: string; total: number; cantidad: number }>;
    flujoMensual: Array<{ mes: string; emitido: number; pagado: number }>;
    periodo: string;
}

function RegistrarPagoForm({ factura, onRegistrado }: { factura: Factura; onRegistrado: (f: Factura) => void }) {
    const toast = useToast();
    const [monto, setMonto] = useState('');
    const [fecha, setFecha] = useState(formatChileDateForInput(new Date()));
    const [metodo, setMetodo] = useState('transferencia');
    const [referencia, setReferencia] = useState('');
    const [saving, setSaving] = useState(false);

    const guardar = async () => {
        setSaving(true);
        try {
            const res = await fetch(`/api/facturas/${factura.id}/pagos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ monto: Number(monto), fecha, metodo, referencia: referencia || null }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data.error || `Error ${res.status}`);
            toast.success(data.pagadaCompleta ? 'Pago registrado. Factura pagada.' : 'Pago parcial registrado');
            setMonto('');
            setReferencia('');
            const detalle = await fetch(`/api/facturas/${factura.id}`);
            if (detalle.ok) onRegistrado(await detalle.json());
        } catch (error: unknown) {
            toast.error(error instanceof Error ? error.message : 'Error al registrar pago');
        } finally {
            setSaving(false);
        }
    };

    return (
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
            <p className="text-xs uppercase font-bold tracking-wide text-emerald-400">Registrar pago</p>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-5 gap-3 text-sm">
                <input type="number" min="0" step="any" placeholder="Monto" value={monto} onChange={e => setMonto(e.target.value)} className="bg-slate-900 border border-slate-600 rounded-lg p-2 text-white" />
                <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className="bg-slate-900 border border-slate-600 rounded-lg p-2 text-white" />
                <select value={metodo} onChange={e => setMetodo(e.target.value)} className="bg-slate-900 border border-slate-600 rounded-lg p-2 text-white">
                    <option value="transferencia">Transferencia</option>
                    <option value="tarjeta">Tarjeta</option>
                    <option value="efectivo">Efectivo</option>
                    <option value="cheque">Cheque</option>
                </select>
                <input type="text" placeholder="Referencia" value={referencia} onChange={e => setReferencia(e.target.value)} className="bg-slate-900 border border-slate-600 rounded-lg p-2 text-white" />
                <button onClick={guardar} disabled={saving || !monto} className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 rounded-lg p-2 text-white font-medium">
                    {saving ? 'Guardando...' : 'Registrar'}
                </button>
            </div>
        </div>
    );
}

function formatChileDateForInput(date: Date) {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'America/Santiago',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date);
}

export default function FinanzasFacturas() {
    const toast = useToast();
    const searchParams = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const [activeTab, setActiveTab] = useState<'dashboard' | 'lista'>('dashboard');
    const [facturas, setFacturas] = useState<Factura[]>([]);
    const [clientes, setClientes] = useState<Cliente[]>([]);
    const [loading, setLoading] = useState(true);
    const [dashboardData, setDashboardData] = useState<DashboardData | null>(null);
    const [dashboardLoading, setDashboardLoading] = useState(true);
    const [periodo, setPeriodo] = useState<'mes' | 'trimestre' | 'año' | 'todos'>('año');
    const [showModal, setShowModal] = useState(false);
    const [viewingFactura, setViewingFactura] = useState<Factura | null>(null);
    const [formData, setFormData] = useState({
        clienteId: '',
        numero: '',
        numeroSII: '',
        fechaEmision: formatChileDateForInput(new Date()),
        fechaVenc: formatChileDateForInput(new Date()),
        estado: 'emitida',
        formaPago: 'CONTADO' as 'CONTADO' | 'CREDITO' | 'SIN_COSTO',
        items: [{ descripcion: '', cantidad: 1, precioUnit: 0 }],
        notas: '',
        ordenCompra: '',
    });
    const [updatingEstado, setUpdatingEstado] = useState(false);
    const [tempEstado, setTempEstado] = useState<string | null>(null);
    const [tempNumeroSII, setTempNumeroSII] = useState<string | null>(null);
    const [tempOrdenCompra, setTempOrdenCompra] = useState<string | null>(null);
    const [savingOrdenCompra, setSavingOrdenCompra] = useState(false);
    const [tempFechaEmision, setTempFechaEmision] = useState<string | null>(null);
    const [tempFechaVenc, setTempFechaVenc] = useState<string | null>(null);
    const [tempItems, setTempItems] = useState<ItemFactura[]>([]);
    const [savingNumeroSII, setSavingNumeroSII] = useState(false);
    const [savingFechas, setSavingFechas] = useState(false);
    const [savingItems, setSavingItems] = useState(false);
    const [updatingEstados, setUpdatingEstados] = useState<Record<string, boolean>>({});
    const [saving, setSaving] = useState(false);
    const [sendingEmail, setSendingEmail] = useState(false);
    const [emittingBaseApi, setEmittingBaseApi] = useState(false);
    const [confirmDialog, setConfirmDialog] = useState<{
        isOpen: boolean;
        title: string;
        message: string;
        onConfirm: () => void;
        onCancel?: () => void;
        type?: 'danger' | 'warning' | 'info';
    }>({
        isOpen: false,
        title: '',
        message: '',
        onConfirm: () => {},
        onCancel: undefined,
        type: 'info'
    });
    const facturaIdFromQuery = searchParams.get('facturaId');


    useEffect(() => {
        const openFacturaFromQuery = async () => {
            if (!facturaIdFromQuery || facturas.length === 0 || showModal) return;

            const facturaEnLista = facturas.find((factura) => factura.id === facturaIdFromQuery);

            if (facturaEnLista) {
                const facturaRes = await fetch(`/api/facturas/${facturaIdFromQuery}`);
                if (facturaRes.ok) {
                    setViewingFactura(await facturaRes.json());
                    setActiveTab('lista');
                    setShowModal(true);
                }
            }
        };

        openFacturaFromQuery();
    }, [facturaIdFromQuery, facturas, showModal]);

    const fetchData = async () => {
        try {
            const [facturasRes, clientesRes] = await Promise.all([
                fetch('/api/facturas'),
                fetch('/api/clientes')
            ]);
            if (facturasRes.ok) setFacturas(await facturasRes.json());
            if (clientesRes.ok) setClientes(await clientesRes.json());
        } catch (error) {
            console.error('Error:', error);
        } finally {
            setLoading(false);
        }
    };

    const fetchDashboard = useCallback(async () => {
        setDashboardLoading(true);
        try {
            const res = await fetch(`/api/facturas/dashboard?periodo=${periodo}`);
            if (res.ok) {
                const data = await res.json();
                setDashboardData(data);
            }
        } catch (error) {
            console.error('Error:', error);
        } finally {
            setDashboardLoading(false);
        }
    }, [periodo]);

    useEffect(() => {
        if (activeTab === 'dashboard') {
            fetchDashboard();
        }
    }, [activeTab, fetchDashboard]);

    const openNewModal = () => {
        setViewingFactura(null);
        setFormData({
            clienteId: '',
            numero: siguienteFolio(facturas, new Date().getFullYear()),
            numeroSII: '',
            fechaEmision: formatChileDateForInput(new Date()),
            fechaVenc: formatChileDateForInput(new Date()),
            estado: 'emitida',
            formaPago: 'CONTADO',
            items: [{ descripcion: '', cantidad: 1, precioUnit: 0 }],
            notas: '',
            ordenCompra: '',
        });
        setShowModal(true);
    };

    const openDetailModal = (factura: Factura) => {
        setViewingFactura(factura);
        setTempNumeroSII(null);
        setTempOrdenCompra(null);
        setTempEstado(null);
        setTempFechaEmision(null);
        setTempFechaVenc(null);
        setTempItems(factura.items.map((item) => ({ ...item })));
        setShowModal(true);
    };

    const closeModal = () => {
        // Quitar facturaId de la URL: si queda, el effect de facturaIdFromQuery reabre el modal
        // cada vez que fetchData() refresca la lista.
        if (searchParams.get('facturaId')) {
            router.replace(pathname);
        }
        setShowModal(false);
        setViewingFactura(null);
        setTempEstado(null);
        setTempNumeroSII(null);
        setTempOrdenCompra(null);
        setTempFechaEmision(null);
        setTempFechaVenc(null);
        setTempItems([]);
    };

    const addItem = () => {
        setFormData({
            ...formData,
            items: [...formData.items, { descripcion: '', cantidad: 1, precioUnit: 0 }]
        });
    };

    const updateItem = (index: number, field: keyof ItemFactura, value: string | number) => {
        const newItems = [...formData.items];
        newItems[index] = { ...newItems[index], [field]: value };
        setFormData({ ...formData, items: newItems });
    };

    const removeItem = (index: number) => {
        if (formData.items.length === 1) return;
        const newItems = formData.items.filter((_, i) => i !== index);
        setFormData({ ...formData, items: newItems });
    };

    const calculateSubtotal = (items: ItemFactura[]) => {
        return items.reduce((sum, item) => sum + (item.cantidad * item.precioUnit), 0);
    };

    // Todas las facturas son afectas a IVA (19%).
    const calculateIVA = (subtotal: number) => {
        return Math.round(subtotal * 0.19);
    };

    const getEstadoOptions = (estadoActual: string) => {
        if (estadoActual === 'pagada') {
            return [
                { value: 'pagada', label: 'Pagada' },
                { value: 'cancelada', label: 'Cancelada' },
            ];
        }

        return [
            { value: 'emitida', label: 'Emitida' },
            { value: 'enviada', label: 'Enviada' },
            { value: 'pendiente', label: 'Pendiente' },
            { value: 'cancelada', label: 'Cancelada' },
            { value: 'vencida', label: 'Vencida' },
        ];
    };

    const isFacturaPagada = (factura?: Factura | null) => factura?.estado === 'pagada';
    const canEditFactura = (factura?: Factura | null) => !isFacturaPagada(factura);

    const updateTempItem = (index: number, field: keyof ItemFactura, value: string | number) => {
        setTempItems((prev) => {
            const next = [...prev];
            next[index] = { ...next[index], [field]: value };
            return next;
        });
    };

    const addTempItem = () => {
        setTempItems((prev) => [...prev, { descripcion: '', cantidad: 1, precioUnit: 0 }]);
    };

    const removeTempItem = (index: number) => {
        setTempItems((prev) => prev.length === 1 ? prev : prev.filter((_, i) => i !== index));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);

        try {
            const res = await fetch('/api/facturas', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(formData),
            });

            if (res.ok) {
                toast.success('Factura creada exitosamente');
                closeModal();
                fetchData();
            } else {
                const error = await res.json();
                toast.error(error.error || 'Error al crear factura');
            }
        } catch (error) {
            console.error(error);
        } finally {
            setSaving(false);
        }
    };

    const handleDownloadPDF = async (id: string) => {
        window.open(`/api/facturas/${id}/pdf`, '_blank');
    };

    const handleSendEmail = async (id: string) => {
        setConfirmDialog({
            isOpen: true,
            title: 'Enviar Factura',
            message: '¿Deseas enviar esta factura por email al cliente?',
            type: 'info',
            onConfirm: async () => {
                setConfirmDialog({ ...confirmDialog, isOpen: false });
                setSendingEmail(true);
                try {
                    const res = await fetch(`/api/facturas/${id}/enviar`, { method: 'POST' });
                    if (res.ok) {
                        toast.success('Factura enviada exitosamente');
                        fetchData();
                    } else {
                        const error = await res.json();
                        toast.error(error.error || 'Error al enviar factura');
                    }
                } catch {
                    toast.error('Error al enviar factura');
                } finally {
                    setSendingEmail(false);
                }
            }
        });
    };

    const handleUpdateEstado = async (id: string, nuevoEstado: string, facturaActual?: Factura) => {
        const estadoActual = facturaActual?.estado || viewingFactura?.estado;
        if (estadoActual === nuevoEstado) {
            if (facturaActual) {
                // Si es desde la tabla, no hay tempEstado
                return;
            }
            setTempEstado(null);
            return;
        }

        if (estadoActual === 'pagada' && !['pagada', 'cancelada'].includes(nuevoEstado)) {
            toast.error('Una factura pagada solo puede mantenerse pagada o pasar a cancelada.');
            return;
        }

        const message = estadoActual === 'pagada' && nuevoEstado === 'cancelada'
            ? 'Vas a cancelar una factura pagada. Luego debes emitir una nota de crédito para anularla formalmente. ¿Deseas continuar?'
            : `¿Deseas cambiar el estado de la factura a "${nuevoEstado}"?`;

        // Si es desde la tabla, usar el estado de la factura directamente
        if (facturaActual) {
            setConfirmDialog({
                isOpen: true,
                title: 'Cambiar Estado',
                message,
                type: nuevoEstado === 'cancelada' ? 'danger' : 'info',
                onConfirm: async () => {
                    setConfirmDialog({ ...confirmDialog, isOpen: false });
                    setUpdatingEstados(prev => ({ ...prev, [id]: true }));
                    try {
                        const res = await fetch(`/api/facturas/${id}`, {
                            method: 'PATCH',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ estado: nuevoEstado })
                        });
                        if (res.ok) {
                            toast.success(`Estado actualizado a "${nuevoEstado}"`);
                            fetchData();
                            if (activeTab === 'dashboard') fetchDashboard();
                        } else {
                            const error = await res.json();
                            toast.error(error.error || 'Error al actualizar estado');
                        }
                    } catch {
                        toast.error('Error al actualizar estado');
                    } finally {
                        setUpdatingEstados(prev => ({ ...prev, [id]: false }));
                    }
                },
                onCancel: () => {
                    setConfirmDialog({ ...confirmDialog, isOpen: false });
                }
            });
            return;
        }

        // Si es desde el modal
        setTempEstado(nuevoEstado);

        setConfirmDialog({
            isOpen: true,
            title: 'Cambiar Estado',
            message,
            type: nuevoEstado === 'cancelada' ? 'danger' : 'info',
            onConfirm: async () => {
                setConfirmDialog({ ...confirmDialog, isOpen: false });
                setUpdatingEstado(true);
                try {
                    const res = await fetch(`/api/facturas/${id}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ estado: nuevoEstado })
                    });
                    if (res.ok) {
                        // Refrescar la factura completa desde el servidor
                        const facturaRes = await fetch(`/api/facturas/${id}`);
                        if (facturaRes.ok) {
                            const facturaActualizada = await facturaRes.json();
                            setViewingFactura(facturaActualizada);
                        }
                        toast.success(`Estado actualizado a "${nuevoEstado}"`);
                        setTempEstado(null);
                        fetchData();
                        if (activeTab === 'dashboard') fetchDashboard();
                    } else {
                        const error = await res.json();
                        toast.error(error.error || 'Error al actualizar estado');
                        setTempEstado(null);
                    }
                } catch {
                    toast.error('Error al actualizar estado');
                    setTempEstado(null);
                } finally {
                    setUpdatingEstado(false);
                }
            },
            onCancel: () => {
                setConfirmDialog({ ...confirmDialog, isOpen: false });
                setTempEstado(null);
            }
        });
    };

    const handleUpdateNumeroSII = async (id: string, numeroSII: string) => {
        setSavingNumeroSII(true);
        try {
            const res = await fetch(`/api/facturas/${id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ numeroSII: numeroSII || null })
            });
            
            if (!res.ok) {
                const errorData = await res.json().catch(() => ({ error: 'Error desconocido' }));
                throw new Error(errorData.error || `Error ${res.status}: ${res.statusText}`);
            }

            const facturaActualizada = await res.json();
            setViewingFactura(facturaActualizada);
            setTempNumeroSII(null); // Limpiar el estado temporal después de guardar
            toast.success('Número SII actualizado');
            fetchData();
        } catch (error: unknown) {
            console.error('Error al actualizar número SII:', error);
            toast.error(error instanceof Error ? error.message : 'Error al actualizar número SII');
        } finally {
            setSavingNumeroSII(false);
        }
    };

    const handleSaveNumeroSII = () => {
        if (!viewingFactura) return;
        const nuevoValor = (tempNumeroSII !== null ? tempNumeroSII : viewingFactura.numeroSII || '').trim();
        const valorAnterior = viewingFactura.numeroSII || '';
        if (nuevoValor !== valorAnterior) {
            handleUpdateNumeroSII(viewingFactura.id, nuevoValor);
        }
    };

    const handleSaveOrdenCompra = async () => {
        if (!viewingFactura) return;
        const nuevoValor = (tempOrdenCompra !== null ? tempOrdenCompra : viewingFactura.ordenCompra || '').trim();
        const valorAnterior = viewingFactura.ordenCompra || '';
        if (nuevoValor === valorAnterior) return;

        setSavingOrdenCompra(true);
        try {
            const res = await fetch(`/api/facturas/${viewingFactura.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ordenCompra: nuevoValor || null })
            });
            if (!res.ok) {
                const err = await res.json().catch(() => ({ error: 'Error desconocido' }));
                throw new Error(err.error);
            }
            const facturaActualizada = await res.json();
            setViewingFactura(facturaActualizada);
            setTempOrdenCompra(null);
            toast.success('Orden de compra actualizada');
            fetchData();
        } catch (error: unknown) {
            toast.error(error instanceof Error ? error.message : 'Error al actualizar orden de compra');
        } finally {
            setSavingOrdenCompra(false);
        }
    };

    const handleSaveFechas = async () => {
        if (!viewingFactura) return;

        const fechaEmisionActual = viewingFactura.fechaEmision.slice(0, 10);
        const fechaVencActual = viewingFactura.fechaVenc.slice(0, 10);
        const nuevaFechaEmision = (tempFechaEmision ?? fechaEmisionActual).trim();
        const nuevaFechaVenc = (tempFechaVenc ?? fechaVencActual).trim();

        if (!nuevaFechaEmision || !nuevaFechaVenc) {
            toast.error('Debes indicar fecha de emisión y vencimiento');
            return;
        }

        if (nuevaFechaEmision === fechaEmisionActual && nuevaFechaVenc === fechaVencActual) {
            return;
        }

        setSavingFechas(true);
        try {
            const res = await fetch(`/api/facturas/${viewingFactura.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    fechaEmision: nuevaFechaEmision,
                    fechaVenc: nuevaFechaVenc,
                })
            });

            const payload = await res.json().catch(() => ({ error: 'Error al actualizar fechas' }));
            if (!res.ok) {
                toast.error(payload.error || 'Error al actualizar fechas');
                return;
            }

            setViewingFactura(payload);
            setTempFechaEmision(null);
            setTempFechaVenc(null);
            fetchData();
            toast.success('Fechas actualizadas');
        } catch {
            toast.error('Error al actualizar fechas');
        } finally {
            setSavingFechas(false);
        }
    };

    const handleSaveFormaPago = async (formaPago: 'CONTADO' | 'CREDITO' | 'SIN_COSTO') => {
        if (!viewingFactura || formaPago === viewingFactura.formaPago) return;

        try {
            const payload: { formaPago: 'CONTADO' | 'CREDITO' | 'SIN_COSTO'; fechaVenc?: string } = { formaPago };
            if (formaPago !== 'CREDITO') {
                const fechaEmisionActual = (tempFechaEmision ?? viewingFactura.fechaEmision.slice(0, 10)).trim();
                payload.fechaVenc = fechaEmisionActual;
            }

            const res = await fetch(`/api/facturas/${viewingFactura.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            const facturaActualizada = await res.json().catch(() => ({ error: 'Error al actualizar forma de pago' }));
            if (!res.ok) {
                toast.error(facturaActualizada.error || 'Error al actualizar forma de pago');
                return;
            }

            setViewingFactura(facturaActualizada);
            if (payload.fechaVenc) {
                setTempFechaVenc(null);
            }
            fetchData();
            toast.success('Forma de pago actualizada');
        } catch {
            toast.error('Error al actualizar forma de pago');
        }
    };

    const handleSaveItems = async () => {
        if (!viewingFactura) return;
        if (isFacturaPagada(viewingFactura)) {
            toast.error('Las facturas pagadas no permiten editar ítems');
            return;
        }

        const sanitizedItems = tempItems.map((item) => ({
            descripcion: item.descripcion.trim(),
            cantidad: Number(item.cantidad),
            precioUnit: Number(item.precioUnit),
            servicioId: item.servicioId ?? null,
        }));

        if (sanitizedItems.length === 0 || sanitizedItems.some((item) => !item.descripcion || item.cantidad <= 0 || item.precioUnit < 0 || Number.isNaN(item.cantidad) || Number.isNaN(item.precioUnit))) {
            toast.error('Revisa los ítems antes de guardar');
            return;
        }

        setSavingItems(true);
        try {
            const res = await fetch(`/api/facturas/${viewingFactura.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    items: sanitizedItems,
                }),
            });

            const payload = await res.json().catch(() => ({ error: 'Error al actualizar ítems' }));
            if (!res.ok) {
                toast.error(payload.error || 'Error al actualizar ítems');
                return;
            }

            setViewingFactura(payload);
            setTempItems(payload.items.map((item: ItemFactura) => ({ ...item })));
            fetchData();
            toast.success('Ítems actualizados');
        } catch {
            toast.error('Error al actualizar ítems');
        } finally {
            setSavingItems(false);
        }
    };

    const handleEmitirSii = async (factura: Factura) => {
        setConfirmDialog({
            isOpen: true,
            title: 'Emitir en SII',
            message: 'Esta acción emite la factura directamente en el SII y consume un folio. Es irreversible. ¿Deseas continuar?',
            type: 'warning',
            onConfirm: async () => {
                setConfirmDialog({ ...confirmDialog, isOpen: false });
                setEmittingBaseApi(true);
                try {
                    const res = await fetch(`/api/facturas/${factura.id}/emitir`, { method: 'POST' });
                    const payload = await res.json().catch(() => ({ error: 'No se pudo emitir en SII' }));

                    if (!res.ok) {
                        toast.error(payload.error || 'No se pudo emitir en SII');
                        return;
                    }

                    const facturaActualizada = payload.factura;
                    if (facturaActualizada) {
                        setViewingFactura(facturaActualizada);
                    } else {
                        const facturaRes = await fetch(`/api/facturas/${factura.id}`);
                        if (facturaRes.ok) {
                            setViewingFactura(await facturaRes.json());
                        }
                    }
                    fetchData();
                    if (activeTab === 'dashboard') fetchDashboard();
                    toast.success(`Factura emitida en SII${payload.folio ? ` · Folio ${payload.folio}` : ''}`);
                } catch {
                    toast.error('Error al emitir en SII');
                } finally {
                    setEmittingBaseApi(false);
                }
            },
            onCancel: () => {
                setConfirmDialog({ ...confirmDialog, isOpen: false });
            }
        });
    };

    const formatPrice = (price: number) => {
        return new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP' }).format(price);
    };

    useEffect(() => {
        fetchData();
    }, []);

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <div>
                    <h1 className="text-3xl font-bold text-white">Facturas</h1>
                    <p className="text-slate-400 mt-1">Gestión de cobros y pagos</p>
                </div>
                <button onClick={openNewModal} className="px-5 py-2.5 bg-gradient-to-r from-cyan-500 to-violet-500 text-white font-semibold rounded-xl hover:shadow-lg hover:shadow-cyan-500/25 transition-all flex items-center gap-2">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 6v6m0 0v6m0-6h6m-6 0H6" /></svg>
                    Nueva Factura
                </button>
            </div>

            {/* Tabs */}
            <div className="flex gap-2 border-b border-slate-700/50">
                <button
                    onClick={() => setActiveTab('dashboard')}
                    className={`px-6 py-3 font-medium transition-colors ${
                        activeTab === 'dashboard'
                            ? 'text-cyan-400 border-b-2 border-cyan-400'
                            : 'text-slate-400 hover:text-slate-300'
                    }`}
                >
                    Dashboard
                </button>
                <button
                    onClick={() => setActiveTab('lista')}
                    className={`px-6 py-3 font-medium transition-colors ${
                        activeTab === 'lista'
                            ? 'text-cyan-400 border-b-2 border-cyan-400'
                            : 'text-slate-400 hover:text-slate-300'
                    }`}
                >
                    Lista de Facturas
                </button>
            </div>

            {/* Dashboard Tab */}
            {activeTab === 'dashboard' && (
                <div className="space-y-6">
                    {/* Periodo selector */}
                    <div className="flex justify-end gap-2">
                        {(['todos', 'mes', 'trimestre', 'año'] as const).map(p => (
                            <button
                                key={p}
                                onClick={() => setPeriodo(p)}
                                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                                    periodo === p
                                        ? 'bg-cyan-500 text-white'
                                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                }`}
                            >
                                {p === 'todos' ? 'Todas' : p === 'mes' ? 'Este Mes' : p === 'trimestre' ? 'Este Trimestre' : 'Este Año'}
                            </button>
                        ))}
                    </div>

                    {dashboardLoading ? (
                        <div className="p-20 text-center text-slate-400">Cargando dashboard...</div>
                    ) : dashboardData ? (
                        <>
                            {/* Flujo de Caja */}
                            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
                                <div className="bg-gradient-to-br from-blue-500/20 to-blue-600/20 border border-blue-500/30 rounded-xl p-6">
                                    <p className="text-blue-400 text-sm font-medium mb-2">Total Emitido</p>
                                    <p className="text-2xl font-bold text-white">{formatPrice(dashboardData.flujoCaja.totalEmitido)}</p>
                                </div>
                                <div className="bg-gradient-to-br from-emerald-500/20 to-emerald-600/20 border border-emerald-500/30 rounded-xl p-6">
                                    <p className="text-emerald-400 text-sm font-medium mb-2">Total Pagado</p>
                                    <p className="text-2xl font-bold text-white">{formatPrice(dashboardData.flujoCaja.totalPagado)}</p>
                                </div>
                                <div className="bg-gradient-to-br from-amber-500/20 to-amber-600/20 border border-amber-500/30 rounded-xl p-6">
                                    <p className="text-amber-400 text-sm font-medium mb-2">Pendiente</p>
                                    <p className="text-2xl font-bold text-white">{formatPrice(dashboardData.flujoCaja.totalPendiente)}</p>
                                </div>
                                <div className="bg-gradient-to-br from-orange-500/20 to-orange-600/20 border border-orange-500/30 rounded-xl p-6">
                                    <p className="text-orange-400 text-sm font-medium mb-2">Vencido</p>
                                    <p className="text-2xl font-bold text-white">{formatPrice(dashboardData.flujoCaja.totalVencido)}</p>
                                </div>
                                <div className="bg-gradient-to-br from-red-500/20 to-red-600/20 border border-red-500/30 rounded-xl p-6">
                                    <p className="text-red-400 text-sm font-medium mb-2">Cancelado</p>
                                    <p className="text-2xl font-bold text-white">{formatPrice(dashboardData.flujoCaja.totalCancelado)}</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                                {/* Top Clientes */}
                                <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-2xl p-6">
                                    <h3 className="text-xl font-bold text-white mb-4">Top Clientes</h3>
                                    <div className="space-y-3">
                                        {dashboardData.topClientes.length === 0 ? (
                                            <p className="text-slate-400 text-center py-8">No hay datos disponibles</p>
                                        ) : (
                                            dashboardData.topClientes.map((cliente, idx) => (
                                                <div key={idx} className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-cyan-500 to-violet-500 flex items-center justify-center text-white font-bold text-sm">
                                                            {idx + 1}
                                                        </div>
                                                        <div>
                                                            <p className="text-white font-medium">{cliente.nombre}</p>
                                                            <p className="text-slate-400 text-xs">{cliente.cantidad} factura{cliente.cantidad !== 1 ? 's' : ''}</p>
                                                        </div>
                                                    </div>
                                                    <p className="text-emerald-400 font-bold">{formatPrice(cliente.total)}</p>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>

                                {/* Top Servicios */}
                                <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-2xl p-6">
                                    <h3 className="text-xl font-bold text-white mb-4">Servicios Más Rentables</h3>
                                    <div className="space-y-3">
                                        {dashboardData.topServicios.length === 0 ? (
                                            <p className="text-slate-400 text-center py-8">No hay datos disponibles</p>
                                        ) : (
                                            dashboardData.topServicios.map((servicio, idx) => (
                                                <div key={idx} className="flex items-center justify-between p-3 bg-slate-900/50 rounded-lg">
                                                    <div className="flex items-center gap-3">
                                                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-violet-500 to-purple-500 flex items-center justify-center text-white font-bold text-sm">
                                                            {idx + 1}
                                                        </div>
                                                        <div>
                                                            <p className="text-white font-medium">{servicio.nombre}</p>
                                                            <p className="text-slate-400 text-xs capitalize">{servicio.categoria}</p>
                                                        </div>
                                                    </div>
                                                    <div className="text-right">
                                                        <p className="text-emerald-400 font-bold">{formatPrice(servicio.total)}</p>
                                                        <p className="text-slate-400 text-xs">{servicio.cantidad} unidad{servicio.cantidad !== 1 ? 'es' : ''}</p>
                                                    </div>
                                                </div>
                                            ))
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Flujo Mensual */}
                            <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-2xl p-6">
                                <h3 className="text-xl font-bold text-white mb-6">Flujo Mensual (Últimos 6 Meses)</h3>
                                <div className="space-y-4">
                                    {dashboardData.flujoMensual.map((mes, idx) => {
                                        const maxEmitido = Math.max(...dashboardData.flujoMensual.map(m => m.emitido));
                                        const porcentajeEmitido = maxEmitido > 0 ? (mes.emitido / maxEmitido) * 100 : 0;
                                        const porcentajePagado = maxEmitido > 0 ? (mes.pagado / maxEmitido) * 100 : 0;
                                        
                                        return (
                                            <div key={idx} className="space-y-2">
                                                <div className="flex justify-between items-center">
                                                    <p className="text-slate-300 font-medium">{mes.mes}</p>
                                                    <div className="flex gap-4 text-sm">
                                                        <span className="text-blue-400">Emitido: {formatPrice(mes.emitido)}</span>
                                                        <span className="text-emerald-400">Pagado: {formatPrice(mes.pagado)}</span>
                                                    </div>
                                                </div>
                                                <div className="relative h-8 bg-slate-900 rounded-lg overflow-hidden">
                                                    <div
                                                        className="absolute left-0 top-0 h-full bg-gradient-to-r from-blue-500/60 to-blue-600/60 rounded-l-lg"
                                                        style={{ width: `${porcentajeEmitido}%` }}
                                                    />
                                                    <div
                                                        className="absolute left-0 top-0 h-full bg-gradient-to-r from-emerald-500/80 to-emerald-600/80 rounded-l-lg"
                                                        style={{ width: `${porcentajePagado}%` }}
                                                    />
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="p-20 text-center text-slate-400">No hay datos disponibles</div>
                    )}
                </div>
            )}

            {/* Lista Tab */}
            {activeTab === 'lista' && (

                <div className="bg-slate-800/50 backdrop-blur-sm border border-slate-700/50 rounded-2xl overflow-hidden">
                {loading ? (
                    <div className="p-20 text-center text-slate-400">Cargando...</div>
                ) : facturas.length === 0 ? (
                    <div className="p-20 text-center text-slate-400">No hay facturas registradas.</div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="border-b border-slate-700/50 text-left">
                                    <th className="p-4 text-slate-300">Folio / SII</th>
                                    <th className="p-4 text-slate-300">Cliente</th>
                                    <th className="p-4 text-slate-300">Emisión</th>
                                    <th className="p-4 text-slate-300">Vencimiento</th>
                                    <th className="p-4 text-slate-300">Total</th>
                                    <th className="p-4 text-slate-300">Estado</th>
                                    <th className="p-4 text-slate-300 text-right">Acciones</th>
                                </tr>
                            </thead>
                            <tbody>
                                {facturas.map(f => (
                                    <tr key={f.id} className="border-b border-slate-700/20 hover:bg-slate-700/20 transition-colors">
                                        <td className="p-4">
                                            <div className="flex flex-col gap-1">
                                                <span className="font-mono text-cyan-400">{f.numero}</span>
                                                {f.numeroSII && (
                                                    <span className="text-xs text-slate-400 font-mono">SII: {f.numeroSII}</span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="p-4 text-white font-medium">{f.cliente.razonSocial}</td>
                                        <td className="p-4 text-slate-400">{new Date(f.fechaEmision).toLocaleDateString('es-CL', { timeZone: 'America/Santiago' })}</td>
                                        <td className="p-4 text-slate-400">{new Date(f.fechaVenc).toLocaleDateString('es-CL', { timeZone: 'America/Santiago' })}</td>
                                        <td className="p-4 text-white font-bold">{formatPrice(f.total)}</td>
                                        <td className="p-4">
                                            <select
                                                value={f.estado}
                                                onChange={(e) => handleUpdateEstado(f.id, e.target.value, f)}
                                                disabled={updatingEstados[f.id]}
                                                className="bg-slate-900 border border-slate-600 rounded-lg px-2 py-1 text-xs text-white focus:ring-1 focus:ring-cyan-500 outline-none disabled:opacity-50 disabled:cursor-not-allowed min-w-[120px]"
                                            >
                                                {getEstadoOptions(f.estado).map((option) => (
                                                    <option key={option.value} value={option.value}>{option.label}</option>
                                                ))}
                                            </select>
                                        </td>
                                        <td className="p-4 text-right">
                                            <button onClick={() => openDetailModal(f)} className="text-slate-400 hover:text-white transition-colors">
                                                Ver Detalle
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
                </div>
            )}

            {showModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={closeModal} />
                    <div className="relative bg-slate-800 border border-slate-700/50 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-y-auto flex flex-col">
                        <div className="p-6 border-b border-slate-700/50 flex justify-between items-center sticky top-0 bg-slate-800 z-10">
                            <h2 className="text-xl font-bold text-white">
                                {viewingFactura ? `Factura ${viewingFactura.numero}` : 'Nueva Factura'}
                            </h2>
                            <button onClick={closeModal} className="text-slate-400 hover:text-white"><svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg></button>
                        </div>

                        {viewingFactura ? (
                            <div className="p-8 space-y-8">
                                <div className="flex justify-between">
                                    <div>
                                        <p className="text-slate-400 text-sm">Cliente</p>
                                        <p className="text-white text-xl font-bold">{viewingFactura.cliente.razonSocial}</p>
                                        {viewingFactura.cotizacion?.numero && (
                                            <p className="text-sm text-cyan-400 mt-1">Origen: cotización {viewingFactura.cotizacion.numero}</p>
                                        )}
                                    </div>
                                    <div className="text-right space-y-2">
                                        <div>
                                            <p className="text-slate-400 text-sm mb-2">Estado</p>
                                            <select
                                                value={tempEstado || viewingFactura.estado}
                                                onChange={(e) => {
                                                    const nuevoEstado = e.target.value;
                                                    handleUpdateEstado(viewingFactura.id, nuevoEstado, viewingFactura);
                                                }}
                                                disabled={updatingEstado}
                                                className="bg-slate-900 border border-slate-600 rounded-lg px-3 py-1.5 text-sm text-white focus:ring-2 focus:ring-cyan-500 outline-none disabled:opacity-50"
                                            >
                                                {getEstadoOptions(viewingFactura.estado).map((option) => (
                                                    <option key={option.value} value={option.value}>{option.label}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>
                                </div>

                                {viewingFactura.notas && (
                                    <div className="rounded-xl border border-slate-700/50 bg-slate-900/40 p-4">
                                        <p className="text-xs uppercase font-bold tracking-wide text-slate-500">Notas</p>
                                        <pre className="mt-2 whitespace-pre-wrap text-sm text-slate-300 font-sans">{viewingFactura.notas}</pre>
                                    </div>
                                )}

                                {!['pagada', 'cancelada'].includes(viewingFactura.estado) && (
                                    <RegistrarPagoForm factura={viewingFactura} onRegistrado={(f) => { setViewingFactura(f); fetchData(); }} />
                                )}

                                {isFacturaPagada(viewingFactura) && (
                                    <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
                                        La factura está marcada como pagada. Solo permitimos cambiar su estado a cancelada; cualquier anulación formal debe complementarse con una nota de crédito.
                                    </div>
                                )}

                                {(viewingFactura.dteProveedor || viewingFactura.dteUltimaRespuesta) && (
                                    <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
                                        <p className="text-xs uppercase font-bold tracking-wide text-cyan-400">Integración DTE</p>
                                        <div className="mt-2 grid grid-cols-1 md:grid-cols-4 gap-4 text-sm">
                                            <div>
                                                <p className="text-slate-500">Proveedor</p>
                                                <p className="text-white">{viewingFactura.dteProveedor || '-'}</p>
                                            </div>
                                            <div>
                                                <p className="text-slate-500">Ambiente</p>
                                                <p className="text-white">{viewingFactura.dteAmbiente || '-'}</p>
                                            </div>
                                            <div>
                                                <p className="text-slate-500">Track</p>
                                                <p className="text-white font-mono">{viewingFactura.dteTrackId || '-'}</p>
                                            </div>
                                            <div>
                                                <p className="text-slate-500">Estado DTE</p>
                                                <p className="text-white">{viewingFactura.dteEstado || '-'}</p>
                                            </div>
                                        </div>
                                        {viewingFactura.dteUltimaRespuesta && (
                                            <details className="mt-3">
                                                <summary className="cursor-pointer text-sm text-slate-300">Ver última respuesta</summary>
                                                <pre className="mt-2 whitespace-pre-wrap text-xs text-slate-400 bg-slate-950/50 rounded-lg p-3 overflow-auto">{viewingFactura.dteUltimaRespuesta}</pre>
                                            </details>
                                        )}
                                    </div>
                                )}

                                <div className="grid grid-cols-6 gap-6 p-4 bg-slate-900/50 rounded-xl border border-slate-700/50">
                                    <div>
                                        <label className="text-slate-500 text-xs uppercase font-bold">Fecha Emisión</label>
                                        <div className="mt-1 flex gap-1.5 items-center">
                                            <input
                                                type="date"
                                                value={tempFechaEmision ?? viewingFactura.fechaEmision.slice(0, 10)}
                                                onChange={(e) => setTempFechaEmision(e.target.value)}
                                                disabled={!canEditFactura(viewingFactura)}
                                                className="bg-slate-800 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:ring-1 focus:ring-cyan-500 outline-none"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="text-slate-500 text-xs uppercase font-bold">Fecha Vencimiento</label>
                                        <div className="mt-1 flex gap-1.5 items-center">
                                            <input
                                                type="date"
                                                value={tempFechaVenc ?? viewingFactura.fechaVenc.slice(0, 10)}
                                                onChange={(e) => setTempFechaVenc(e.target.value)}
                                                disabled={!canEditFactura(viewingFactura)}
                                                className="bg-slate-800 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:ring-1 focus:ring-cyan-500 outline-none"
                                            />
                                            <button
                                                type="button"
                                                onClick={handleSaveFechas}
                                                disabled={savingFechas || !canEditFactura(viewingFactura)}
                                                className="p-1 bg-slate-700 hover:bg-slate-600 disabled:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed text-slate-300 hover:text-white rounded transition-colors"
                                                title="Guardar fechas"
                                            >
                                                {savingFechas ? (
                                                    <svg className="w-3.5 h-3.5 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                                    </svg>
                                                ) : (
                                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                                    </svg>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="text-slate-500 text-xs uppercase font-bold">Forma de Pago</label>
                                        <div className="mt-1">
                                            <select
                                                value={viewingFactura.formaPago}
                                                onChange={(e) => handleSaveFormaPago(e.target.value as 'CONTADO' | 'CREDITO' | 'SIN_COSTO')}
                                                disabled={!canEditFactura(viewingFactura)}
                                                className="bg-slate-800 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:ring-1 focus:ring-cyan-500 outline-none w-full"
                                            >
                                                <option value="CONTADO">Contado</option>
                                                <option value="CREDITO">Crédito</option>
                                                <option value="SIN_COSTO">Sin costo</option>
                                            </select>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="text-slate-500 text-xs uppercase font-bold">Folio Interno</label>
                                        <p className="text-slate-300 font-mono">{viewingFactura.numero}</p>
                                    </div>
                                    <div>
                                        <label className="text-slate-500 text-xs uppercase font-bold mb-1 block">O.C. Cliente</label>
                                        <div className="flex gap-1.5 items-center">
                                            <input
                                                type="text"
                                                value={tempOrdenCompra !== null ? tempOrdenCompra : (viewingFactura.ordenCompra || '')}
                                                onChange={(e) => setTempOrdenCompra(e.target.value)}
                                                disabled={!canEditFactura(viewingFactura)}
                                                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleSaveOrdenCompra(); } }}
                                                placeholder="N° orden de compra"
                                                className="flex-1 bg-slate-800 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:ring-1 focus:ring-cyan-500 outline-none max-w-[140px]"
                                            />
                                            <button
                                                type="button"
                                                onClick={handleSaveOrdenCompra}
                                                disabled={savingOrdenCompra || !canEditFactura(viewingFactura) || (tempOrdenCompra !== null ? tempOrdenCompra : (viewingFactura.ordenCompra || '')) === (viewingFactura.ordenCompra || '')}
                                                className="p-1 bg-slate-700 hover:bg-slate-600 disabled:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed text-slate-300 hover:text-white rounded transition-colors"
                                                title="Guardar orden de compra"
                                            >
                                                {savingOrdenCompra ? (
                                                    <svg className="w-3.5 h-3.5 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
                                                ) : (
                                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                    <div>
                                        <label className="text-slate-500 text-xs uppercase font-bold mb-1 block">N° Factura SII</label>
                                        <div className="flex gap-1.5 items-center">
                                            <input
                                                type="text"
                                                value={tempNumeroSII !== null ? tempNumeroSII : (viewingFactura.numeroSII || '')}
                                                onChange={(e) => {
                                                    setTempNumeroSII(e.target.value);
                                                }}
                                                disabled={!canEditFactura(viewingFactura)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        handleSaveNumeroSII();
                                                    }
                                                }}
                                                placeholder="Ingresar número SII"
                                                className="flex-1 bg-slate-800 border border-slate-600 rounded px-2 py-1 text-xs text-white focus:ring-1 focus:ring-cyan-500 outline-none max-w-[140px]"
                                            />
                                            <button
                                                type="button"
                                                onClick={handleSaveNumeroSII}
                                                disabled={savingNumeroSII || !canEditFactura(viewingFactura) || (tempNumeroSII !== null ? tempNumeroSII : (viewingFactura.numeroSII || '')) === (viewingFactura.numeroSII || '')}
                                                className="p-1 bg-slate-700 hover:bg-slate-600 disabled:bg-slate-800 disabled:opacity-30 disabled:cursor-not-allowed text-slate-300 hover:text-white rounded transition-colors"
                                                title="Guardar número SII"
                                            >
                                                {savingNumeroSII ? (
                                                    <svg className="w-3.5 h-3.5 animate-spin" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                                                    </svg>
                                                ) : (
                                                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                                    </svg>
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                </div>

                                <div>
                                    <div className="flex items-center justify-between mb-4 border-b border-slate-700/50 pb-2">
                                        <h3 className="text-white font-semibold">Ítems</h3>
                                        <div className="flex items-center gap-3">
                                            <button
                                                type="button"
                                                onClick={addTempItem}
                                                disabled={!canEditFactura(viewingFactura)}
                                                className="text-xs bg-slate-700 hover:bg-slate-600 disabled:bg-slate-800 disabled:opacity-40 text-white px-3 py-1.5 rounded-lg transition-colors"
                                            >
                                                + Agregar ítem
                                            </button>
                                        </div>
                                    </div>
                                    <div className="space-y-3">
                                        {tempItems.map((item, i) => (
                                            <div key={item.id || i} className="flex gap-3 items-start border-b border-slate-800 pb-3">
                                                <input
                                                    type="text"
                                                    value={item.descripcion}
                                                    onChange={(e) => updateTempItem(i, 'descripcion', e.target.value)}
                                                    disabled={!canEditFactura(viewingFactura)}
                                                    className="flex-1 bg-slate-800 border border-slate-600 rounded-lg p-2 text-sm text-white disabled:opacity-60"
                                                />
                                                <input
                                                    type="number"
                                                    min="0.01"
                                                    value={item.cantidad}
                                                    onChange={(e) => updateTempItem(i, 'cantidad', Number(e.target.value))}
                                                    disabled={!canEditFactura(viewingFactura)}
                                                    className="w-24 bg-slate-800 border border-slate-600 rounded-lg p-2 text-sm text-white disabled:opacity-60"
                                                />
                                                <input
                                                    type="number"
                                                    min="0"
                                                    value={item.precioUnit}
                                                    onChange={(e) => updateTempItem(i, 'precioUnit', Number(e.target.value))}
                                                    disabled={!canEditFactura(viewingFactura)}
                                                    className="w-32 bg-slate-800 border border-slate-600 rounded-lg p-2 text-sm text-white disabled:opacity-60"
                                                />
                                                <div className="w-32 pt-2 text-right text-slate-200 font-mono">
                                                    {formatPrice((item.total ?? 0) || (item.cantidad * item.precioUnit))}
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => removeTempItem(i)}
                                                    disabled={!canEditFactura(viewingFactura) || tempItems.length === 1}
                                                    className="p-2 text-red-400 hover:bg-red-500/20 rounded-lg disabled:opacity-40"
                                                >
                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                                    </svg>
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="mt-4 flex justify-end">
                                        <button
                                            type="button"
                                            onClick={handleSaveItems}
                                            disabled={savingItems || !canEditFactura(viewingFactura)}
                                            className="px-4 py-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-700 disabled:opacity-40 text-white rounded-lg font-medium transition-colors"
                                        >
                                            {savingItems ? 'Guardando ítems...' : 'Guardar ítems'}
                                        </button>
                                    </div>
                                    <div className="mt-6 pt-4 border-t border-slate-700 space-y-2">
                                        <div className="flex justify-between text-slate-300">
                                            <span>Subtotal:</span>
                                            <span className="font-mono">{formatPrice(calculateSubtotal(tempItems))}</span>
                                        </div>
                                        <div className="flex justify-between text-slate-300">
                                            <span>IVA (19%):</span>
                                            <span className="font-mono">{formatPrice(calculateIVA(calculateSubtotal(tempItems)))}</span>
                                        </div>
                                        <div className="flex justify-between text-white text-xl font-bold pt-2 border-t border-slate-700">
                                            <span>TOTAL:</span>
                                            <span className="text-emerald-400">{formatPrice(calculateSubtotal(tempItems) + calculateIVA(calculateSubtotal(tempItems)))}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex gap-3 pt-4">
                                    {!viewingFactura.numeroSII && (
                                        <button
                                            onClick={() => handleEmitirSii(viewingFactura)}
                                            disabled={emittingBaseApi}
                                            className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl transition-all disabled:opacity-50"
                                        >
                                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                            </svg>
                                            {emittingBaseApi ? 'Emitiendo en SII...' : 'Emitir en SII'}
                                        </button>
                                    )}
                                    <button
                                        onClick={() => handleDownloadPDF(viewingFactura.id)}
                                        className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-slate-700 hover:bg-slate-600 text-white font-medium rounded-xl transition-all"
                                    >
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                                        </svg>
                                        Descargar PDF
                                    </button>
                                    <button
                                        onClick={() => handleSendEmail(viewingFactura.id)}
                                        disabled={sendingEmail}
                                        className="flex-1 flex items-center justify-center gap-2 px-4 py-3 bg-gradient-to-r from-cyan-500 to-violet-500 hover:from-cyan-400 hover:to-violet-400 text-white font-semibold rounded-xl shadow-lg transition-all disabled:opacity-50"
                                    >
                                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" />
                                        </svg>
                                        {sendingEmail ? 'Enviando...' : 'Enviar por Email'}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit} className="p-6 space-y-6">
                                <div className="grid grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-2">Cliente</label>
                                        <select
                                            required
                                            value={formData.clienteId}
                                            onChange={e => setFormData({ ...formData, clienteId: e.target.value })}
                                            className="w-full bg-slate-900 border border-slate-600 rounded-xl p-2.5 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                        >
                                            <option value="">Seleccionar Cliente</option>
                                            {clientes.map(c => <option key={c.id} value={c.id}>{c.razonSocial}</option>)}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-2">Folio Interno</label>
                                        <input
                                            type="text"
                                            required
                                            value={formData.numero}
                                            onChange={e => setFormData({ ...formData, numero: e.target.value })}
                                            className="w-full bg-slate-900 border border-slate-600 rounded-xl p-2.5 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-6">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-2">N° Factura SII (Opcional)</label>
                                        <input
                                            type="text"
                                            value={formData.numeroSII}
                                            onChange={e => setFormData({ ...formData, numeroSII: e.target.value })}
                                            placeholder="Ingresar número SII"
                                            className="w-full bg-slate-900 border border-slate-600 rounded-xl p-2.5 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-2">N° Orden de Compra (Opcional)</label>
                                        <input
                                            type="text"
                                            value={formData.ordenCompra}
                                            onChange={e => setFormData({ ...formData, ordenCompra: e.target.value })}
                                            placeholder="Ej: OC-2026-001"
                                            className="w-full bg-slate-900 border border-slate-600 rounded-xl p-2.5 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-3 gap-6">
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-2">Fecha Emisión</label>
                                        <input
                                            type="date"
                                            required
                                            value={formData.fechaEmision}
                                            onChange={e => setFormData({
                                                ...formData,
                                                fechaEmision: e.target.value,
                                                fechaVenc: formData.formaPago === 'CREDITO' ? formData.fechaVenc : e.target.value
                                            })}
                                            className="w-full bg-slate-900 border border-slate-600 rounded-xl p-2.5 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-2">Fecha Vencimiento</label>
                                        <input
                                            type="date"
                                            required
                                            value={formData.fechaVenc}
                                            onChange={e => setFormData({ ...formData, fechaVenc: e.target.value })}
                                            disabled={formData.formaPago !== 'CREDITO'}
                                            className="w-full bg-slate-900 border border-slate-600 rounded-xl p-2.5 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-slate-300 mb-2">Forma de Pago</label>
                                        <select
                                            value={formData.formaPago}
                                            onChange={e => {
                                                const formaPago = e.target.value as 'CONTADO' | 'CREDITO' | 'SIN_COSTO';
                                                setFormData({
                                                    ...formData,
                                                    formaPago,
                                                    fechaVenc: formaPago === 'CREDITO'
                                                        ? formData.fechaVenc
                                                        : formData.fechaEmision
                                                });
                                            }}
                                            className="w-full bg-slate-900 border border-slate-600 rounded-xl p-2.5 text-white focus:ring-2 focus:ring-cyan-500 outline-none"
                                        >
                                            <option value="CONTADO">Contado</option>
                                            <option value="CREDITO">Crédito</option>
                                            <option value="SIN_COSTO">Sin costo</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="bg-slate-900/30 p-4 rounded-xl border border-slate-700/50">
                                    <div className="flex justify-between items-center mb-4">
                                        <h3 className="text-white font-medium">Ítems</h3>
                                        <button type="button" onClick={addItem} className="text-xs bg-slate-700 hover:bg-slate-600 text-white px-3 py-1.5 rounded-lg transition-colors">
                                            + Agregar Ítem
                                        </button>
                                    </div>
                                    <div className="space-y-3">
                                        {formData.items.map((item, idx) => (
                                            <div key={idx} className="flex gap-3 items-start">
                                                <input
                                                    type="text"
                                                    placeholder="Descripción"
                                                    value={item.descripcion}
                                                    onChange={e => updateItem(idx, 'descripcion', e.target.value)}
                                                    className="flex-1 bg-slate-800 border border-slate-600 rounded-lg p-2 text-sm text-white"
                                                    required
                                                />
                                                <input
                                                    type="number"
                                                    placeholder="Cant."
                                                    value={item.cantidad}
                                                    onChange={e => updateItem(idx, 'cantidad', Number(e.target.value))}
                                                    className="w-20 bg-slate-800 border border-slate-600 rounded-lg p-2 text-sm text-white"
                                                    min="1"
                                                    required
                                                />
                                                <input
                                                    type="number"
                                                    placeholder="Precio"
                                                    value={item.precioUnit}
                                                    onChange={e => updateItem(idx, 'precioUnit', Number(e.target.value))}
                                                    className="w-32 bg-slate-800 border border-slate-600 rounded-lg p-2 text-sm text-white"
                                                    min="0"
                                                    required
                                                />
                                                <button type="button" onClick={() => removeItem(idx)} className="p-2 text-red-400 hover:bg-red-500/20 rounded-lg">
                                                    <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                    <div className="mt-4 space-y-2">
                                        <div className="flex justify-end items-start gap-8 text-white pt-2">
                                            <div className="text-right space-y-1">
                                                <div className="flex justify-between gap-4 text-slate-400 text-sm">
                                                    <span>Subtotal:</span>
                                                    <span className="font-mono">{formatPrice(calculateSubtotal(formData.items))}</span>
                                                </div>
                                                <div className="flex justify-between gap-4 text-slate-400 text-sm">
                                                    <span>IVA (19%):</span>
                                                    <span className="font-mono">{formatPrice(calculateIVA(calculateSubtotal(formData.items)))}</span>
                                                </div>
                                                <div className="flex justify-between gap-4 text-xl font-bold pt-1 border-t border-slate-700">
                                                    <span>Total:</span>
                                                    <span className="text-emerald-400">{formatPrice(calculateSubtotal(formData.items) + calculateIVA(calculateSubtotal(formData.items)))}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="flex gap-4 pt-4">
                                    <button type="button" onClick={closeModal} className="flex-1 bg-slate-700 hover:bg-slate-600 text-white py-3 rounded-xl transition-colors">Cancelar</button>
                                    <button type="submit" disabled={saving} className="flex-1 bg-gradient-to-r from-cyan-500 to-violet-500 text-white font-bold py-3 rounded-xl hover:shadow-lg hover:shadow-cyan-500/25 transition-all">
                                        {saving ? 'Guardando...' : 'Crear Factura'}
                                    </button>
                                </div>
                            </form>
                        )}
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
                onCancelCallback={confirmDialog.onCancel}
            />
        </div>
    );
}
