import { z } from 'zod';

export const clienteSchema = z.object({
  rut: z.string().min(1, 'El RUT es requerido'),
  razonSocial: z.string().min(1, 'La razón social es requerida'),
  contacto: z.string().optional().nullable(),
  telefono: z.string().optional().nullable(),
  email: z.string().email('Email inválido').optional().nullable(),
  notas: z.string().optional().nullable(),
  estado: z.enum(['activo', 'inactivo', 'prospecto']).default('activo'),
  clockifyClientId: z.string().optional().nullable(),
  facturaPorTiempo: z.boolean().default(false),
});

export type ClienteInput = z.infer<typeof clienteSchema>;

export const userSchema = z.object({
  name: z.string().min(1, 'El nombre es requerido'),
  email: z.string().email('Email inválido'),
  password: z.string().min(6, 'La contraseña debe tener al menos 6 caracteres'),
  role: z.enum(['admin', 'user', 'finanzas']).default('user'),
});


export const notaSchema = z.object({
  titulo: z.string().min(1, 'El título es requerido'),
  contenido: z.string().min(1, 'El contenido es requerido'),
  favorita: z.boolean().default(false),
  color: z.enum(['slate', 'cyan', 'violet', 'emerald', 'amber', 'rose']).default('slate'),
});

export type NotaInput = z.infer<typeof notaSchema>;

export const accesoSchema = z.object({
  nombre: z.string().min(1, 'El nombre es requerido'),
  tipo: z.string().min(1, 'El tipo es requerido'),
  url: z.string().url('URL inválida').optional().nullable().or(z.literal('')),
  puerto: z.string().optional().nullable(),
  usuario: z.string().optional().nullable(),
  password: z.string().optional().nullable(),
  notas: z.string().optional().nullable(),
  clienteId: z.string().optional().nullable(),
});

export const accesoInformeSchema = z.object({
  clienteId: z.string().min(1, 'Cliente requerido'),
  destinatario: z.string().email('Email destinatario requerido'),
  asunto: z.string().optional().nullable(),
  mensaje: z.string().optional().nullable(),
});


export const contactSchema = z.object({
  nombre: z.string().min(2, 'El nombre es requerido (mínimo 2 caracteres)').max(100, 'El nombre no puede exceder 100 caracteres').trim(),
  empresa: z.string().max(200, 'La empresa no puede exceder 200 caracteres').trim().optional().nullable(),
  email: z.string().email('Email inválido').max(200, 'El email no puede exceder 200 caracteres').trim(),
  telefono: z.string().max(30, 'El teléfono no puede exceder 30 caracteres').trim().optional().nullable(),
  mensaje: z.string().min(10, 'El mensaje es requerido (mínimo 10 caracteres)').max(5000, 'El mensaje no puede exceder 5000 caracteres').trim(),
});

export type ContactInput = z.infer<typeof contactSchema>;

export const enlaceSchema = z.object({
  nombre: z.string().min(1, 'El nombre es requerido'),
  url: z.string().url('URL inválida'),
  categoria: z.enum(['infraestructura', 'monitoreo', 'desarrollo', 'documentacion', 'otros']).default('otros'),
  descripcion: z.string().optional().nullable(),
  icono: z.enum(['link', 'server', 'shield', 'cloud', 'code', 'database', 'monitor', 'folder']).default('link'),
  orden: z.number().int().default(0),
  activo: z.boolean().default(true),
});

export type EnlaceInput = z.infer<typeof enlaceSchema>;

// CRM Schemas

export const servicioSchema = z.object({
  nombre: z.string().min(1, 'El nombre es requerido'),
  descripcion: z.string().optional().nullable(),
  precio: z.number().min(0, 'El precio debe ser mayor o igual a 0'),
  tipo: z.enum(['mensual', 'anual', 'unico', 'hora']).default('mensual'),
  categoria: z.enum(['hosting', 'desarrollo', 'mantenimiento', 'consultoria', 'general']).default('general'),
  activo: z.boolean().default(true),
});
export type ServicioInput = z.infer<typeof servicioSchema>;

export const suscripcionSchema = z.object({
  clienteId: z.string().min(1, 'El cliente es requerido'),
  servicioId: z.string().min(1, 'El servicio es requerido'),
  precio: z.number().min(0, 'El precio es requerido'),
  ciclo: z.enum(['mensual', 'anual', 'trimestral']).default('mensual'),
  fechaInicio: z.string().transform((str) => new Date(str)), // Input as string from form
  fechaFin: z.string().optional().nullable().transform((str) => str ? new Date(str) : null),
  estado: z.enum(['activa', 'pausada', 'cancelada', 'pendiente']).default('activa'),
  notas: z.string().optional().nullable(),
});
export type SuscripcionInput = z.infer<typeof suscripcionSchema>;

