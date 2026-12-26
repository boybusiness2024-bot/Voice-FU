import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-app.js';
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut,
  onAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-auth.js';
import {
  getFirestore,
  doc,
  setDoc,
  addDoc,
  getDoc,
  getDocs,
  deleteDoc,
  collection,
  query,
  orderBy,
  limit,
  writeBatch,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.1.0/firebase-firestore.js';

let isConfigured = false;
let app = null;
let auth = null;
let db = null;
let googleProvider = null;

async function bootstrapFirebase() {
  let cfg = window.VOICE_FU_FIREBASE_CONFIG || {};
  if (!(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId)) {
    try {
      const res = await fetch('/api/firebase-config');
      if (res.ok) {
        const data = await res.json();
        if (data.configured && data.config) {
          cfg = data.config;
        }
      }
    } catch {
      // ignore
    }
  }

  isConfigured = Boolean(cfg.apiKey && cfg.authDomain && cfg.projectId && cfg.appId);
  if (isConfigured) {
    app = initializeApp({
      apiKey: cfg.apiKey,
      authDomain: cfg.authDomain,
      projectId: cfg.projectId,
      storageBucket: cfg.storageBucket || undefined,
      messagingSenderId: cfg.messagingSenderId || undefined,
      appId: cfg.appId,
      measurementId: cfg.measurementId || undefined,
    });
    auth = getAuth(app);
    await setPersistence(auth, browserLocalPersistence).catch(() => {});
    const dbId = (cfg.databaseId || '').trim();
    db = dbId && dbId !== '(default)' ? getFirestore(app, dbId) : getFirestore(app);
    googleProvider = new GoogleAuthProvider();
    googleProvider.setCustomParameters({ prompt: 'select_account' });
    getRedirectResult(auth).catch(() => {});
  }
}

await bootstrapFirebase();

function mapAuthError(err) {
  const code = err?.code || '';
  if (code === 'auth/invalid-email') return 'အီးမေးလ် ပုံစံ မမှန်ကန်ပါ။';
  if (code === 'auth/user-not-found' || code === 'auth/invalid-credential') return 'အီးမေးလ် သို့မဟုတ် စကားဝှက် မမှန်ကန်ပါ။';
  if (code === 'auth/wrong-password') return 'စကားဝှက် မမှန်ကန်ပါ။';
  if (code === 'auth/email-already-in-use') return 'ဤအီးမေးလ်ဖြင့် အကောင့် ဖွင့်ပြီးသား ဖြစ်ပါသည်။';
  if (code === 'auth/weak-password') return 'စကားဝှက်သည် အနည်းဆုံး ၆ လုံး ရှိရပါမည်။';
  if (code === 'auth/popup-closed-by-user') return 'Google Login ဝင်းဒိုးကို ပိတ်လိုက်ပါသည်။';
  if (code === 'auth/unauthorized-domain') return 'Firebase Console ရှိ Authorized Domains ထဲတွင် ဤ Domain ကို ထည့်သွင်းပေးပါ။';
  if (code === 'auth/too-many-requests') return 'ကြိုးစားမှု များလွန်းနေပါသည်။ ခဏစောင့်ပြီး ပြန်စမ်းပါ။';
  return err?.message || 'အကောင့် ချိတ်ဆက်မှု မအောင်မြင်ပါ။';
}

function requireFirebase() {
  if (!isConfigured || !auth || !db) {
    throw new Error('Firebase Configuration မထည့်သွင်းရသေးပါ။ public/firebase-config.js တွင် သင့် Firebase Project အချက်အလက် ထည့်သွင်းပေးပါ။');
  }
}

function generatePermanentMemberId(uid) {
  const clean = String(uid || '00000000')
    .replace(/[^A-Za-z0-9]/g, '')
    .toUpperCase()
    .slice(0, 8)
    .padEnd(8, '0');
  return `VF-${clean.slice(0, 4)}-${clean.slice(4, 8)}`;
}

async function syncMemberDirectoryRecord(uid, memberId, { email, displayName, birthday, plan }) {
  if (!db || !uid || !memberId) return;
  try {
    const memberRef = doc(db, 'members', memberId);
    const memberSnap = await getDoc(memberRef);
    const basePayload = {
      memberId,
      uid,
      email: (email || '').slice(0, 254),
      displayName: (displayName || 'User').slice(0, 120),
      birthday: (birthday || '').slice(0, 16),
      proPriceMMK: 4000,
      updatedAt: serverTimestamp(),
    };
    if (!memberSnap.exists()) {
      basePayload.plan = 'free';
      basePayload.createdAt = serverTimestamp();
    } else if (memberSnap.data()?.plan) {
      basePayload.plan = memberSnap.data().plan;
    } else {
      basePayload.plan = plan === 'pro' ? 'pro' : 'free';
    }
    await setDoc(memberRef, basePayload, { merge: true });
  } catch {
    // Non-fatal
  }
}

async function syncUserProfile(user) {
  if (!db || !user) return null;
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    const provider = user.providerData?.[0]?.providerId || 'password';
    const existing = snap.exists() ? snap.data() : null;

    // Permanent Member ID: once assigned in Firestore, it NEVER changes for this account
    const memberId = existing?.memberId || generatePermanentMemberId(user.uid);
    const displayName = (existing?.displayName || user.displayName || user.email?.split('@')[0] || 'User').slice(0, 120);
    const email = (user.email || '').slice(0, 254);
    const birthday = existing?.birthday || '';

    const payload = {
      memberId,
      displayName,
      email,
      photoURL: (existing?.photoURL || user.photoURL || '').slice(0, 80000),
      provider: provider.slice(0, 40),
      birthday,
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) {
      payload.plan = 'free';
      payload.createdAt = serverTimestamp();
    }
    await setDoc(ref, payload, { merge: true });

    // Also store/sync in top-level `members/{memberId}` collection for future Pro activation lookup
    await syncMemberDirectoryRecord(user.uid, memberId, {
      email,
      displayName,
      birthday,
      plan: existing?.plan || 'free',
    });

    return { ...existing, ...payload };
  } catch {
    return null;
  }
}

