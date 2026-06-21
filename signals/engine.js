'use strict';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function ramp(x, a, b) {
  if (a === b) return 0;
  return clamp(((x - a) / (b - a)) * 2 - 1, -1, 1);
}

function detectRegime(d) {
  const t7 = typeof d.change7d === 'number' ? d.change7d : null;
  const t24 = typeof d.change24h === 'number' ? d.change24h : 0;

  if (t7 === null) {
    if (t24 > 4) return { type: 'uptrend', strength: 0.5, label: 'tendance haussière (court terme seulement)' };
    if (t24 < -4) return { type: 'downtrend', strength: 0.5, label: 'tendance baissière (court terme seulement)' };
    return { type: 'range', strength: 0.3, label: 'sans tendance claire' };
  }

  const aligned = Math.sign(t7) === Math.sign(t24);
  const strength = clamp(Math.abs(t7) / 20, 0, 1);

  if (t7 > 8 && aligned) return { type: 'uptrend', strength, label: 'tendance haussière établie' };
  if (t7 > 4) return { type: 'uptrend', strength: strength * 0.7, label: 'tendance haussière modérée' };
  if (t7 < -8 && aligned) return { type: 'downtrend', strength, label: 'tendance baissière établie' };
  if (t7 < -4) return { type: 'downtrend', strength: strength * 0.7, label: 'tendance baissière modérée' };
  return { type: 'range', strength: 0.4, label: 'consolidation / range' };
}

