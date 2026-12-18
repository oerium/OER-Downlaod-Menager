'use strict';

/**
 * #1 GÜVENLİK: Yerel köprü (127.0.0.1:48219) yalnızca OER tarayıcı eklentisinden gelen istekleri kabul eder.
 * - Host başlığı yalnızca 127.0.0.1 / localhost (DNS rebinding engeli)
 * - Origin varsa yalnızca tarayıcı eklentisi şemaları (chrome-extension://, moz-extension:// ...)
 * - Özel X-OER-Extension başlığı: web sayfaları bu başlığı CORS ön-kontrolü (preflight) olmadan gönderemez,
 *   ön-kontrol de yalnızca eklenti kökenlerine izin verir.
 */

const BRIDGE_PORT = 48219;
const BRIDGE_BROWSERS = new Set(['chrome', 'edge', 'brave', 'opera', 'firefox', 'safari', 'vivaldi', 'arc']);
const EXTENSION_ORIGIN_RE = /^(chrome-extension|moz-extension|safari-web-extension|extension):\/\/[a-z0-9._-]+\/?$/i;

function checkBridgeRequest(req, port = BRIDGE_PORT) {
  const headers = (req && req.headers) || {};
  const host = String(headers.host || '').toLowerCase().trim();
  const hostOk = host === `127.0.0.1:${port}` || host === `localhost:${port}`;
  const origin = headers.origin ? String(headers.origin).trim() : '';
  const originOk = !origin || EXTENSION_ORIGIN_RE.test(origin);
  const ext = String(headers['x-oer-extension'] || '').toLowerCase();
  const fromExtension = BRIDGE_BROWSERS.has(ext) && originOk;
  return { hostOk, origin, originOk, fromExtension };
}

module.exports = { checkBridgeRequest, BRIDGE_BROWSERS, EXTENSION_ORIGIN_RE };
