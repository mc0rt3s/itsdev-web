import { loadCertFromBase64, signSeedFromCertData, createSiiHttpClient } from '@emisso/sii';
import prisma from '@/lib/prisma';
import { parseCafXml } from './caf';
import { buildDteXml } from './xml-builder';
import { loadCertKeys, signDteXml } from './xml-signer';
import { buildEnvioDte } from './envio-builder';
import { uploadEnvioDte } from './sii-upload';
import type { DteInput, EmitResult, SiiConfigData } from './types';

export type { DteInput, EmitResult, SiiConfigData };
export { parseCafXml };

export async function getSiiConfig(): Promise<SiiConfigData> {
  const cfg = await prisma.siiConfig.findFirst();
  if (!cfg) throw new Error('No hay configuración SII. Ve a Configuración → SII para cargarla.');
  return {
    certBase64:      cfg.certBase64,
    certPassword:    cfg.certPassword,
    claveTributaria: cfg.claveTributaria,
    rutFirmante:     cfg.rutFirmante,
    rutEmpresa:      cfg.rutEmpresa,
    razonSocial:     cfg.razonSocial,
    giro:            cfg.giro,
    acteco:          cfg.acteco,
    direccion:       cfg.direccion,
    comuna:          cfg.comuna,
    ciudad:          cfg.ciudad,
    fechaResolucion: cfg.fechaResolucion,
    numResolucion:   cfg.numResolucion,
    ambiente:        cfg.ambiente as 'certification' | 'production',
  };
}

export async function getNextFolio(tipoDte: number, ambiente: string): Promise<{ folio: number; cafId: string; cafXml: string; cafPrivateKeyPem: string }> {
  const caf = await prisma.siiCaf.findUnique({ where: { tipoDte_ambiente: { tipoDte, ambiente } } });
  if (!caf) throw new Error(`No hay CAF cargado para DTE tipo ${tipoDte} en ambiente ${ambiente}. Sube uno en Configuración → CAFs.`);

  const nextFolio = caf.folioActual + 1;
  if (nextFolio > caf.folioHasta) {
    throw new Error(`CAF tipo ${tipoDte} agotado (último folio: ${caf.folioHasta}). Sube un nuevo CAF.`);
  }

  const { cafXml, cafPrivateKeyPem } = parseCafXml(caf.xml);
  return { folio: nextFolio, cafId: caf.id, cafXml, cafPrivateKeyPem };
}

export async function incrementFolio(cafId: string): Promise<void> {
  await prisma.siiCaf.update({ where: { id: cafId }, data: { folioActual: { increment: 1 } } });
}

function unescapeXml(escaped: string): string {
  return escaped.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
}

/** SII SOAP RPC devuelve la respuesta como string escapado dentro de <metodoReturn>. Se extrae, desescapa y parsea. */
function extractSiiXmlResponse(soapXml: string): string {
  const returnMatch = soapXml.match(/<\w+Return[^>]*>([\s\S]*?)<\/\w+Return>/);
  if (!returnMatch) throw new Error('No se encontró <metodoReturn> en respuesta SOAP del SII');
  return unescapeXml(returnMatch[1].trim());
}

