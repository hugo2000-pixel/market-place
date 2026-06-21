import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

const config = window.FIREBASE_CONFIG || {};
const app = initializeApp(config);
const db = getFirestore(app);

export { db };
