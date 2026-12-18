import * as Haptics from 'expo-haptics';

// Small taps that make Razzi feel physical. Failures (simulators, haptics off) are ignored.
const quiet = (p: Promise<void>) => void p.catch(() => {});

export const haptics = {
  /** Any button press. */
  tap: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)),
  /** Switching tabs or segments. */
  select: () => quiet(Haptics.selectionAsync()),
  /** The shutter. */
  snap: () => quiet(Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)),
  /** Likes, saves, approvals. */
  success: () => quiet(Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)),
};
