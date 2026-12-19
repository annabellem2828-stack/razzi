import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * The new-user walkthrough. It is queued once, when someone finishes setting up
 * a brand-new account, and can be replayed from Settings. Logging in to an
 * existing account never queues it.
 */
const key = (userId: string) => `razzi.tour.pending.${userId}`;
const listeners = new Set<() => void>();

export async function queueTour(userId: string) {
  await AsyncStorage.setItem(key(userId), '1');
  listeners.forEach((l) => l());
}

export async function isTourQueued(userId: string) {
  return (await AsyncStorage.getItem(key(userId))) === '1';
}

export async function finishTour(userId: string) {
  await AsyncStorage.removeItem(key(userId));
}

/** Calls `fn` whenever the tour is queued again (e.g. "Take the tour again"). */
export function onTourQueued(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
