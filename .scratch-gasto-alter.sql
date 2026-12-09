-- Columnas que Prisma espera en "Gasto" (prisma/schema.prisma). Postgres. Idempotente.
-- NO ejecutado. Solo para revisión de Marcelo antes de correr en prod.
BEGIN;
ALTER TABLE "Gasto" ADD COLUMN IF NOT EXISTS "iva" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "Gasto" ADD COLUMN IF NOT EXISTS "moneda" TEXT NOT NULL DEFAULT 'CLP';
ALTER TABLE "Gasto" ADD COLUMN IF NOT EXISTS "montoOriginal" DOUBLE PRECISION;
ALTER TABLE "Gasto" ADD COLUMN IF NOT EXISTS "tipoCambio" DOUBLE PRECISION;
ALTER TABLE "Gasto" ADD COLUMN IF NOT EXISTS "tipoDocumento" TEXT NOT NULL DEFAULT 'otro';
COMMIT;
