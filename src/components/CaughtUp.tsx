import { LinearGradient } from 'expo-linear-gradient';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { colors, fonts } from './ui';

const PHOTOS = [
  require('../../assets/welcome/snow.jpg'),
  require('../../assets/welcome/bed.jpg'),
  require('../../assets/welcome/beanie.jpg'),
  require('../../assets/welcome/room.jpg'),
  require('../../assets/welcome/garden.jpg'),
  require('../../assets/welcome/hike.jpg'),
  require('../../assets/welcome/party.jpg'),
  require('../../assets/welcome/trail.jpg'),
];
const FRAME_W = 104;
const GAP = 8;
const STRIP_W = PHOTOS.length * (FRAME_W + GAP);

/** One slowly drifting strip of warm film frames. Two copies side by side make it loop without a jump. */
function Strip({ offset, duration, reverse }: { offset: number; duration: number; reverse?: boolean }) {
  const x = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(x, { toValue: 1, duration, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [x, duration]);
  const translateX = x.interpolate({ inputRange: [0, 1], outputRange: reverse ? [-STRIP_W, 0] : [0, -STRIP_W] });
  const frames = [...PHOTOS.slice(offset), ...PHOTOS.slice(0, offset)];
  return (
    <View style={s.tilt}>
      <Animated.View style={[s.strip, { transform: [{ translateX }] }]}>
        {[...frames, ...frames].map((p, i) => (
          <View key={i} style={{ gap: 5 }}>
            <View style={s.frame}>
              <Image source={p} style={StyleSheet.absoluteFill} contentFit="cover" />
              <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(200,110,40,0.28)' }]} />
            </View>
            <Text style={s.num}>▸ {10 + offset + (i % PHOTOS.length)}{i % 2 ? 'A' : ''}</Text>
          </View>
        ))}
      </Animated.View>
    </View>
  );
}

/** The empty inbox: drifting film strips that blend into the page, and "all caught up." */
export function CaughtUp({ compact, small }: { compact?: boolean; small?: boolean }) {
  // Just the words, small: for when there's still something on the page.
  if (small) {
    return (
      <Text style={s.small}>
        all caught up<Text style={s.dot}>.</Text>
      </Text>
    );
  }
  return (
    <View style={s.wrap}>
      <View style={[s.art, compact && { height: 210 }]}>
        <Strip offset={0} duration={38000} />
        <Strip offset={3} duration={46000} reverse />
        {compact ? null : <Strip offset={5} duration={42000} />}
        {/* soft edges so the strips melt into the page */}
        <LinearGradient pointerEvents="none" colors={[colors.bg, colors.bg + '00', colors.bg + '00', colors.bg]} locations={[0, 0.25, 0.7, 1]} style={StyleSheet.absoluteFill} />
        <LinearGradient pointerEvents="none" start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} colors={[colors.bg, colors.bg + '00', colors.bg + '00', colors.bg]} locations={[0, 0.1, 0.9, 1]} style={StyleSheet.absoluteFill} />
      </View>
      <Text style={s.title}>
        all caught <Text style={s.mark}>up</Text>
        <Text style={s.dot}>.</Text>
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { marginHorizontal: -20, marginTop: 4 },
  art: { height: 300, overflow: 'hidden', justifyContent: 'center', gap: 22, opacity: 0.92 },
  tilt: { transform: [{ rotate: '-7deg' }], marginHorizontal: -60 },
  strip: { flexDirection: 'row', gap: GAP, backgroundColor: '#1F1D1B', paddingVertical: 8, paddingHorizontal: 4, width: STRIP_W * 2 + 8 },
  frame: { width: FRAME_W, height: 74, borderRadius: 3, overflow: 'hidden', backgroundColor: '#3A3632' },
  num: { fontFamily: 'Menlo', fontSize: 9, letterSpacing: 1, color: '#E8A25A' },
  title: { paddingHorizontal: 28, marginTop: -6, fontFamily: fonts.serifItalic, fontSize: 36, lineHeight: 42, letterSpacing: -1.2, color: colors.text },
  mark: { backgroundColor: '#DDD3F3' },
  small: { textAlign: 'center', fontFamily: fonts.serifItalic, fontSize: 20, color: colors.muted, paddingVertical: 18 },
  dot: { fontFamily: fonts.serif, color: '#A99BCB' },
});
