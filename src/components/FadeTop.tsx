import { LinearGradient } from 'expo-linear-gradient';

import { colors } from './ui';

/**
 * Lay over the top of a scrolling list: content fades out softly as it scrolls
 * up under the header, instead of being cut off at a hard line.
 */
export function FadeTop({ height = 30, color = colors.bg }: { height?: number; color?: string }) {
  return (
    <LinearGradient
      pointerEvents="none"
      colors={[color, color + '00']}
      style={{ position: 'absolute', top: 0, left: 0, right: 0, height }}
    />
  );
}
