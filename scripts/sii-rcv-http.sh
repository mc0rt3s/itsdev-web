#!/usr/bin/env bash
# RCV del SII por HTTP puro (sin navegador). Login NO verificado por HTTP: ver docs/sii-endpoints.md.
# Uso: CLAVE_FILE=/ruta/secreto RUT=76123456 DV=K EMPRESA_RUT=76123456 EMPRESA_DV=K PERIODO=202611 ./scripts/sii-rcv-http.sh
# La clave se lee de CLAVE_FILE (nunca como argumento ni en el historial).
# ponytail: sin reintentos, sin paginación; add when haya volumen real.
set -euo pipefail

: "${RUT:?}" "${DV:?}" "${CLAVE_FILE:?}" "${EMPRESA_RUT:?}" "${EMPRESA_DV:?}" "${PERIODO:?}"
CLAVE=$(< "$CLAVE_FILE")
UA='Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
JAR=$(mktemp)
OUT=$(mktemp -d)
trap 'rm -f "$JAR"; rm -rf "$OUT"; unset CLAVE' EXIT

PAUSA=5   # segundos mínimos entre consultas al SII

# Corta sin seguir si el SII responde HTML (bloqueo / challenge) o reCAPTCHA (98).
parar() { echo "PARADO: $1" >&2; exit 2; }

chequear() {  # chequear <archivo-respuesta>
  local f=$1
  if [ "$(head -c1 "$f")" != "{" ]; then
    parar "respuesta no es JSON (posible Cloudflare/F5/Queue-it). Ver $f sin compartir cookies."
  fi
  local cod
  cod=$(jq -r '.respEstado.codRespuesta // empty' "$f")
  case "$cod" in
    98) parar "codRespuesta 98: reCAPTCHA activado. No reintentar." ;;
    0|99|"") ;;
    *) echo "codRespuesta=$cod: $(jq -r '.respEstado.msgeRespuesta // ""' "$f")" >&2 ;;
  esac
}

# --- 1. Login ---
curl -sS -c "$JAR" -b "$JAR" -A "$UA" -L \
  -e 'https://zeusr.sii.cl/AUT2000/InicioAutenticacion/IngresoRutClave.html?https://www4.sii.cl/consdcvinternetui/' \
  --data-urlencode "rut=$RUT" --data-urlencode "dv=$DV" \
  --data-urlencode "referencia=https://www4.sii.cl/consdcvinternetui/" \
  --data-urlencode "411=" --data-urlencode "rutcntr=$RUT-$DV" \
  --data-urlencode "clave=$CLAVE" \
  https://zeusr.sii.cl/cgi_AUT2000/CAutInicio.cgi -o "$OUT/login.html"
unset CLAVE

curl -sS -c "$JAR" -b "$JAR" -A "$UA" -L https://www4.sii.cl/consdcvinternetui/ -o /dev/null

TOKEN=$(awk '$6=="TOKEN"{print $7}' "$JAR" | tail -1)
[ -n "$TOKEN" ] || { grep -io 'queue-it\|captcha\|clave' "$OUT/login.html" | sort -u >&2 || true; parar "login sin cookie TOKEN. Revisar $OUT/login.html (sin compartir)."; }
echo "login OK (TOKEN presente, no se imprime)" >&2

# --- 2. Llamada genérica al facade ---
facade() {  # facade <metodo> '<json data>' <salida>
  local metodo=$1 data=$2 salida=$3
  sleep "$PAUSA"
  curl -sS -b "$JAR" -A "$UA" \
    -H 'Content-Type: application/json' \
    -H 'Origin: https://www4.sii.cl' \
    -H 'Referer: https://www4.sii.cl/consdcvinternetui/' \
    "https://www4.sii.cl/consdcvinternetui/services/data/facadeService/$metodo" \
    --data "{\"metaData\":{\"namespace\":\"cl.sii.sdi.lob.diii.consdcv.data.api.interfaces.FacadeService/$metodo\",\"conversationId\":\"$TOKEN\",\"transactionId\":\"$(uuidgen | tr A-Z a-z)\",\"page\":null},\"data\":$data}" \
    -o "$OUT/$salida"
  chequear "$OUT/$salida"
}

# --- 3. Empresas autorizadas (opcional) ---
facade getDcvEmpresasAutorizadas "{\"rutAutenticado\":\"$RUT\",\"dvAutenticado\":\"$DV\"}" empresas.json