export async function authenticateFromBase64(certBase64: string, certPassword: string, env: 'certification' | 'production'): Promise<string> {
  const certData = loadCertFromBase64(certBase64, certPassword);
  const baseUrl = env === 'production' ? 'https://palena.sii.cl' : 'https://maullin.sii.cl';

  // 1. Get seed via fetch with SOAPAction header (required by SII)
  const soapEnvelope = '<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Header/><soapenv:Body><getSeed/></soapenv:Body></soapenv:Envelope>';
  const seedRes = await fetch(`${baseUrl}/DTEWS/CrSeed.jws`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml; charset=utf-8', 'SOAPAction': '""' },
    body: soapEnvelope,
  });
  if (!seedRes.ok) {
    const text = await seedRes.text();
    throw new Error(`SII CrSeed failed (${seedRes.status}): ${text.slice(0, 300)}`);
  }
  const seedXml = await seedRes.text();

  // 2. Parse seed from RPC-style SOAP response (escaped XML inside <getSeedReturn>)
  const innerXml = extractSiiXmlResponse(seedXml);

  // Check estado
  const estadoMatch = innerXml.match(/<SII:ESTADO[^>]*>([^<]+)<\/SII:ESTADO>/i);
  if (estadoMatch && estadoMatch[1] !== '00') {
    const glosaMatch = innerXml.match(/<SII:GLOSA[^>]*>([^<]+)<\/SII:GLOSA>/i);
    throw new Error(`SII CrSeed error (${estadoMatch[1]}): ${glosaMatch ? glosaMatch[1] : 'error desconocido'}`);
  }

  const seedMatch = innerXml.match(/<SII:SEMILLA[^>]*>([^<]+)<\/SII:SEMILLA>/i);
  if (!seedMatch) throw new Error(`No SEMILLA en respuesta CrSeed del SII. XML interno: ${innerXml.slice(0, 500)}`);
  const seed = seedMatch[1];

  // 3. Sign seed
  const signedSeed = signSeedFromCertData(seed, certData);

  // 4. Exchange for token
  const tokenEnvelope = `<?xml version="1.0" encoding="UTF-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Header/><soapenv:Body><getTokenFromSeed><pszXml><![CDATA[${signedSeed}]]></pszXml></getTokenFromSeed></soapenv:Body></soapenv:Envelope>`;
  const tokenRes = await fetch(`${baseUrl}/DTEWS/GetTokenFromSeed.jws`, {
    method: 'POST',
    headers: { 'Content-Type': 'text/xml; charset=utf-8', 'SOAPAction': '""' },
    body: tokenEnvelope,
  });
  if (!tokenRes.ok) {
    const text = await tokenRes.text();
    throw new Error(`SII GetTokenFromSeed failed (${tokenRes.status}): ${text.slice(0, 300)}`);
  }
  const tokenXml = await tokenRes.text();

  // 5. Parse token from RPC-style SOAP response
  const tokenInnerXml = extractSiiXmlResponse(tokenXml);

  const tokenEstadoMatch = tokenInnerXml.match(/<SII:ESTADO[^>]*>([^<]+)<\/SII:ESTADO>/i);
  if (tokenEstadoMatch && tokenEstadoMatch[1] !== '00') {
    const glosaMatch = tokenInnerXml.match(/<SII:GLOSA[^>]*>([^<]+)<\/SII:GLOSA>/i);
    throw new Error(`SII GetTokenFromSeed error (${tokenEstadoMatch[1]}): ${glosaMatch ? glosaMatch[1] : 'error desconocido'}`);
  }

  const tokenMatch = tokenInnerXml.match(/<SII:TOKEN[^>]*>([^<]+)<\/SII:TOKEN>/i);
  if (!tokenMatch) throw new Error('No TOKEN en respuesta GetTokenFromSeed del SII');
  return tokenMatch[1];
}

export async function emitirDte(input: DteInput): Promise<EmitResult> {
  const config = input.emisor;
  const { tipoDte } = input;

  // 1. Obtener el siguiente folio del CAF
  const { folio, cafId, cafXml, cafPrivateKeyPem } = await getNextFolio(tipoDte, config.ambiente);
  input = { ...input, folio };

  // 2. Cargar certificado
  const keys = loadCertKeys(config.certBase64, config.certPassword);

  // 3. Autenticar en SII
  const token = await authenticateFromBase64(config.certBase64, config.certPassword, config.ambiente);

  // 4. Construir DTE XML con TED
  const dteXml = buildDteXml(input, { tipoDte, folioDesde: 0, folioHasta: 0, rutEmisor: config.rutEmpresa, cafXml, cafPrivateKeyPem });

  // 5. Firmar el Documento con el certificado
  const docId = `F${String(tipoDte).padStart(3, '0')}T${folio}`;
  const signedDte = signDteXml(dteXml, keys, docId);

  // 6. Construir EnvioDTE y firmarlo
  const envioXml = buildEnvioDte(signedDte, tipoDte, config, keys);

  // 7. Subir al SII
  const result = await uploadEnvioDte(envioXml, config.rutEmpresa, token, config.ambiente, folio);

  // 8. Incrementar folio en DB (solo si el envío fue exitoso)
  await incrementFolio(cafId);

  return result;
}
