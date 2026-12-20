import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import {
  signInWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  onAuthStateChanged,
  setPersistence,
  browserSessionPersistence
} from "firebase/auth";
import { doc, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [firebaseUser, setFirebaseUser] = useState(undefined); // undefined = loading, null = signed out
  const [profile, setProfile] = useState(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [authError, setAuthError] = useState(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setFirebaseUser(u);
      if (!u) setProfile(null);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!firebaseUser) return;
    setProfileLoading(true);
    const ref = doc(db, "users", firebaseUser.uid);
    const unsub = onSnapshot(
      ref,
      (snap) => {
        setProfile(snap.exists() ? { uid: firebaseUser.uid, ...snap.data() } : null);
        setProfileLoading(false);
      },
      () => setProfileLoading(false)
    );
    return unsub;
  }, [firebaseUser]);

  const login = useCallback(async (email, password) => {
    setAuthError(null);
    try {
      // Force Firebase to keep the login session strictly within the current browser tab
      await setPersistence(auth, browserSessionPersistence);
      
      await signInWithEmailAndPassword(auth, email.trim(), password);
      return true;
    } catch (err) {
      const messages = {
        "auth/invalid-credential": "That email or password doesn't match our records.",
        "auth/invalid-email": "That doesn't look like a valid email address.",
        "auth/user-disabled": "This account has been deactivated. Contact the school office.",
        "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
      };
      setAuthError(messages[err.code] || "Couldn't sign you in. Please try again.");
      return false;
    }
  }, []);

  const resetPassword = useCallback(async (email) => {
    try {
      await sendPasswordResetEmail(auth, email.trim());
      return { success: true };
    } catch (err) {
      return { success: false, message: "Couldn't send a reset email for that address." };
    }
  }, []);

  const logout = useCallback(() => signOut(auth), []);

  const value = {
    firebaseUser,
    profile,
    isAuthenticated: !!firebaseUser && !!profile,
    loading: firebaseUser === undefined || (!!firebaseUser && profileLoading && !profile),
    authError,
    setAuthError,
    login,
    logout,
    resetPassword,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}