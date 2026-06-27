'use strict';

import { fetchCryptoSignal } from './api/crypto.js';
import { fetchStockSignal } from './api/stocks.js';
import { fetchSentimentScore } from './api/sentiment.js';
import { buildSignal } from './signals/engine.js';
import { saveToWatchlist, getWatchlist, removeFromWatchlist } from './firebase/watchlist.js';
import { signInWithGoogle, signOutUser, onUserChanged } from './firebase/auth.js';

const cryptoIds = new Set(['bitcoin', 'ethereum', 'solana', 'dogecoin', 'litecoin', 'ripple', 'cardano', 'polkadot', 'chainlink', 'doge', 'btc', 'eth', 'sol', 'ltc']);
const searchForm = document.getElementById('search-form');
const searchInput = document.getElementById('search-input');
const signalCard = document.getElementById('signal-card');
const watchlistContainer = document.getElementById('watchlist-container');
const feedback = document.getElementById('feedback');
const loginButton = document.getElementById('login-button');
const logoutButton = document.getElementById('logout-button');
const userProfile = document.getElementById('user-profile');
const userAvatar = document.getElementById('user-avatar');
const userName = document.getElementById('user-name');

let currentSignalData = null;
let currentUserUid = null;

searchForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const query = searchInput.value.trim();
  if (!query) return renderFeedback('Entre un ticker ou un id crypto.', 'info');
  await handleSearch(query);
});

loginButton.addEventListener('click', async (event) => {
  event.preventDefault();
  clearFeedback();
  try {
    await signInWithGoogle();
  } catch (error) {
    console.error('[MarketSignal][app] login error:', error);
    renderFeedback('La connexion Google a échoué.', 'error');
  }
});

logoutButton.addEventListener('click', async (event) => {
  event.preventDefault();
  try {
    await signOutUser();
  } catch (error) {
    console.error('[MarketSignal][app] logout error:', error);
    renderFeedback('Impossible de te déconnecter.', 'error');
  }
});

window.addEventListener('DOMContentLoaded', () => {
  onUserChanged(handleAuthStateChanged);
});

function isCrypto(query) {
  return cryptoIds.has(query.toLowerCase());
}

function renderFeedback(message, type = 'error') {
  feedback.textContent = message;
  feedback.className = `feedback ${type}`;
  feedback.classList.remove('hidden');
}

function clearFeedback() {
  feedback.textContent = '';
  feedback.className = 'feedback hidden';
}

function renderLoading(show) {
  if (show) {
    signalCard.innerHTML = `
      <div class="loading-overlay">
        <div class="spinner"></div>
        <p style="color:#8888aa;margin-top:1rem;font-size:14px;">Analyse du marché en cours...</p>
      </div>`;
    signalCard.classList.remove('hidden');
    return;
  }
  const overlay = signalCard.querySelector('.loading-overlay');
  if (overlay) overlay.remove();
}

function formatCurrency(value) {
  if (!value || value === 0) return 'N/A';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 }).format(value);
}

function formatChange(value) {
  if (typeof value !== 'number') return 'N/A';
  const prefix = value >= 0 ? '+' : '';
  return `${prefix}${value.toFixed(2)}%`;
}

function getSignalEmoji(signal) {
  if (signal === 'UP') return '📈';
  if (signal === 'DOWN') return '📉';
  return '➡️';
}

function getRsiLabel(rsi) {
  if (rsi === null || rsi === undefined) return 'N/A';
  if (rsi < 30) return `${rsi.toFixed(0)} — Survendu (haussier)`;
  if (rsi > 70) return `${rsi.toFixed(0)} — Suracheté (baissier)`;
  return `${rsi.toFixed(0)} — Neutre`;
}

function getSentimentLabel(score) {
  if (score > 0.3) return 'Positif';
  if (score < -0.3) return 'Négatif';
  return 'Neutre';
}

function getRsiBarClass(rsi) {
  if (rsi === null || rsi === undefined) return 'rsi-neutral';
  if (rsi < 30) return 'rsi-low';
  if (rsi > 70) return 'rsi-high';
  return 'rsi-neutral';
}

