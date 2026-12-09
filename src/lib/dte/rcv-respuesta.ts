// Helpers puros del cliente RCV HTTP. Sin imports relativos: se testean con node --test.

// Bloqueo del SII (HTML en vez de JSON, reCAPTCHA): abortar, no reintentar.
export class SiiBloqueoError extends Error {}

// Un nombre de cookie = un valor: gana el último Set-Cookie, como curl -c/-b. Duplicados confunden al SII.
export function unirCookies(pares: string[]): string {
  const mapa = new Map<string, string>();
  for (const par of pares) {
    const i = par.indexOf('=');
    if (i > 0) mapa.set(par.slice(0, i), par.slice(i + 1));
  }
  return [...mapa].map(([k, v]) => `${k}=${v}`).join('; ');
}

// codRespuesta: 0 = OK, 99 = sin documentos, 98 = reCAPTCHA (bloqueo), otro = error.
export function filasDeRespuesta(texto: string): string[] {
  let r: { respEstado?: { codRespuesta?: number }; data?: unknown };
  try {
    r = JSON.parse(texto);
  } catch {
    throw new Error('RCV: respuesta no es JSON');
  }
  const cod = r.respEstado?.codRespuesta;
  if (cod === 98) throw new SiiBloqueoError('codRespuesta 98: reCAPTCHA. No reintentar.');
  if (cod === 99) return [];
  if (cod !== 0) throw new Error(`RCV codRespuesta=${cod}`);
  if (!Array.isArray(r.data)) throw new Error('RCV: codRespuesta 0 sin data');
  return r.data as string[];
}
