'use strict';

export async function fetchStockSignal(ticker) {
  const symbol = ticker.toUpperCase();
  const avKey = window.ENV?.ALPHA_VANTAGE_KEY || '';
  const polyKey = window.ENV?.POLYGON_KEY || '';

  const quoteUrl = `https://www.alphavantage.co/query?function=GLOBAL_QUOTE&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(avKey)}`;
  const rsiUrl = `https://www.alphavantage.co/query?function=RSI&symbol=${encodeURIComponent(symbol)}&interval=daily&time_period=14&series_type=close&apikey=${encodeURIComponent(avKey)}`;
  const weeklyUrl = `https://www.alphavantage.co/query?function=TIME_SERIES_WEEKLY&symbol=${encodeURIComponent(symbol)}&apikey=${encodeURIComponent(avKey)}`;
  const polyUrl = `https://api.polygon.io/v2/aggs/ticker/${encodeURIComponent(symbol)}/prev?adjusted=true&apiKey=${encodeURIComponent(polyKey)}`;
  const poly5dUrl = `https://api.polygon.io/v2/aggs/ticker/${encodeURIComponent(symbol)}/range/1/day/${getPast5Days()}/${getToday()}?adjusted=true&apiKey=${encodeURIComponent(polyKey)}`;

  const fallback = {
    ticker: symbol, type: 'stock',
    price: 0, change24h: 0, change7d: null, rsi: null, sentimentScore: 0,
    volume24h: null, avgVolume7d: null, high24h: null, low24h: null,
    vwap: null, marketCapRank: null, fearGreedIndex: null,
  };

  try {
    const [quoteRes, rsiRes, polyRes, poly5dRes] = await Promise.all([
      fetch(quoteUrl),
      fetch(rsiUrl),
      fetch(polyUrl).catch(() => null),
      fetch(poly5dUrl).catch(() => null),
    ]);

    const quoteData = await quoteRes.json();
    const rsiData = await rsiRes.json();

    const quote = quoteData['Global Quote'] || {};
    const price = Number(quote['05. price']);
    const changePercent = parseFloat((quote['10. change percent'] || '').replace('%', ''));

    let rsi = null;
    const technical = rsiData['Technical Analysis: RSI'] || {};
    const latestRsi = Object.values(technical)[0];
    if (latestRsi?.RSI) rsi = Number(latestRsi.RSI);

    // Polygon prev day
    let volume24h = null, high24h = null, low24h = null, vwap = null;
    if (polyRes?.ok) {
      const polyData = await polyRes.json();
      const bar = polyData?.results?.[0];
      if (bar) {
        volume24h = bar.v ?? null;
        high24h = bar.h ?? null;
        low24h = bar.l ?? null;
        vwap = bar.vw ?? null;
      }
    }

    // Polygon 5 days → avgVolume7d + change7d
    let avgVolume7d = null, change7d = null;
    if (poly5dRes?.ok) {
      const poly5dData = await poly5dRes.json();
      const bars = poly5dData?.results || [];
      if (bars.length >= 2) {
        avgVolume7d = bars.reduce((s, b) => s + (b.v || 0), 0) / bars.length;
        const oldest = bars[0].c;
        const newest = bars[bars.length - 1].c;
        change7d = oldest > 0 ? ((newest - oldest) / oldest) * 100 : null;
      }
    }

    return {
      ticker: symbol, type: 'stock',
      price: Number.isFinite(price) ? price : 0,
      change24h: Number.isFinite(changePercent) ? changePercent : 0,
      change7d,
      rsi,
      sentimentScore: 0,
      volume24h,
      avgVolume7d,
      high24h,
      low24h,
      vwap,
      marketCapRank: null,
      fearGreedIndex: null,
    };
  } catch (error) {
    console.error('[MarketSignal][stocks] error:', error);
    return fallback;
  }
}

function getToday() {
  return new Date().toISOString().split('T')[0];
}

function getPast5Days() {
  const d = new Date();
  d.setDate(d.getDate() - 7);
  return d.toISOString().split('T')[0];
}