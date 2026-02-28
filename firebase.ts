import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyBEqlpfUV7u8Bq8sYxirCbay23V8Xig7P8",
  authDomain: "meeting-room-a6bf3.firebaseapp.com",
  projectId: "meeting-room-a6bf3",
  storageBucket: "meeting-room-a6bf3.firebasestorage.app",
  messagingSenderId: "177080425797",
  appId: "1:177080425797:web:4d980e3681338f4b4eb22c"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
