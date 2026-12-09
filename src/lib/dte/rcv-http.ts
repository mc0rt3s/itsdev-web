// RCV del SII por HTTP puro (sin navegador). Login no verificado por HTTP en producción: ver scripts/sii-rcv-http.sh.
// Regla de parada: HTML en vez de JSON = bloqueo; codRespuesta 98 = reCAPTCHA. Ambos abortan sin reintentar.
import { parsearCompras, type CompraRcv } from './rcv-csv';
import { SiiBloqueoError, unirCookies, filasDeRespuesta } from './rcv-respuesta';

const BASE = 'https://www4.sii.cl/consdcvinternetui';
const ZEUS = 'https://zeusr.sii.cl/cgi_AUT2000';
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const PAUSA_MS = 5000; // mínimo entre consultas al SII

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// Cookies de la sesión: solo lo necesario, sin persistir nada.
async function login(rut: string, dv: string, clave: string): Promise<{ cookie: string; token: string }> {
  const body = new URLSearchParams({
    rut, dv,
    referencia: `${BASE}/`,
    '411': '',
    rutcntr: `${rut}-${dv}`,
    clave,
  });
  const res = await fetch(`${ZEUS}/CAutInicio.cgi`, {
    method: 'POST',
    headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded', Referer: `https://zeusr.sii.cl/AUT2000/InicioAutenticacion/IngresoRutClave.html?${BASE}/` },
    body,
    redirect: 'manual',
  });
  const cookies = res.headers.getSetCookie().map(c => c.split(';')[0]);
  await res.text();

  // Seguir la cadena de redirecciones (como curl -L) hasta consdcvinternetui: ahí el SII emite TOKEN y las cookies de www4.
  let url = `${BASE}/`;
  for (let hop = 0; hop < 8; hop++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Cookie: cookies.join('; ') }, redirect: 'manual' });
    cookies.push(...res.headers.getSetCookie().map(c => c.split(';')[0]));
    const loc = res.headers.get('location');
    await res.text();
    if (!loc) break;
    url = new URL(loc, url).toString();
  }

  // Última TOKEN: la de la página final (consdcvinternetui) reemplaza a las anteriores.
  const cookie = unirCookies(cookies);
  const token = cookie.split('; ').find(c => c.startsWith('TOKEN='))?.slice('TOKEN='.length);
  if (!token) throw new SiiBloqueoError('login sin cookie TOKEN (clave, captcha o redirección JS)');
  return { cookie, token };
}

async function facade(cookie: string, token: string, metodo: string, data: object): Promise<string> {
  const res = await fetch(`${BASE}/services/data/facadeService/${metodo}`, {
    method: 'POST',
    headers: {
      'User-Agent': UA,
      'Content-Type': 'application/json',
      Origin: 'https://www4.sii.cl',
      Referer: `${BASE}/`,
      Cookie: cookie,
    },
    body: JSON.stringify({
      metaData: {
        namespace: `cl.sii.sdi.lob.diii.consdcv.data.api.interfaces.FacadeService/${metodo}`,
        conversationId: token,
        transactionId: crypto.randomUUID(),
        page: null,
      },
      data,
    }),
  });
  const texto = await res.text();
  if (texto.trimStart().startsWith('<')) throw new SiiBloqueoError(`${metodo}: respuesta HTML (bloqueo)`);
  return texto;
}

/** Compras de varios períodos con UNA sesión. Pausa de 5 s entre consultas. Devuelve filas por período. */
export async function comprasHttpRango(
  rutEmpresa: string,
  claveTributaria: string,
  periodos: { anio: number; mes: number }[],
): Promise<{ anio: number; mes: number; compras: CompraRcv[] }[]> {
  const [rut, dv] = rutEmpresa.split('-');
  const { cookie, token } = await login(rut, dv, claveTributaria);
  const resultados: { anio: number; mes: number; compras: CompraRcv[] }[] = [];
  try {
    for (const { anio, mes } of periodos) {
      await sleep(PAUSA_MS);
      const texto = await facade(cookie, token, 'getDetalleCompraExport', {
        rutEmisor: rut, dvEmisor: dv, ptributario: `${anio}${String(mes).padStart(2, '0')}`,
        codTipoDoc: 0, operacion: 'COMPRA', estadoContab: 'REGISTRO',
        accionRecaptcha: 'RCV_DDETC', tokenRecaptcha: 't-o-k-e-n-web',
      });
      const filas = filasDeRespuesta(texto);
      resultados.push({ anio, mes, compras: filas.length ? parsearCompras(filas.join('\n')) : [] });
    }
    return resultados;
  } finally {
    await fetch(`${ZEUS}/CAutInwor498.cgi?https://www.sii.cl`, { headers: { 'User-Agent': UA, Cookie: cookie } }).catch(() => {});
  }
}
