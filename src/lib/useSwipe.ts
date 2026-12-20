import { useRef } from 'react';
import type { GestureResponderEvent } from 'react-native';

/**
 * Swipe left or right anywhere on a screen to move between its tabs.
 *
 * Uses raw touch events instead of the responder system, so it still works over
 * scrolling lists and buttons (a scroll view can take over a touch, but the
 * touch events still reach us, ending in a cancel). Only a clearly sideways
 * swipe counts, so vertical scrolling and taps are left alone.
 */
export function useSwipe(onLeft: () => void, onRight: () => void) {
  const fns = useRef({ onLeft, onRight });
  fns.current = { onLeft, onRight };
  const t = useRef<{ x: number; y: number; lx: number; ly: number; at: number } | null>(null);
  const handlers = useRef({
    onTouchStart: (e: GestureResponderEvent) => {
      if (e.nativeEvent.touches.length > 1) {
        t.current = null;
        return;
      }
      const { pageX, pageY } = e.nativeEvent;
      t.current = { x: pageX, y: pageY, lx: pageX, ly: pageY, at: Date.now() };
    },
    onTouchMove: (e: GestureResponderEvent) => {
      if (!t.current) return;
      t.current.lx = e.nativeEvent.pageX;
      t.current.ly = e.nativeEvent.pageY;
    },
    onTouchEnd: (e: GestureResponderEvent) => {
      if (t.current) {
        t.current.lx = e.nativeEvent.pageX;
        t.current.ly = e.nativeEvent.pageY;
      }
      finish();
    },
    onTouchCancel: () => finish(),
  }).current;
  function finish() {
    const s = t.current;
    t.current = null;
    if (!s) return;
    const dx = s.lx - s.x;
    const dy = s.ly - s.y;
    const fast = Date.now() - s.at < 300;
    if (Math.abs(dx) < (fast ? 40 : 60) || Math.abs(dx) < Math.abs(dy) * 1.8) return;
    if (dx < 0) fns.current.onLeft();
    else fns.current.onRight();
  }
  return handlers;
}
