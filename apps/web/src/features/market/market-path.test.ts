import { describe, expect, it } from 'vitest';
import { marketInstrumentPath, parseMarketTicker } from './market-path.js';

describe('market-path', () => {
  it('returns null for the market index', () => {
    expect(parseMarketTicker('/app/market')).toBeNull();
    expect(parseMarketTicker('/app/market/')).toBeNull();
  });

  it('parses ticker from instrument path', () => {
    expect(parseMarketTicker('/app/market/NG-12.26')).toBe('NG-12.26');
    expect(parseMarketTicker('/app/market/NG%2D12.26')).toBe('NG-12.26');
  });

  it('ignores unrelated paths', () => {
    expect(parseMarketTicker('/app/signals')).toBeNull();
    expect(parseMarketTicker('/charts/NG-12.26')).toBeNull();
  });

  it('builds instrument hrefs', () => {
    expect(marketInstrumentPath('NG-12.26')).toBe('/app/market/NG-12.26');
  });
});