export const proyectoSchema = z.object({
  clienteId: z.string().min(1, 'El cliente es requerido'),
  nombre: z.string().min(1, 'El nombre del proyecto es requerido'),
  descripcion: z.string().optional().nullable(),
  estado: z.enum(['planificacion', 'desarrollo', 'pruebas', 'completado', 'pausado', 'cancelado']).default('planificacion'),
  prioridad: z.enum(['baja', 'media', 'alta', 'urgente']).default('media'),
  fechaInicio: z.string().optional().nullable().transform((str) => str ? new Date(str) : null),
  fechaFin: z.string().optional().nullable().transform((str) => str ? new Date(str) : null),
  presupuesto: z.number().optional().nullable(),
  avance: z.number().min(0).max(100).default(0),
  clockifyProjectId: z.string().optional().nullable(),
});
export type ProyectoInput = z.infer<typeof proyectoSchema>;

export const clockifyTaskTipoSchema = z.object({
  clockifyTaskId: z.string().min(1, 'ID de tarea Clockify requerido'),
  clockifyProjectId: z.string().optional().nullable(),
  nombre: z.string().min(1, 'Nombre requerido'),
  tipoHora: z.enum(['habil', 'inhabil']),
});
export type ClockifyTaskTipoInput = z.infer<typeof clockifyTaskTipoSchema>;

export const tareaSchema = z.object({
  proyectoId: z.string().min(1, 'El proyecto es requerido'),
  titulo: z.string().min(1, 'El título es requerido'),
  descripcion: z.string().optional().nullable(),
  estado: z.enum(['pendiente', 'en_progreso', 'revision', 'completada']).default('pendiente'),
  prioridad: z.enum(['baja', 'media', 'alta']).default('media'),
  fechaVenc: z.string().optional().nullable().transform((str) => str ? new Date(str) : null),
  asignadoAId: z.string().optional().nullable(),
});
export type TareaInput = z.infer<typeof tareaSchema>;

export const itemFacturaSchema = z.object({
  servicioId: z.string().optional().nullable(),
  descripcion: z.string().min(1, 'La descripción es requerida'),
  cantidad: z.number().min(0.01, 'La cantidad debe ser mayor a 0'),
  precioUnit: z.number().min(0, 'El precio debe ser mayor o igual a 0'),
  // total is calculated
});

export const facturaSchema = z.object({
  clienteId: z.string().min(1, 'El cliente es requerido'),
  numero: z.string().min(1, 'El número de factura es requerido'),
  numeroSII: z.string().optional().nullable(),
  fechaEmision: z.string().transform((str) => new Date(str)),
  fechaVenc: z.string().transform((str) => new Date(str)),
  // ponytail: 'pagada' fuera hasta que exista registro de pago (fechaPago/montoPagado). Add when conciliación exista.
  estado: z.enum(['emitida', 'enviada', 'pendiente', 'cancelada', 'vencida']).default('emitida'),
  formaPago: z.enum(['CONTADO', 'CREDITO', 'SIN_COSTO']).default('CONTADO'),
  moneda: z.enum(['CLP', 'USD', 'UF']).default('CLP'),
  items: z.array(itemFacturaSchema).min(1, 'Debe haber al menos un ítem'),
  notas: z.string().optional().nullable(),
  ordenCompra: z.string().optional().nullable(),
  proyectoId: z.string().optional().nullable(),
});
export type FacturaInput = z.infer<typeof facturaSchema>;

export const itemCotizacionSchema = z.object({
  servicioId: z.string().optional().nullable(),
  sku: z.string().optional().nullable(),
  descripcion: z.string().min(1, 'La descripción es requerida'),
  cantidad: z.number().min(0.01, 'La cantidad debe ser mayor a 0'),
  precioCompraUSD: z.number().min(0).optional().nullable(),
  precioCompraCLP: z.number().min(0).optional().nullable(),
  margenPorcentaje: z.number().min(0).optional().nullable(),
  precioUnit: z.number().min(0, 'El precio debe ser mayor o igual a 0'),
});

