import { collection, addDoc, getDocs, deleteDoc, doc } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { db } from './config.js';

function ensureUser(uid) {
  if (!uid) {
    throw new Error('[MarketSignal][watchlist] utilisateur non connecté. Connecte-toi pour gérer ta watchlist.');
  }
}

function getUserWatchlistCollection(uid) {
  return collection(db, 'users', uid, 'watchlist');
}

export async function saveToWatchlist(uid, ticker, type) {
  'use strict';
  ensureUser(uid);
  try {
    const watchlistRef = getUserWatchlistCollection(uid);
    const result = await addDoc(watchlistRef, {
      ticker,
      type,
      savedAt: new Date().toISOString(),
    });
    return { id: result.id, ticker, type };
  } catch (error) {
    console.error('[MarketSignal][watchlist] save error:', error);
    throw error;
  }
}

export async function getWatchlist(uid) {
  'use strict';
  ensureUser(uid);
  try {
    const watchlistRef = getUserWatchlistCollection(uid);
    const snapshot = await getDocs(watchlistRef);
    return snapshot.docs.map((docItem) => ({ id: docItem.id, ...docItem.data() }));
  } catch (error) {
    console.error('[MarketSignal][watchlist] get error:', error);
    return [];
  }
}

export async function removeFromWatchlist(uid, docId) {
  'use strict';
  ensureUser(uid);
  try {
    const itemRef = doc(db, 'users', uid, 'watchlist', docId);
    await deleteDoc(itemRef);
    return true;
  } catch (error) {
    console.error('[MarketSignal][watchlist] remove error:', error);
    return false;
  }
}