async function handleSearch(query) {
  clearFeedback();
  renderLoading(true);

  let normalizedData = null;
  const type = isCrypto(query) ? 'crypto' : 'stock';

  try {
    if (type === 'crypto') {
      normalizedData = await fetchCryptoSignal(query);
    } else {
      normalizedData = await fetchStockSignal(query);
    }

    const sentiment = await fetchSentimentScore(query).catch(() => 0);
    normalizedData.sentimentScore = typeof sentiment === 'number' ? sentiment : 0;

    const signalResult = buildSignal(normalizedData);
    currentSignalData = { ...normalizedData, ...signalResult };

    renderLoading(false);
    renderSignalCard(currentSignalData);
  } catch (error) {
    renderLoading(false);
    console.error('[MarketSignal][app] search error:', error);
    renderFeedback("Impossible de récupérer les données pour ce ticker. Vérifie le nom et réessaie.");
  }
}

function renderSignalCard(data) {
  if (!data.signal) {
    data.signal = data.bias || 'NEUTRAL';
  }
  const changeClass = data.change24h >= 0 ? 'up' : 'down';
  const signalClass = data.signal.toLowerCase();
  const emoji = getSignalEmoji(data.signal);

  const factors = data.factors || [];
  const reasonsMarkup = factors.length
    ? factors.map((f) => `
        <li class="reason-item ${f.weight > 0 ? 'bullish' : f.weight < 0 ? 'bearish' : 'neutral'}">
          <span class="factor-icon">${f.weight > 0 ? '▲' : f.weight < 0 ? '▼' : '–'}</span>
          ${f.label}
        </li>`).join('')
    : '<li class="reason-item neutral">– Pas assez de données pour un signal fiable.</li>';

  const scenarios = data.scenarios || [];
  const scenarioMarkup = scenarios.length
    ? scenarios.map((s) => {
        const cls = s.name.startsWith('Haussier') ? 'up' : s.name.startsWith('Baissier') ? 'down' : 'neutral';
        return `
          <div class="scenario-row">
            <div class="scenario-head">
              <span class="scenario-name ${cls}">${s.name}</span>
              <span class="scenario-prob">${s.prob}%</span>
            </div>
            <div class="bar-track">
              <div class="bar-fill scenario-${cls}" style="width:${s.prob}%"></div>
            </div>
            <p class="scenario-driver">${s.driver}</p>
          </div>`;
      }).join('')
    : '';

  const verdict = getVerdict(data);
  const finalVerdict = getFinalVerdict(data);
  const scoreDisplay = typeof data.score === 'number' ? data.score.toFixed(2) : data.score;
  const change7dMarkup = data.change7d !== null && data.change7d !== undefined
    ? `
      <div class="bar-label">
        <span>Tendance 7 jours</span>
        <span>${formatChange(data.change7d)}</span>
      </div>`
    : '';

  signalCard.innerHTML = `
    <div class="card-header">
      <div>
        <div class="asset-label"><strong>${data.ticker.toUpperCase()}</strong></div>
        <div class="asset-badge">${data.type.toUpperCase()}</div>
      </div>
      <div class="signal-badge ${signalClass}">${emoji} ${data.signal}</div>
    </div>

    <div class="price-row">
      <div class="price">${formatCurrency(data.price)}</div>
      <div class="change ${changeClass}">${formatChange(data.change24h)} (24h)</div>
    </div>

    ${data.regime ? `<div class="regime-tag">Régime de marché : <strong>${data.regime}</strong></div>` : ''}

    <div class="final-verdict ${finalVerdict.direction.toLowerCase()}">
      ${finalVerdict.text}
    </div>

    <div class="verdict-box">
      <p>${verdict}</p>
    </div>

    ${scenarioMarkup ? `
    <div class="scenarios-section">
      <p class="reasons-title">Scénarios probables</p>
      ${scenarioMarkup}
    </div>` : ''}

    <div class="bar-group">
      <div class="bar-label">
        <span>RSI (14)</span>
        <span>${getRsiLabel(data.rsi)}</span>
      </div>
      <div class="bar-track">
        <div class="bar-fill ${getRsiBarClass(data.rsi)}" style="width: ${(data.rsi !== null && data.rsi !== undefined) ? data.rsi : 0}%"></div>
      </div>

      <div class="bar-label">
        <span>Sentiment news</span>
        <span>${getSentimentLabel(data.sentimentScore)} (${data.sentimentScore.toFixed(2)})</span>
      </div>
      <div class="bar-track">
        <div class="bar-fill sentiment" style="width: ${((data.sentimentScore + 1) / 2) * 100}%"></div>
      </div>

      ${change7dMarkup}
    </div>

    <div class="confidence-row">
      <span>Conviction du signal</span>
      <span class="confidence-value">${data.confidence}%</span>
    </div>

    <div class="reasons-section">
      <p class="reasons-title">Facteurs analysés (score moyen : ${data.score >= 0 ? '+' : ''}${scoreDisplay} sur ±1.00 · ${data.dataPoints || factors.length} indicateurs)</p>
      <ul class="reasons">${reasonsMarkup}</ul>
    </div>

    <div class="card-actions">
      <button id="save-watchlist-button" class="button-primary">+ Ajouter à la watchlist</button>
    </div>
  `;

  document.getElementById('save-watchlist-button').addEventListener('click', () => {
    if (!currentSignalData) return;
    if (!currentUserUid) {
      renderFeedback("Connecte-toi d'abord pour sauvegarder.", 'info');
      return;
    }
    saveToWatchlist(currentUserUid, currentSignalData.ticker, currentSignalData.type)
      .then(() => renderWatchlist())
      .then(() => {
        renderFeedback(`${currentSignalData.ticker.toUpperCase()} ajouté à la watchlist.`, 'success');
      })
      .catch((error) => {
        console.error('[MarketSignal][app] save watchlist error:', error);
        renderFeedback('Impossible de sauvegarder. Vérifie la config Firebase.');
      });
  });

  signalCard.classList.remove('hidden');
}