export const cotizacionSchema = z.object({
  clienteId: z.string().optional().nullable(), // Optional for prospects
  nombreProspecto: z.string().optional().nullable(),
  emailProspecto: z.string().email().optional().nullable(),
  numero: z.string().min(1, 'El número de cotización es requerido'),
  etiquetaOportunidad: z.string().trim().max(160).optional().nullable(),
  etiquetaComercial: z.string().trim().max(160).optional().nullable(),
  fecha: z.string().transform((str) => new Date(str)),
  validez: z.string().transform((str) => new Date(str)),
  estado: z.enum(['borrador', 'enviada', 'aprobada', 'rechazada', 'vencida']).default('borrador'),
  moneda: z.enum(['CLP', 'USD', 'UF']).default('CLP'),
  descuento: z.number().min(0).optional().default(0),
  tipoCambioUSD: z.number().positive().optional().nullable(),
  tipoCambioUF: z.number().positive().optional().nullable(),
  modoEnvio: z.string().optional().nullable(),
  fechaEntrega: z.string().optional().nullable(),
  formaPago: z.string().optional().nullable(),
  duracionValidezDias: z.number().int().min(1).optional().nullable(),
  items: z.array(itemCotizacionSchema).default([]),
  notas: z.string().optional().nullable(),
  oportunidadId: z.string().optional().nullable(),
  // Propuesta de servicios
  tipo: z.enum(['cotizacion', 'propuesta']).default('cotizacion'),
  precioNeto: z.number().min(0).optional().nullable(),
  titulo: z.string().optional().nullable(),
  contexto: z.string().optional().nullable(),
  alcance: z.string().optional().nullable(),
  conceptoInversion: z.string().optional().nullable(),
  condicionesGenerales: z.string().optional().nullable(),
  plazoEstimado: z.string().optional().nullable(),
  seccionesAdicionales: z.string().optional().nullable(),
}).superRefine((data, ctx) => {
  if (!data.clienteId && (!data.nombreProspecto || !data.emailProspecto)) {
    ctx.addIssue({ code: 'custom', message: 'Debe especificar un cliente o los datos del prospecto', path: ['clienteId'] });
  }
  if (data.tipo === 'cotizacion' && data.items.length === 0) {
    ctx.addIssue({ code: 'custom', message: 'Debe haber al menos un ítem', path: ['items'] });
  }
  if (data.tipo === 'propuesta' && (!data.precioNeto || data.precioNeto <= 0)) {
    ctx.addIssue({ code: 'custom', message: 'La propuesta requiere un precio neto mayor a 0', path: ['precioNeto'] });
  }
});
export type CotizacionInput = z.infer<typeof cotizacionSchema>;

export const comunicacionSchema = z.object({
  clienteId: z.string().min(1, 'El cliente es requerido'),
  tipo: z.string().min(1, 'El tipo es requerido'), // email, telefono, etc
  fecha: z.string().transform((str) => new Date(str)),
  duracionMin: z.number().int().min(0, 'La duración debe ser mayor o igual a 0').optional().nullable(),
  resumen: z.string().min(1, 'El resumen es requerido'),
  detalle: z.string().optional().nullable(),
  resultado: z.string().optional().nullable(),
  objetivo: z.string().optional().nullable(),
  proximoPaso: z.string().optional().nullable(),
  fechaProximaAccion: z.string().optional().nullable().transform((str) => (str ? new Date(str) : null)),
  estadoSeguimiento: z.enum(['pendiente', 'en_progreso', 'cerrado', 'bloqueado']).optional().nullable(),
  usuarioId: z.string().min(1, 'El usuario es requerido'),
});
export type ComunicacionInput = z.infer<typeof comunicacionSchema>;

export const gastoSchema = z.object({
  monto: z.number().positive('El monto debe ser mayor a 0'),
  iva: z.number().min(0, 'El IVA no puede ser negativo').optional().nullable(),
  moneda: z.enum(['CLP', 'USD', 'UF']).default('CLP'),
  montoOriginal: z.number().positive('El monto original debe ser mayor a 0').optional().nullable(),
  tipoCambio: z.number().positive('El tipo de cambio debe ser mayor a 0').optional().nullable(),
  tipoDocumento: z.enum(['factura', 'boleta', 'silvestre', 'suscripcion', 'otro']).default('otro'),
  motivo: z.string().min(1, 'El motivo es requerido'),
  categoria: z.enum(['servicios', 'insumos', 'software', 'hardware', 'marketing', 'otros']).default('otros'),
  fecha: z.string().transform((str) => new Date(str)),
  proveedor: z.string().optional().nullable(),
  notas: z.string().optional().nullable(),
});

export type GastoInput = z.infer<typeof gastoSchema>;