export function buildSignal(d) {
  'use strict';
  const regime = detectRegime(d);
  const contributions = [];

  const add = (key, sub, weight, label, quality = 1) => {
    contributions.push({ key, sub: clamp(sub, -1, 1), weight, quality, label });
  };

  // 1. RSI lu à travers le régime
  if (typeof d.rsi === 'number') {
    let sub, label;
    if (regime.type === 'uptrend' && regime.strength > 0.5) {
      sub = d.rsi < 40 ? ramp(d.rsi, 40, 25) : ramp(d.rsi, 85, 70) * 0.3;
      label = `RSI ${d.rsi.toFixed(0)} — ${d.rsi < 40 ? 'repli dans tendance haussière (achat)' : d.rsi > 80 ? 'tendu mais marché fort' : 'sain pour une tendance'}`;
    } else if (regime.type === 'downtrend' && regime.strength > 0.5) {
      sub = d.rsi > 60 ? ramp(d.rsi, 60, 75) * -1 : ramp(d.rsi, 30, 15) * 0.3;
      label = `RSI ${d.rsi.toFixed(0)} — ${d.rsi > 60 ? 'rebond technique en tendance baissière (vente)' : d.rsi < 20 ? 'survendu mais marché faible' : 'cohérent avec la baisse'}`;
    } else {
      sub = ramp(d.rsi, 65, 35); // symétrique autour de 50
      label = `RSI ${d.rsi.toFixed(0)} — ${d.rsi < 35 ? 'survendu (rebond probable en range)' : d.rsi > 65 ? 'suracheté (repli probable en range)' : 'neutre'}`;
    }
    add('rsi', sub, 1.5, label);
  }

  // 2. Momentum 24h, qualifié par le volume
  if (typeof d.change24h === 'number') {
    const sub = ramp(d.change24h, -10, 10);
    let quality = 1;
    if (d.volume24h && d.avgVolume7d && d.avgVolume7d > 0) {
      const vr = d.volume24h / d.avgVolume7d;
      quality = clamp(vr / 1.2, 0.4, 1);
    }
    add('momentum24h', sub, 1.2,
      `${d.change24h >= 0 ? '+' : ''}${d.change24h.toFixed(2)}% en 24h${quality < 0.7 ? ' (volume faible — méfiance)' : ''}`,
      quality);
  }

  // 3. Tendance 7j
  if (typeof d.change7d === 'number') {
    add('trend7d', ramp(d.change7d, -20, 20), 1.6,
      `${d.change7d >= 0 ? '+' : ''}${d.change7d.toFixed(1)}% sur 7j — ${regime.label}`);
  }

  // 4. Volume comme confirmateur directionnel
  if (d.volume24h && d.avgVolume7d && d.avgVolume7d > 0 && typeof d.change24h === 'number') {
    const ratio = d.volume24h / d.avgVolume7d;
    const magnitude = clamp((ratio - 1) / 1.5, 0, 1);
    const sub = magnitude * Math.sign(d.change24h);
    add('volume', sub, 1.0,
      `Volume ${ratio.toFixed(1)}x la moyenne — ${ratio > 1.5 ? 'forte participation (mouvement crédible)' : ratio < 0.6 ? 'participation faible (mouvement fragile)' : 'participation normale'}`);
  }

  // 5. Position dans le range jour
  if (d.high24h && d.low24h && d.price && d.high24h > d.low24h) {
    const pos = (d.price - d.low24h) / (d.high24h - d.low24h);
    let sub;
    if (regime.type === 'uptrend') sub = clamp((pos - 0.5) * 1.2, -1, 1);
    else if (regime.type === 'downtrend') sub = clamp((0.5 - pos) * 1.2, -1, 1) * -1;
    else sub = clamp((0.5 - pos) * 2, -1, 1);
    add('rangePosition', sub, 0.7,
      `${(pos * 100).toFixed(0)}% du range jour — ${pos < 0.3 ? 'près du bas' : pos > 0.7 ? 'près du haut' : 'milieu'}`);
  }

  // 6. VWAP (stocks)
  if (d.vwap && d.price && d.vwap > 0) {
    const diffPct = ((d.price - d.vwap) / d.vwap) * 100;
    add('vwap', ramp(diffPct, -3, 3), 1.0,
      `${diffPct >= 0 ? '+' : ''}${diffPct.toFixed(1)}% vs VWAP — ${diffPct > 0 ? 'au-dessus, flux acheteur' : 'sous le VWAP, flux vendeur'}`);
  }

  // 7. Market cap rank : contexte (liquidité), pas un signal directionnel
  if (typeof d.marketCapRank === 'number' && d.marketCapRank > 0) {
    add('marketCap', 0, 0.0,
      `#${d.marketCapRank} market cap — ${d.marketCapRank <= 10 ? 'large cap, liquide' : d.marketCapRank <= 50 ? 'mid cap' : 'small cap, volatil'}`);
  }

  // 8. Fear & Greed : seulement aux extrêmes (contrarian)
  if (typeof d.fearGreedIndex === 'number') {
    const fng = d.fearGreedIndex;
    if (fng < 25) {
      add('fearGreed', ramp(fng, 25, 0), 1.0, `Fear & Greed ${fng}/100 — Peur extrême (contrarian haussier)`);
    } else if (fng > 75) {
      add('fearGreed', ramp(fng, 75, 100) * -1, 1.0, `Fear & Greed ${fng}/100 — Avidité extrême (contrarian baissier)`);
    }
  }

  // 9. Sentiment news
  if (typeof d.sentimentScore === 'number' && d.sentimentScore !== 0) {
    add('sentiment', clamp(d.sentimentScore, -1, 1), 0.8,
      `Sentiment news ${d.sentimentScore > 0 ? 'positif' : 'négatif'} (${d.sentimentScore.toFixed(2)})`);
  }

  // ===== AGRÉGATION =====
  const totalW = contributions.reduce((s, c) => s + c.weight * c.quality, 0);
  const weighted = contributions.reduce((s, c) => s + c.sub * c.weight * c.quality, 0);
  const score = totalW > 0 ? weighted / totalW : 0;

  const agreement = contributions.length
    ? 1 - (contributions.reduce((s, c) => s + Math.abs(c.sub - score), 0) / contributions.length)
    : 0;

  // Softmax équilibrée : sharpness modérée pour ne pas tasser, neutre à poids normal.
  const sharpness = 2.2 + agreement * 2.0;
  const eUp = Math.exp(score * sharpness);
  const eDown = Math.exp(-score * sharpness);
  const eNeutral = Math.exp((1 - Math.abs(score)) * sharpness * 0.5);
  const z = eUp + eDown + eNeutral;
  const pUp = Math.round((eUp / z) * 100);
  const pDown = Math.round((eDown / z) * 100);
  const pNeutral = 100 - pUp - pDown;

  // Seuils symétriques ABAISSÉS : le score normalisé dépasse rarement ±0.3,
  // donc 0.08 suffit à déclarer une direction. UP et DOWN ont la même barre.
  let bias = 'NEUTRAL';
  if (score >= 0.08) bias = 'UP';
  else if (score <= -0.08) bias = 'DOWN';

  const coverage = clamp(contributions.length / 6, 0, 1);
  const topProb = Math.max(pUp, pDown, pNeutral) / 100;
  const conviction = Math.min(Math.round(topProb * (0.5 + 0.5 * coverage) * (0.6 + 0.4 * agreement) * 100), 95);

  const keyLevels = {
    support: d.low24h ?? null,
    resistance: d.high24h ?? null,
    trigger: d.high24h ? Number((d.high24h * 1.005).toFixed(2)) : null,
    invalidation: d.low24h ? Number((d.low24h * 0.995).toFixed(2)) : null,
  };

  const drivers = [...contributions].sort((a, b) => Math.abs(b.sub * b.weight) - Math.abs(a.sub * a.weight));
  const topBull = drivers.find((c) => c.sub > 0.1);
  const topBear = drivers.find((c) => c.sub < -0.1);
  const scenarios = [
    { name: 'Haussier', prob: pUp, driver: topBull ? topBull.label : 'aucun catalyseur haussier net' },
    { name: 'Neutre / range', prob: pNeutral, driver: 'signaux contradictoires ou faibles — consolidation' },
    { name: 'Baissier', prob: pDown, driver: topBear ? topBear.label : 'aucun catalyseur baissier net' },
  ].sort((a, b) => b.prob - a.prob);

  const factors = contributions.map((c) => ({
    label: c.label + (c.quality < 0.7 ? ' ⚠️' : ''),
    weight: c.sub > 0.05 ? 1 : c.sub < -0.05 ? -1 : 0,
    sub: Number(c.sub.toFixed(2)),
  }));

  return {
    signal: bias,
    confidence: conviction,
    score: Number(score.toFixed(3)),
    factors,
    dataPoints: contributions.length,
    bias,
    conviction,
    regime: regime.label,
    scenarios,
    keyLevels,
    agreement: Number(agreement.toFixed(2)),
  };
}