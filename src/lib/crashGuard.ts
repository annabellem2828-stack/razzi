/**
 * Catches JavaScript errors that would otherwise close the app, and shows them on screen instead,
 * so we can see what went wrong (and the app doesn't just vanish).
 */
import { useSyncExternalStore } from 'react';

export type CaughtError = { message: string; stack: string; fatal: boolean };

let caught: CaughtError | null = null;
const listeners = new Set<() => void>();

function set(e: CaughtError | null) {
  caught = e;
  listeners.forEach((l) => l());
}

export function describe(error: unknown): { message: string; stack: string } {
  if (error instanceof Error) return { message: `${error.name}: ${error.message}`, stack: error.stack ?? '' };
  try {
    return { message: String(error), stack: '' };
  } catch {
    return { message: 'Unknown error', stack: '' };
  }
}

const g = globalThis as any;
if (g.ErrorUtils?.setGlobalHandler && !g.__razziCrashGuard) {
  g.__razziCrashGuard = true;
  const original = g.ErrorUtils.getGlobalHandler?.();
  g.ErrorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
    const d = describe(error);
    console.error('Caught app error', d.message, d.stack);
    if (isFatal) {
      // Show it instead of closing the app.
      set({ ...d, fatal: true });
      return;
    }
    original?.(error, isFatal);
  });
}

export function useCaughtError() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => caught,
  );
}

export function clearCaughtError() {
  set(null);
}