window.VoiceFUAuth = {
  isConfigured,

  onAuthChange(callback) {
    if (!auth) {
      callback(null);
      return () => {};
    }
    return onAuthStateChanged(auth, async (user) => {
      if (user) {
        await syncUserProfile(user);
      }
      callback(user);
    });
  },

  async signInWithGoogle() {
    requireFirebase();
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await syncUserProfile(cred.user);
      return cred.user;
    } catch (err) {
      if (err?.code === 'auth/popup-blocked') {
        await signInWithRedirect(auth, googleProvider);
        return null;
      }
      throw new Error(mapAuthError(err));
    }
  },

  async signInEmail(email, password) {
    requireFirebase();
    try {
      const cred = await signInWithEmailAndPassword(auth, email, password);
      await syncUserProfile(cred.user);
      return cred.user;
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  },

  async signUpEmail(name, email, password) {
    requireFirebase();
    try {
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name) {
        await updateProfile(cred.user, { displayName: name.slice(0, 120) });
      }
      await syncUserProfile(cred.user);
      return cred.user;
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  },

  async resetPassword(email) {
    requireFirebase();
    try {
      await sendPasswordResetEmail(auth, email);
    } catch (err) {
      throw new Error(mapAuthError(err));
    }
  },

  async logout() {
    if (!auth) return;
    await signOut(auth);
  },

  // ==================== FIRESTORE USER PROFILE ====================
  async getUserProfile(uid) {
    if (!db || !uid) return null;
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? snap.data() : null;
  },

  async saveUserProfile(uid, { displayName, birthday, photoURL }) {
    requireFirebase();
    const user = auth.currentUser;
    const cleanName = String(displayName || '').trim().slice(0, 120);
    if (!cleanName) throw new Error('အမည် ထည့်သွင်းပေးပါ။');
    const cleanBirthday = String(birthday || '').trim();
    if (cleanBirthday && !/^\d{4}-\d{2}-\d{2}$/.test(cleanBirthday)) {
      throw new Error('မွေးနေ့ ပုံစံ မမှန်ကန်ပါ။');
    }
    const cleanPhoto = String(photoURL || '').trim().slice(0, 80000);

    // Update Firebase Auth displayName (and photoURL only if it's an http(s) URL)
    if (user) {
      const authUpdate = { displayName: cleanName };
      if (!cleanPhoto || /^https?:\/\//i.test(cleanPhoto)) {
        authUpdate.photoURL = cleanPhoto || null;
      }
      await updateProfile(user, authUpdate).catch(() => {});
    }

    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    const existing = snap.exists() ? snap.data() : null;
    const memberId = existing?.memberId || generatePermanentMemberId(uid);

    await setDoc(
      ref,
      {
        memberId,
        displayName: cleanName,
        birthday: cleanBirthday,
        photoURL: cleanPhoto,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );

    // Keep `members/{memberId}` directory synced with latest displayName & birthday
    await syncMemberDirectoryRecord(uid, memberId, {
      email: existing?.email || user?.email || '',
      displayName: cleanName,
      birthday: cleanBirthday,
      plan: existing?.plan || 'free',
    });

    return { memberId, displayName: cleanName, birthday: cleanBirthday, photoURL: cleanPhoto };
  },

  // ==================== FIRESTORE HISTORY ====================
  async loadHistory(uid) {
    if (!db || !uid) return [];
    const q = query(
      collection(db, 'users', uid, 'history'),
      orderBy('createdAt', 'desc'),
      limit(200)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      const ts = data.createdAt?.toDate ? data.createdAt.toDate() : new Date();
      return {
        id: d.id,
        fromCloud: true,
        type: data.type || 'tts',
        text: data.text || '',
        spokenText: data.spokenText || data.text || '',
        translated: Boolean(data.translated),
        profileName: data.profileName || 'Jarlab Voice',
        voiceName: data.voiceName || 'Voice',
        emotion: data.emotion || 'neutral',
        language: data.language || '',
        speed: Number(data.speed) || 1.0,
        effectPreset: data.effectPreset || 'none',
        createdAtMs: ts.getTime(),
        dateStr: ts.toLocaleDateString('en-GB', { year: 'numeric', month: 'short', day: '2-digit' }),
        timeStr: ts.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        time: ts.toLocaleTimeString(),
      };
    });
  },

  async saveHistory(uid, item) {
    if (!db || !uid) return null;
    const docRef = await addDoc(collection(db, 'users', uid, 'history'), {
      type: item.type === 'stt' ? 'stt' : 'tts',
      text: String(item.text || '').slice(0, 10000),
      spokenText: String(item.spokenText || item.text || '').slice(0, 10000),
      translated: Boolean(item.translated),
      profileName: String(item.profileName || 'Jarlab Voice').slice(0, 80),
      voiceName: String(item.voiceName || 'Voice').slice(0, 120),
      emotion: String(item.emotion || 'neutral').slice(0, 60),
      language: String(item.language || '').slice(0, 40),
      speed: Math.min(2.0, Math.max(0.5, Number(item.speed) || 1.0)),
      effectPreset: String(item.effectPreset || 'none').slice(0, 40),
      createdAt: serverTimestamp(),
    });
    return docRef.id;
  },

  async deleteHistory(uid, docId) {
    if (!db || !uid || !docId) return;
    await deleteDoc(doc(db, 'users', uid, 'history', docId));
  },

  async clearHistory(uid) {
    if (!db || !uid) return;
    const snap = await getDocs(collection(db, 'users', uid, 'history'));
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  },

  // ==================== FIRESTORE USER STORE (PREFERENCES & SAVED SCRIPTS) ====================
  async loadStore(uid) {
    if (!db || !uid) return { preferences: null, scripts: [] };
    const snap = await getDocs(collection(db, 'users', uid, 'store'));
    let preferences = null;
    const scripts = [];
    snap.docs.forEach((d) => {
      const data = d.data();
      if (d.id === 'preferences' || data.kind === 'preferences') {
        preferences = data.settings || null;
      } else {
        scripts.push({
          id: d.id,
          kind: data.kind || 'script',
          title: data.title || 'Saved Script',
          text: data.text || '',
          settings: data.settings || {},
        });
      }
    });
    return { preferences, scripts };
  },

  async savePreferences(uid, settings) {
    if (!db || !uid) return;
    const ref = doc(db, 'users', uid, 'store', 'preferences');
    const snap = await getDoc(ref);
    const payload = {
      kind: 'preferences',
      title: 'User Preferences',
      settings,
      updatedAt: serverTimestamp(),
    };
    if (!snap.exists()) payload.createdAt = serverTimestamp();
    await setDoc(ref, payload, { merge: true });
  },

  async saveScript(uid, title, text, settings = {}) {
    if (!db || !uid) return null;
    const docRef = await addDoc(collection(db, 'users', uid, 'store'), {
      kind: 'script',
      title: String(title || 'Saved Script').slice(0, 120),
      text: String(text || '').slice(0, 10000),
      settings,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docRef.id;
  },

  async deleteStoreItem(uid, itemId) {
    if (!db || !uid || !itemId) return;
    await deleteDoc(doc(db, 'users', uid, 'store', itemId));
  },
};

window.dispatchEvent(new CustomEvent('voicefu-firebase-ready'));
