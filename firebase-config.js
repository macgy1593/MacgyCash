// firebase-config.js
// Sustituye los datos con los de tu consola de Firebase cuando conectes la nube.
export const firebaseConfig = {
    apiKey: "AIzaSyADzaEqO7a0ZMVMXTVDO0rQCfNHj84XU8E",
    authDomain: "macgycash.firebaseapp.com",
    projectId: "macgycash",
    storageBucket: "macgycash.firebasestorage.app",
    messagingSenderId: "29924872694",
    appId: "1:29924872694:web:fa960d870557f93fde77d7",
    measurementId: "G-V8DQSTNDTE"
};

export const FIRESTORE_ENABLED =
    Boolean(firebaseConfig.apiKey) && !firebaseConfig.apiKey.startsWith("TU_");