export async function fetchSentimentScore(query) {
  'use strict';
  const apiKey = window.ENV?.NEWS_API_KEY || '';
  const url = `https://newsapi.org/v2/everything?q=${encodeURIComponent(query)}&sortBy=publishedAt&pageSize=10&apiKey=${encodeURIComponent(apiKey)}`;
  const fallback = 0;

  try {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`NewsAPI HTTP ${response.status}`);
    }
    const data = await response.json();
    if (!Array.isArray(data.articles)) {
      throw new Error('NewsAPI returned unexpected payload');
    }

    const positiveTerms = ['strong', 'gain', 'surge', 'boost', 'up', 'beat', 'outperform'];
    const negativeTerms = ['drop', 'fall', 'loss', 'bear', 'sell', 'weak', 'miss'];

    const scores = data.articles.map((article) => {
      const text = `${article.title || ''} ${article.description || ''}`.toLowerCase();
      let score = 0;
      positiveTerms.forEach((term) => { if (text.includes(term)) score += 1; });
      negativeTerms.forEach((term) => { if (text.includes(term)) score -= 1; });
      return Math.max(-1, Math.min(1, score / 3));
    });

    if (scores.length === 0) {
      return fallback;
    }

    const average = scores.reduce((sum, value) => sum + value, 0) / scores.length;
    return Math.max(-1, Math.min(1, average));
  } catch (error) {
    console.error('[MarketSignal][sentiment] error:', error);
    return fallback;
  }
}
