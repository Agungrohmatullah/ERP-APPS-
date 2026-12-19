import { useCallback, useEffect, useRef, useState } from 'react';

export interface UseFormDraftOptions {
  exclude?: string[];
}

export interface UseFormDraftResult<T extends Record<string, any>> {
  values: T;
  setValues: React.Dispatch<React.SetStateAction<T>>;
  clearDraft: () => void;
  isRestored: boolean;
}

function stripExcluded<T extends Record<string, any>>(
  data: T,
  exclude: string[]
): Record<string, any> {
  if (exclude.length === 0) return data;
  const copy: Record<string, any> = {};
  for (const key of Object.keys(data)) {
    if (!exclude.includes(key)) {
      copy[key] = data[key];
    }
  }
  return copy;
}

function readInitialDraft<T extends Record<string, any>>(
  key: string,
  initialValues: T
): { values: T; restored: boolean } {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return { values: initialValues, restored: false };
    }
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      return { values: initialValues, restored: false };
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { values: initialValues, restored: false };
    }
    return {
      values: { ...initialValues, ...parsed },
      restored: true,
    };
  } catch {
    return { values: initialValues, restored: false };
  }
}

export function useFormDraft<T extends Record<string, any>>(
  key: string,
  initialValues: T,
  { exclude = [] }: UseFormDraftOptions = {}
): UseFormDraftResult<T> {
  const excludeKey = exclude.join('\0');
  const excludeRef = useRef<string[]>(exclude);
  excludeRef.current = exclude;

  const initialStateRef = useRef<{ values: T; restored: boolean } | null>(null);
  if (initialStateRef.current === null) {
    initialStateRef.current = readInitialDraft(key, initialValues);
  }

  const [values, setValuesState] = useState<T>(initialStateRef.current.values);
  const [isRestored, setIsRestored] = useState<boolean>(initialStateRef.current.restored);

  const hasMountedRef = useRef(false);
  const skipNextWriteRef = useRef(false);

  // Keep isRestored true for the initial restored render only.
  useEffect(() => {
    if (isRestored) {
      setIsRestored(false);
    }
  }, [isRestored]);

  // Persist to localStorage on every values change after initial mount.
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }
    if (skipNextWriteRef.current) {
      skipNextWriteRef.current = false;
      return;
    }
    try {
      if (typeof window === 'undefined' || !window.localStorage) return;
      const payload = stripExcluded(values, excludeRef.current);
      window.localStorage.setItem(key, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or serialization errors so the form keeps working.
    }
  }, [key, values, excludeKey]);

  const setValues: React.Dispatch<React.SetStateAction<T>> = useCallback((action) => {
    skipNextWriteRef.current = false;
    setValuesState(action);
  }, []);

  const clearDraft = useCallback(() => {
    skipNextWriteRef.current = true;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.removeItem(key);
      }
    } catch {
      // Ignore storage removal errors.
    }
  }, [key]);

  return { values, setValues, clearDraft, isRestored };
}
