/**
 * Parses a raw value from LINKS_KV into a normalized link record.
 * Supports both the JSON schema ({ url, clicks, createdAt }) and
 * legacy plain-string URL values for backward compatibility.
 */
export function parseLinkRecord(rawValue) {
  if (rawValue === null || rawValue === undefined) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawValue);
    if (parsed && typeof parsed === 'object' && typeof parsed.url === 'string') {
      return {
        url: parsed.url,
        clicks: Number.isFinite(parsed.clicks) ? parsed.clicks : 0,
        createdAt: typeof parsed.createdAt === 'string' ? parsed.createdAt : null,
      };
    }
  } catch {
    // Legacy plain-string URL fallback
  }

  return {
    url: String(rawValue),
    clicks: 0,
    createdAt: null,
  };
}
