# Market Signal Agents Overview

## File structure

- `index.html`: App shell and runtime injection of `window.ENV` and `window.FIREBASE_CONFIG`.
- `style.css`: Dark theme and responsive UI styling for cards, watchlist, and layout.
- `app.js`: Main application logic that handles search input, data loading, rendering the signal card, and watchlist persistence.
- `api/crypto.js`: Fetches crypto asset price and 24h change from CoinGecko and normalizes to `SignalData`.
- `api/stocks.js`: Fetches stock quote and RSI from Alpha Vantage, normalizes to `SignalData`.
- `api/sentiment.js`: Fetches news articles from NewsAPI and converts headlines/descriptions into a sentiment score.
- `signals/engine.js`: Applies the signal rules to normalized data and returns the final recommendation.
- `firebase/config.js`: Initializes Firebase using credentials from `window.FIREBASE_CONFIG`.
- `firebase/watchlist.js`: Provides Firestore functions to save, retrieve, and remove watchlist items.

## Data flow

1. User types a ticker or crypto id into the search bar.
2. `app.js` detects type with a hardcoded crypto id set.
3. For crypto, `api/crypto.js` fetches CoinGecko data.
4. For stocks, `api/stocks.js` fetches Alpha Vantage quote and RSI.
5. `api/sentiment.js` fetches NewsAPI articles and returns a sentiment score.
6. `signals/engine.js` builds the final signal result.
7. `app.js` renders the signal card and exposes a watchlist save button.
8. Saved tickers are stored in Firebase Firestore via `firebase/watchlist.js`.

## Adding a new data source

1. Create a new module under `api/`, for example `api/alternative.js`.
2. Export an async function that returns normalized data in the required shape.
3. Import the new module in `app.js`.
4. Use the new source in `handleSearch` or other logic, then merge its output into the normalized object.
5. Ensure the returned object matches the `SignalData` shape before passing it to `buildSignal`.

## Environment variables

- `window.ENV.ALPHA_VANTAGE_KEY`: Alpha Vantage free API key.
- `window.ENV.NEWS_API_KEY`: NewsAPI free API key.
- `window.FIREBASE_CONFIG`: Firebase configuration object with `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, and `appId`.

These values live in `index.html` and are read at runtime by the browser.
