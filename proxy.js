/**
 * Proxy helpers retained for the vendored MIT-licensed account adapters.
 * This plugin does not expose a proxy setting and never calls fetchViaProxy;
 * provider requests use the host's global fetch directly.
 */
export function normalizeProxyUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (trimmed === '' || trimmed.length > 512) return null;
  try {
    const url = new URL(trimmed.includes('://') ? trimmed : 'http://' + trimmed);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.toString() : null;
  } catch {
    return null;
  }
}

export function maskProxyUrl(raw) {
  return normalizeProxyUrl(raw) === null ? '' : '';
}

export async function fetchViaProxy() {
  const error = new Error('Explicit proxy queries are not supported by this plugin');
  error.name = 'ProxyConfigError';
  throw error;
}
