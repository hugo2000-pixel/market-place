import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import { auth } from './config.js';

const provider = new GoogleAuthProvider();

export async function signInWithGoogle() {
  try {
    const result = await signInWithPopup(auth, provider);
    return result.user;
  } catch (error) {
    console.error('[MarketSignal][auth] signInWithGoogle error:', error);
    throw error;
  }
}

export async function signOutUser() {
  try {
    await signOut(auth);
    return true;
  } catch (error) {
    console.error('[MarketSignal][auth] signOutUser error:', error);
    throw error;
  }
}

export function onUserChanged(callback) {
  return onAuthStateChanged(auth, (user) => {
    try {
      callback(user);
    } catch (error) {
      console.error('[MarketSignal][auth] onUserChanged callback error:', error);
    }
  });
}

export function getCurrentUser() {
  return auth.currentUser;
}