# Modo prueba: una sola consulta de export CSV COMPRA (body del guion, verificado en el lab).
if [ "${EXPORT_TEST:-0}" = "1" ]; then
  sleep "$PAUSA"
  curl -sS -b "$JAR" -A "$UA" \
    -H 'Content-Type: application/json' \
    -H 'Origin: https://www4.sii.cl' \
    -H 'Referer: https://www4.sii.cl/consdcvinternetui/' \
    "https://www4.sii.cl/consdcvinternetui/services/data/facadeService/getDetalleCompraExport" \
    --data "{\"metaData\":{\"namespace\":\"cl.sii.sdi.lob.diii.consdcv.data.api.interfaces.FacadeService/getDetalleCompraExport\",\"conversationId\":\"$TOKEN\",\"transactionId\":\"$(uuidgen | tr A-Z a-z)\",\"page\":null},\"data\":{\"rutEmisor\":\"$EMPRESA_RUT\",\"dvEmisor\":\"$EMPRESA_DV\",\"ptributario\":\"$PERIODO\",\"codTipoDoc\":0,\"operacion\":\"COMPRA\",\"estadoContab\":\"REGISTRO\",\"accionRecaptcha\":\"RCV_DDETC\",\"tokenRecaptcha\":\"t-o-k-e-n-web\"}}" \
    -o "$OUT/export_test.bin"
  # Sin formato documentado: solo se bloquea si llega HTML o reCAPTCHA (98 en JSON).
  if head -c1 "$OUT/export_test.bin" | grep -q '<'; then parar "export devolvió HTML (bloqueo)"; fi
  if head -c1 "$OUT/export_test.bin" | grep -q '{' && [ "$(jq -r '.respEstado.codRespuesta // empty' "$OUT/export_test.bin")" = "98" ]; then parar "codRespuesta 98: reCAPTCHA"; fi
  echo "export_test: $(wc -c < "$OUT/export_test.bin") bytes, primera línea: $(head -1 "$OUT/export_test.bin" | cut -c1-120)" >&2
  mkdir -p "$HOME/sii-rcv-out-$PERIODO" && cp "$OUT/export_test.bin" "$HOME/sii-rcv-out-$PERIODO/"
  echo "Salida fuera del repo: $HOME/sii-rcv-out-$PERIODO/ (RUTs de terceros; no commitear)." >&2
  curl -sS -b "$JAR" -A "$UA" "https://zeusr.sii.cl/cgi_AUT2000/CAutInwor498.cgi?https://www.sii.cl" -o /dev/null || true
  exit 0
fi

# --- 4. Resumen COMPRA por estado ---
for ESTADO in REGISTRO PENDIENTE NO_INCLUIR RECLAMADO; do
  facade getResumen "{\"rutEmisor\":\"$EMPRESA_RUT\",\"dvEmisor\":\"$EMPRESA_DV\",\"ptributario\":\"$PERIODO\",\"estadoContab\":\"$ESTADO\",\"operacion\":\"COMPRA\"}" "resumen_compra_${ESTADO}.json"
done

# --- 5. Detalle COMPRA y VENTA (todos los tipos: codTipoDoc 0) ---
for ESTADO in REGISTRO PENDIENTE NO_INCLUIR RECLAMADO; do
  facade getDetalleCompra "{\"rutEmisor\":\"$EMPRESA_RUT\",\"dvEmisor\":\"$EMPRESA_DV\",\"ptributario\":\"$PERIODO\",\"codTipoDoc\":0,\"operacion\":\"COMPRA\",\"estadoContab\":\"$ESTADO\",\"accionRecaptcha\":\"RCV_DDETC\",\"tokenRecaptcha\":\"t-o-k-e-n-web\"}" "compra_${PERIODO}_${ESTADO}.json"
done
facade getDetalleVenta "{\"rutEmisor\":\"$EMPRESA_RUT\",\"dvEmisor\":\"$EMPRESA_DV\",\"ptributario\":\"$PERIODO\",\"codTipoDoc\":0,\"operacion\":\"VENTA\",\"estadoContab\":\"\",\"accionRecaptcha\":\"RCV_DDETV\",\"tokenRecaptcha\":\"t-o-k-e-n-web\"}" "venta_${PERIODO}.json"

# --- 6. Logout (el paquete también lo hace, libera la sesión del RUT) ---
curl -sS -b "$JAR" -A "$UA" "https://zeusr.sii.cl/cgi_AUT2000/CAutInwor498.cgi?https://www.sii.cl" -o /dev/null || true

# Solo conteos y totales, sin datos de terceros en pantalla
for f in "$OUT"/*_*.json; do
  [ -f "$f" ] || continue
  echo "$(basename "$f"): $(jq -r '(.data // []) | length' "$f") filas" >&2
done

mkdir -p "$PWD/sii-rcv-out-$PERIODO"
cp "$OUT"/*.json "$PWD/sii-rcv-out-$PERIODO/"
echo "Listo. Salida en sii-rcv-out-$PERIODO/ (contiene RUTs de terceros; no commitear)." >&2
