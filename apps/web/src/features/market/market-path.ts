/** Parse `/app/market/:ticker` — ticker segment only when present. */
export function parseMarketTicker(pathname: string): string | null {
  if (pathname === '/app/market' || pathname === '/app/market/') {
    return null;
  }
  if (!pathname.startsWith('/app/market/')) {
    return null;
  }
  const rest = pathname.slice('/app/market/'.length);
  const segment = rest.split('/').find((part) => part.length > 0);
  if (segment === undefined) {
    return null;
  }
  try {
    const decoded = decodeURIComponent(segment).trim();
    return decoded.length > 0 ? decoded : null;
  } catch {
    return null;
  }
}

export function marketInstrumentPath(ticker: string): string {
  return `/app/market/${encodeURIComponent(ticker)}`;
}
