"use client";
import { User, onAuthStateChanged } from "firebase/auth";
import { QueryConstraint, collection, doc, getDocs, limit, onSnapshot, query } from "firebase/firestore";
import { DependencyList, useEffect, useMemo, useState } from "react";
import { fbAuth, fbDb } from "./firebase-client";

export interface AuthState {
  user: User | null;
  isAdmin: boolean;
  loading: boolean;
}

export function useAuthState(): AuthState {
  const [state, setState] = useState<AuthState>({ user: null, isAdmin: false, loading: true });
  useEffect(() => {
    return onAuthStateChanged(fbAuth(), async (user) => {
      if (!user) return setState({ user: null, isAdmin: false, loading: false });
      // Adminrecht = Firestore-Regel erlaubt das Lesen des Protokolls (nur verifizierte Admin-E-Mail)
      let isAdmin = false;
      try {
        await getDocs(query(collection(fbDb(), "auditLog"), limit(1)));
        isAdmin = true;
      } catch {
        isAdmin = false;
      }
      setState({ user, isAdmin, loading: false });
    });
  }, []);
  return state;
}

export interface Live<T> {
  data: T[];
  loading: boolean;
  error: string | null;
}

/** Echtzeit-Abo einer Sammlung. constraints() wird bei Änderung von deps neu aufgebaut. */
export function useCollection<T extends { id: string }>(
  path: string,
  constraints: () => QueryConstraint[] = () => [],
  deps: DependencyList = [],
  enabled = true,
  idField = "id",
): Live<T> {
  const [state, setState] = useState<Live<T>>({ data: [], loading: true, error: null });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const build = useMemo(() => constraints, deps);
  useEffect(() => {
    if (!enabled) return;
    setState((s) => ({ ...s, loading: true }));
    const q = query(collection(fbDb(), path), ...build());
    return onSnapshot(
      q,
      (snap) => setState({ data: snap.docs.map((d) => ({ ...(d.data() as object), [idField]: d.id }) as T), loading: false, error: null }),
      (err) => setState({ data: [], loading: false, error: err.message }),
    );
  }, [path, build, enabled]);
  return state;
}

export function useDocument<T>(path: string, enabled = true): { data: T | null; loading: boolean } {
  const [state, setState] = useState<{ data: T | null; loading: boolean }>({ data: null, loading: true });
  useEffect(() => {
    if (!enabled) return;
    return onSnapshot(
      doc(fbDb(), path),
      (snap) => setState({ data: snap.exists() ? (snap.data() as T) : null, loading: false }),
      () => setState({ data: null, loading: false }),
    );
  }, [path, enabled]);
  return state;
}
