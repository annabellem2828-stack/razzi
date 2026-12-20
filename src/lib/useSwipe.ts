import { useRef } from 'react';
import { PanResponder } from 'react-native';

/**
 * Swipe left or right anywhere on a screen to move between its tabs. Only claims
 * the touch once it is clearly sideways, so vertical scrolling and taps still work.
 */
export function useSwipe(onLeft: () => void, onRight: () => void) {
  const fns = useRef({ onLeft, onRight });
  fns.current = { onLeft, onRight };
  return useRef(
    PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 24 && Math.abs(g.dx) > Math.abs(g.dy) * 2,
      onPanResponderTerminationRequest: () => true,
      onPanResponderRelease: (_, g) => {
        if (g.dx < -50 || g.vx < -0.5) fns.current.onLeft();
        else if (g.dx > 50 || g.vx > 0.5) fns.current.onRight();
      },
    }),
  ).current.panHandlers;
}
