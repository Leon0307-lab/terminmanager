"use client";
import { FirebaseApp, getApp, getApps, initializeApp } from "firebase/app";
import { Auth, getAuth } from "firebase/auth";
import { Firestore, getFirestore } from "firebase/firestore";

// Lazy initialisieren: beim Build/SSR sollen fehlende Variablen keinen Fehler auslösen.
function app(): FirebaseApp {
  if (getApps().length) return getApp();
  return initializeApp({
    // Die Web-Konfiguration ist bei Firebase öffentlich (kein Geheimnis); Umgebungsvariablen haben Vorrang.
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "AIzaSyC_8TQ5TxwyoLDTza67Cm6JhmupWU-1Ge8",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "terminverwaltung-59950.firebaseapp.com",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "terminverwaltung-59950",
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || "949819308901",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "1:949819308901:web:6eae44e0f602ef6e473f8c",
  });
}

export const fbAuth = (): Auth => getAuth(app());
export const fbDb = (): Firestore => getFirestore(app());