function getVerdict(data) {
  const { bias, conviction, regime, scenarios, keyLevels, agreement, ticker } = data;
  const name = ticker.toUpperCase();
  const lines = [];

  if (regime) lines.push(`Contexte : ${name} évolue dans un marché en ${regime}.`);

  if (scenarios && scenarios.length) {
    const top = scenarios[0];
    lines.push(`Scénario le plus probable : ${top.name.toLowerCase()} (${top.prob}%) — moteur principal : ${top.driver}.`);

    const dist = scenarios.map((s) => `${s.name} ${s.prob}%`).join(' · ');
    lines.push(`Répartition des scénarios : ${dist}.`);
  }

  if (keyLevels && keyLevels.trigger && keyLevels.invalidation) {
    lines.push(`Niveaux à surveiller : franchissement de $${keyLevels.trigger} → momentum haussier confirmé ; cassure de $${keyLevels.invalidation} → thèse invalidée, sortie.`);
  }

  if (typeof agreement === 'number') {
    const accord = agreement > 0.7 ? 'Les indicateurs sont largement alignés' : agreement > 0.4 ? 'Les indicateurs sont partiellement alignés' : 'Les indicateurs se contredisent — signal peu fiable';
    lines.push(`${accord} (cohérence ${(agreement * 100).toFixed(0)}%).`);
  }

  const deskRead = bias === 'UP'
    ? `Lecture du desk : biais acheteur, conviction ${conviction}%. Configuration favorable tant que le support tient, mais on attend la confirmation au-dessus du trigger avant de surpondérer.`
    : bias === 'DOWN'
    ? `Lecture du desk : biais vendeur, conviction ${conviction}%. Le rapport risque/rendement penche du mauvais côté ici — on évite ou on allége.`
    : `Lecture du desk : pas d'edge directionnel (conviction ${conviction}%). On reste à l'écart, on laisse le marché choisir une direction avant d'agir.`;
  lines.push(deskRead);

  return lines.join(' ');
}

