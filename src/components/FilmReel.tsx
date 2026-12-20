import { useEffect, useRef } from 'react';
import { Animated, Easing, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

const INK = '#1C1C1C';
const FACE = '#2A2724';
const RIM = '#3A3632';
const LILAC = '#B9A6E8';
const PAGE = '#F5F2EE';

/**
 * Razzi's loading symbol: a spinning movie reel with spoke windows, and
 * (optionally) a strip of film trailing off it.
 */
export function FilmReel({
  size = 44,
  color = INK,
  holeColor = PAGE,
  tail = false,
}: {
  size?: number;
  /** The reel's body. */
  color?: string;
  /** What shows through the windows: the colour behind the reel. */
  holeColor?: string;
  /** Show the strip of film trailing off the bottom. */
  tail?: boolean;
}) {
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const dark = color === INK;
  const u = size / 60; // drawn on a 60-unit grid
  const circle = (cx: number, cy: number, r: number, style: object) => ({
    position: 'absolute' as const,
    left: (cx - r) * u,
    top: (cy - r) * u,
    width: 2 * r * u,
    height: 2 * r * u,
    borderRadius: r * u,
    ...style,
  });
  const holes = Array.from({ length: 5 }, (_, k) => {
    const a = ((90 + 72 * k) * Math.PI) / 180;
    return circle(30 + 12.5 * Math.cos(a), 30 - 12.5 * Math.sin(a), 6.2, { backgroundColor: holeColor });
  });
  const tailW = 48 * u;
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel="Loading"
      style={{ width: tail ? size * 1.3 : size, height: tail ? size * 1.04 : size, alignSelf: 'center' }}>
      {tail ? (
        <View
          style={{
            position: 'absolute',
            left: 30 * u,
            top: 49 * u,
            width: tailW,
            height: 12 * u,
            backgroundColor: '#1F1D1B',
            justifyContent: 'space-between',
            paddingVertical: 1.5 * u,
            paddingLeft: 4 * u,
          }}>
          {[0, 1, 2].map((row) => (
            <View key={row} style={{ flexDirection: 'row', gap: (row === 1 ? 2 : 3.5) * u }}>
              {Array.from({ length: 6 }, (_, i) => (
                <View
                  key={i}
                  style={{
                    width: (row === 1 ? 5 : 3.5) * u,
                    height: (row === 1 ? 3.4 : 2.2) * u,
                    borderRadius: 0.6 * u,
                    backgroundColor: row === 1 ? '#8A6A4A' : '#FFFFFF',
                  }}
                />
              ))}
            </View>
          ))}
          {/* The film fades away at its end instead of stopping at a hard edge. */}
          <LinearGradient
            pointerEvents="none"
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            colors={[holeColor + '00', holeColor + '00', holeColor]}
            locations={[0, 0.5, 0.96]}
            style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}
          />
        </View>
      ) : null}
      <Animated.View style={{ position: 'absolute', left: 0, top: 0, width: size, height: size, transform: [{ rotate }] }}>
        <View style={circle(30, 30, 29, { backgroundColor: color })} />
        <View style={circle(30, 30, 26.5, { borderWidth: 1.2 * u, borderColor: dark ? RIM : holeColor + '55' })} />
        <View style={circle(30, 30, 21, { backgroundColor: dark ? FACE : color })} />
        {holes.map((h, i) => (
          <View key={i} style={h} />
        ))}
        <View style={circle(30, 30, 7.5, { backgroundColor: color, borderWidth: u, borderColor: dark ? RIM : holeColor + '55' })} />
        <View style={circle(30, 30, 3, { backgroundColor: dark ? LILAC : holeColor })} />
      </Animated.View>
    </View>
  );
}
