// firebase.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/9.22.1/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/9.22.1/firebase-firestore.js";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyD7rlHb9hyTl84NbM_n6nCTHf6Lh95rEQM",
  authDomain: "feedback-machine-main.firebaseapp.com",
  projectId: "feedback-machine-main",
  storageBucket: "feedback-machine-main.firebasestorage.app",
  messagingSenderId: "125310319013",
  appId: "1:125310319013:web:750352d43bee50501e904c",
  measurementId: "G-K8FEDJ5D4L"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

export { db };