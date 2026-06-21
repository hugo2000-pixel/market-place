import { collection, addDoc, getDocs, deleteDoc, doc } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { db } from './config.js';

export async function saveToWatchlist(ticker, type) {
  'use strict';
  try {
    const watchlistRef = collection(db, 'watchlist');
    const result = await addDoc(watchlistRef, {
      ticker,
      type,
      savedAt: new Date().toISOString()
    });
    return { id: result.id, ticker, type };
  } catch (error) {
    console.error('[MarketSignal][watchlist] save error:', error);
    throw error;
  }
}

export async function getWatchlist() {
  'use strict';
  try {
    const watchlistRef = collection(db, 'watchlist');
    const snapshot = await getDocs(watchlistRef);
    return snapshot.docs.map((docItem) => ({ id: docItem.id, ...docItem.data() }));
  } catch (error) {
    console.error('[MarketSignal][watchlist] get error:', error);
    return [];
  }
}

export async function removeFromWatchlist(docId) {
  'use strict';
  try {
    const itemRef = doc(db, 'watchlist', docId);
    await deleteDoc(itemRef);
    return true;
  } catch (error) {
    console.error('[MarketSignal][watchlist] remove error:', error);
    return false;
  }
}