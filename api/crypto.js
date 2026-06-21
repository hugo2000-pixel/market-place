'use strict';

const cryptoMap = {
  bitcoin: 'bitcoin', btc: 'bitcoin',
  ethereum: 'ethereum', eth: 'ethereum',
  solana: 'solana', sol: 'solana',
  dogecoin: 'dogecoin', doge: 'dogecoin',
  litecoin: 'litecoin', ltc: 'litecoin',
  ripple: 'ripple', xrp: 'ripple',
  cardano: 'cardano', ada: 'cardano',
  polkadot: 'polkadot', dot: 'polkadot',
};

export async function fetchCryptoSignal(ticker) {
  const assetId = cryptoMap[ticker.toLowerCase()] || ticker.toLowerCase();

  // markets endpoint : prix, volume, high/low, market cap rank, variation 7j
  const marketsUrl = `https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&ids=${encodeURIComponent(assetId)}&price_change_percentage=7d`;

  // Fear & Greed Index (alternative.me — gratuit, no key)
  const fngUrl = `https://api.alternative.me/fng/?limit=1`;

  const fallback = {
    ticker: assetId, type: 'crypto',
    price: 0, change24h: 0, change7d: null, rsi: null, sentimentScore: 0,
    volume24h: null, avgVolume7d: null, high24h: null, low24h: null,
    marketCapRank: null, fearGreedIndex: null, vwap: null,
  };

  try {
    const [marketsRes, fngRes] = await Promise.all([
      fetch(marketsUrl),
      fetch(fngUrl).catch(() => null),
    ]);

    if (!marketsRes.ok) throw new Error(`CoinGecko HTTP ${marketsRes.status}`);
    const marketsData = await marketsRes.json();
    const item = marketsData[0];
    if (!item) throw new Error(`No CoinGecko data for ${assetId}`);

    let fearGreedIndex = null;
    if (fngRes && fngRes.ok) {
      const fngData = await fngRes.json();
      fearGreedIndex = Number(fngData?.data?.[0]?.value) || null;
    }

    // avgVolume7d approximé : total_volume est le volume 24h rolling
    // On utilise market_cap / price comme proxy de liquidité relative
    return {
      ticker: assetId,
      type: 'crypto',
      price: item.current_price ?? 0,
      change24h: item.price_change_percentage_24h ?? 0,
      change7d: item.price_change_percentage_7d_in_currency ?? null,
      rsi: null,
      sentimentScore: 0,
      volume24h: item.total_volume ?? null,
      avgVolume7d: null, // CoinGecko free ne donne pas l'historique de volume
      high24h: item.high_24h ?? null,
      low24h: item.low_24h ?? null,
      marketCapRank: item.market_cap_rank ?? null,
      fearGreedIndex,
      vwap: null,
    };
  } catch (error) {
    console.error('[MarketSignal][crypto] error:', error);
    return fallback;
  }
}