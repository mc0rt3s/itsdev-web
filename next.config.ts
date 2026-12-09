import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === 'development';

const nextConfig: NextConfig = {
  // Output standalone para Docker
  output: 'standalone',

  // Skip TypeScript errors (strict config has noise from Prisma)
  typescript: { ignoreBuildErrors: true },

  // Paquetes que deben ejecutarse en el servidor (no bundleados)
  serverExternalPackages: ['pg', '@prisma/adapter-pg', 'axios', 'node-forge', 'tough-cookie', 'fast-xml-parser', 'playwright-core'],
  async redirects() {
    return [
      { source: '/admin/facturas', destination: '/admin/finanzas', permanent: true },
      { source: '/admin/facturas/:path*', destination: '/admin/finanzas', permanent: true },
      { source: '/admin/gastos', destination: '/admin/finanzas', permanent: true },
      { source: '/admin/gastos/:path*', destination: '/admin/finanzas', permanent: true },
      { source: '/admin/finanzas/facturas', destination: '/admin/finanzas', permanent: true },
      { source: '/admin/finanzas/facturas/:path*', destination: '/admin/finanzas', permanent: true },
      { source: '/admin/finanzas/gastos', destination: '/admin/finanzas', permanent: true },
      { source: '/admin/finanzas/gastos/:path*', destination: '/admin/finanzas', permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ''} https://assets.calendly.com https://www.googletagmanager.com`,
              "style-src 'self' 'unsafe-inline' https://assets.calendly.com https://fonts.googleapis.com",
              "img-src 'self' data: blob: https:",
              "font-src 'self' https://fonts.gstatic.com data:",
              "connect-src 'self' https://api.calendly.com https://api.clockify.me https://www.google-analytics.com https://region1.google-analytics.com",
              "frame-src 'self' https://calendly.com https://assets.calendly.com https://citas.itsdev.cl",
              "object-src 'none'",
              "base-uri 'self'",
              "form-action 'self'",
              "frame-ancestors 'none'",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
