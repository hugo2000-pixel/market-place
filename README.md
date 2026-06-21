# Market Signal

Market Signal is a lightweight web app that helps users search stocks and crypto assets, view live price data, RSI, sentiment scoring, and a unified UP/DOWN/NEUTRAL recommendation.

## What the app does

- Search a stock ticker or crypto id.
- Fetch data from CoinGecko, Alpha Vantage, and NewsAPI.
- Normalize the data and run a signal engine.
- Display current price, 24h change, RSI gauge, sentiment score, confidence, and prediction reasons.
- Save tickers to a Firebase Firestore watchlist.
- Persist saved tickers across browser sessions and refresh data on page load.

## Free API keys

- **Alpha Vantage**: Get a free API key at https://www.alphavantage.co/
- **NewsAPI**: Get a free API key at https://newsapi.org/
- **Firebase**: Sign in at https://firebase.google.com/, create a project, and enable Firestore.

## Where to paste your keys

Open `index.html` and update the runtime config block near the top:

```html
<script>
  window.ENV = {
    ALPHA_VANTAGE_KEY: 'YOUR_ALPHA_VANTAGE_KEY',
    NEWS_API_KEY: 'YOUR_NEWS_API_KEY',
  };
  window.FIREBASE_CONFIG = {
    apiKey: '',
    authDomain: '',
    projectId: '',
    storageBucket: '',
    messagingSenderId: '',
    appId: ''
  };
</script>
```

## How to use

1. Open `index.html` in a browser.
2. Enter a stock ticker like `AAPL` or crypto id like `BTC`.
3. View the signal card and save assets to the watchlist.
4. Reload the page to confirm the watchlist persists and refreshes saved data.

## Deploy to GitHub Pages

1. Push this repository to GitHub.
2. Enable GitHub Pages in repository settings.
3. Choose the `main` branch and root folder as the source.
4. Visit the generated site URL.

## Known limitations

- Alpha Vantage free tier is limited to 25 requests per day and may throttle quickly.
- NewsAPI can experience CORS restrictions from static sites; if so, use a proxy or local development server.
- CoinGecko requests require valid crypto ids and may fail if an unknown asset id is entered.

## File structure

- `index.html` — main HTML shell, injected runtime config, and module entry.
- `style.css` — dark theme layout and responsive styles.
- `app.js` — search UI, data loading, rendering, and watchlist logic.
- `api/crypto.js` — CoinGecko fetch + normalization.
- `api/stocks.js` — Alpha Vantage quote and RSI fetch + normalization.
- `api/sentiment.js` — NewsAPI fetch and heuristic sentiment scoring.
- `signals/engine.js` — signal rules and confidence generation.
- `firebase/config.js` — Firebase initialization from runtime config.
- `firebase/watchlist.js` — Firestore watchlist CRUD helpers.
