// Written by: Iris Le
// Tested by: Iris Le
// Debugged by: Iris Le

import { initializeApp } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-auth.js";

// Placeholder values — replace with your real Firebase config.
export const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_AUTH_DOMAIN",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_STORAGE_BUCKET",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID",
};

// initializeApp() boots up the Firebase client SDK in the browser.
// It does NOT sign a user in; it just configures Firebase for this page.
export const firebaseApp = initializeApp(firebaseConfig);

// getAuth() creates the Firebase Auth client instance.
// We'll use this to sign in/out and read the current user.
export const auth = getAuth(firebaseApp);