function getFinalVerdict(data) {
  const { bias, conviction, scenarios, ticker } = data;
  const name = ticker.toUpperCase();
  const top = scenarios && scenarios.length ? scenarios[0] : null;
  const prob = top ? top.prob : conviction;
  const level = conviction >= 65 ? 'fort' : conviction >= 40 ? 'modéré' : 'faible';

  if (bias === 'UP') {
    const verb = level === 'fort' ? 'devrait plutôt MONTER' : level === 'modéré' ? 'a un léger penchant HAUSSIER' : 'penche très légèrement à la HAUSSE (signal fragile)';
    return {
      direction: 'UP',
      text: `🔮 Verdict final : ${name} ${verb} à court terme — probabilité estimée ${prob}%, conviction ${conviction}%.`,
    };
  }
  if (bias === 'DOWN') {
    const verb = level === 'fort' ? 'devrait plutôt BAISSER' : level === 'modéré' ? 'a un léger penchant BAISSIER' : 'penche très légèrement à la BAISSE (signal fragile)';
    return {
      direction: 'DOWN',
      text: `🔮 Verdict final : ${name} ${verb} à court terme — probabilité estimée ${prob}%, conviction ${conviction}%.`,
    };
  }
  return {
    direction: 'NEUTRAL',
    text: `🔮 Verdict final : ${name} devrait plutôt STAGNER / évoluer sans direction nette à court terme — aucun camp ne domine (conviction ${conviction}%).`,
  };
}

async function renderWatchlist() {
  if (!currentUserUid) {
    watchlistContainer.innerHTML = '<div class="warning-badge">Connecte-toi pour sauvegarder ta watchlist.</div>';
    return;
  }

  watchlistContainer.innerHTML = '<p style="color:#8888aa;font-size:13px;">Chargement de la watchlist...</p>';
  const entries = await getWatchlist(currentUserUid);

  if (entries.length === 0) {
    watchlistContainer.innerHTML = '<p style="color:#8888aa;font-size:13px;">Aucun ticker sauvegardé. Cherche-en un et ajoute-le.</p>';
    return;
  }

  const refreshPromises = entries.map(async (entry) => {
    try {
      const data = entry.type === 'crypto'
        ? await fetchCryptoSignal(entry.ticker)
        : await fetchStockSignal(entry.ticker);
      data.sentimentScore = await fetchSentimentScore(entry.ticker).catch(() => 0);
      const signal = buildSignal(data);
      return { entry, data, signal };
    } catch {
      return { entry, data: null, signal: null };
    }
  });

  const results = await Promise.all(refreshPromises);
  watchlistContainer.innerHTML = '';

  results.forEach(({ entry, data, signal }) => {
    const card = document.createElement('div');
    card.className = 'watchlist-card';

    if (!data) {
      card.innerHTML = `
        <div class="watchlist-card-header">
          <strong>${entry.ticker.toUpperCase()}</strong>
          <span class="asset-badge">${entry.type.toUpperCase()}</span>
        </div>
        <p style="color:#ff4d6d;font-size:12px;">Échec du rafraîchissement.</p>
        <button class="button-secondary" data-id="${entry.id}">Retirer</button>
      `;
    } else {
      const changeClass = data.change24h >= 0 ? 'up' : 'down';
      const signalClass = signal.signal.toLowerCase();
      card.innerHTML = `
        <div class="watchlist-card-header">
          <strong>${entry.ticker.toUpperCase()}</strong>
          <span class="asset-badge">${entry.type.toUpperCase()}</span>
        </div>
        <div class="watchlist-metadata">
          <span>${formatCurrency(data.price)}</span>
          <span class="change ${changeClass}">${formatChange(data.change24h)}</span>
        </div>
        <div class="signal-badge ${signalClass}" style="margin:6px 0;display:inline-block;font-size:12px;">
          ${getSignalEmoji(signal.signal)} ${signal.signal} — ${signal.confidence}%
        </div>
        <button class="button-secondary" data-id="${entry.id}">Retirer</button>
      `;
    }

    card.querySelector('button').addEventListener('click', async () => {
      await removeFromWatchlist(currentUserUid, entry.id);
      await renderWatchlist();
    });

    watchlistContainer.appendChild(card);
  });
}

function handleAuthStateChanged(user) {
  currentUserUid = user ? user.uid : null;
  if (user) {
    loginButton.classList.add('hidden');
    userProfile.classList.remove('hidden');
    userAvatar.src = user.photoURL || 'https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg';
    userAvatar.alt = user.displayName ? `Photo de ${user.displayName}` : 'Avatar utilisateur';
    userName.textContent = user.displayName || user.email || 'Utilisateur';
    renderWatchlist();
  } else {
    loginButton.classList.remove('hidden');
    userProfile.classList.add('hidden');
    watchlistContainer.innerHTML = '<div class="warning-badge">Connecte-toi pour sauvegarder ta watchlist.</div>';
  }
}
