import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';
import { Image } from 'expo-image';

import { fonts } from './ui';

const INK = '#1C1C1C';
const MUTED = '#6B6E66';
const ease = Easing.bezier(0.2, 0.8, 0.2, 1);

/** Every slide's picture sits in the same box, so nothing jumps between slides. */
export const VISUAL_HEIGHT = 320;

/** Slide 1: a photo of you tilts in like a print, then its "@you by @theo" tag pops up. */
export function SnapVisual({ photo }: { photo: number }) {
  const t = useRef(new Animated.Value(0)).current;
  const tag = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.sequence([
      Animated.timing(t, { toValue: 1, duration: 700, easing: ease, useNativeDriver: true }),
      Animated.timing(tag, { toValue: 1, duration: 360, easing: ease, useNativeDriver: true }),
    ]).start();
  }, [t, tag]);
  return (
    <View style={s.box}>
      <Animated.View
        style={[
          s.print,
          {
            opacity: t,
            transform: [
              { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) },
              { rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['-9deg', '-2.5deg'] }) },
              { scale: t.interpolate({ inputRange: [0, 1], outputRange: [0.94, 1] }) },
            ],
          },
        ]}>
        <Image source={photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} />
        <Animated.View
          style={[s.tag, { opacity: tag, transform: [{ translateY: tag.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
          <Text style={s.tagText}>
            @you <Text style={{ fontWeight: '500', color: MUTED }}>by</Text> @theo
          </Text>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

/** Slide 2: the real approve card slides up, and Approve gently pulses like it's being tapped. */
export function ApproveVisual({ photo }: { photo: number }) {
  const t = useRef(new Animated.Value(0)).current;
  const tap = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 600, easing: ease, useNativeDriver: true }).start();
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(1300),
        Animated.timing(tap, { toValue: 1, duration: 140, useNativeDriver: true }),
        Animated.timing(tap, { toValue: 0, duration: 260, easing: Easing.out(Easing.back(3)), useNativeDriver: true }),
        Animated.delay(700),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [t, tap]);
  return (
    <View style={s.box}>
      <Animated.View
        style={[s.card, { opacity: t, transform: [{ translateY: t.interpolate({ inputRange: [0, 1], outputRange: [22, 0] }) }] }]}>
        <Image source={photo} style={s.cardPhoto} contentFit="cover" transition={180} />
        <View style={s.cardRow}>
          <Text style={s.cardBy}>
            taken by <Text style={{ fontWeight: '700' }}>@ava</Text>
          </Text>
          <Text style={s.cardWhen}>just now</Text>
        </View>
        <View style={s.buttons}>
          <View style={[s.btn, s.btnQuiet]}>
            <Text style={s.btnQuietText}>Decline</Text>
          </View>
          <Animated.View style={[s.btn, s.btnOn, { transform: [{ scale: tap.interpolate({ inputRange: [0, 1], outputRange: [1, 0.93] }) }] }]}>
            <Text style={s.btnOnText}>Approve</Text>
          </Animated.View>
        </View>
      </Animated.View>
    </View>
  );
}

/** Slide 3: two roll cards, like the ones on profiles, slide in one after the other. */
export function RollsVisual({ rolls }: { rolls: { name: string; count: number; meta: string; photos: number[] }[] }) {
  const anims = useRef(rolls.map(() => new Animated.Value(0))).current;
  useEffect(() => {
    Animated.stagger(
      150,
      anims.map((a) => Animated.timing(a, { toValue: 1, duration: 700, easing: ease, useNativeDriver: true })),
    ).start();
  }, [anims]);
  return (
    <View style={[s.box, { alignItems: 'stretch', gap: 22 }]}>
      {rolls.map((r, i) => (
        <View key={r.name} style={{ gap: 6 }}>
          <Animated.View
            style={[
              s.strip,
              { opacity: anims[i], transform: [{ translateX: anims[i].interpolate({ inputRange: [0, 1], outputRange: [60, 0] }) }] },
            ]}>
            <Holes />
            <View style={s.frames}>
              {r.photos.map((p, j) => (
                <Image key={j} source={p} style={s.frame} contentFit="cover" transition={180} />
              ))}
            </View>
            <Holes />
          </Animated.View>
          <View style={s.rollRow}>
            <Text style={s.rollName}>{r.name}</Text>
            <Text style={s.rollCount}>{r.count} photos</Text>
          </View>
          <Text style={s.rollMeta}>{r.meta}</Text>
        </View>
      ))}
    </View>
  );
}

function Holes() {
  return (
    <View style={s.holes}>
      {Array.from({ length: 22 }, (_, i) => (
        <View key={i} style={s.hole} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  box: { height: VISUAL_HEIGHT, alignSelf: 'stretch', alignItems: 'center', justifyContent: 'center' },
  print: {
    height: 300,
    aspectRatio: 3 / 4,
    borderRadius: 18,
    borderWidth: 8,
    borderColor: '#FFFFFF',
    overflow: 'hidden',
    backgroundColor: '#2A2724',
    shadowColor: '#28201A',
    shadowOpacity: 0.2,
    shadowRadius: 17,
    shadowOffset: { width: 0, height: 18 },
  },
  tag: {
    position: 'absolute',
    left: 10,
    bottom: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    paddingVertical: 7,
    paddingHorizontal: 11,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 4 },
  },
  tagText: { color: INK, fontSize: 15, fontWeight: '800' },
  card: {
    width: '100%',
    maxWidth: 300,
    backgroundColor: '#FBFAF8',
    borderWidth: 1,
    borderColor: '#ECE7E0',
    borderRadius: 26,
    padding: 10,
    gap: 9,
    shadowColor: '#28201A',
    shadowOpacity: 0.12,
    shadowRadius: 15,
    shadowOffset: { width: 0, height: 14 },
  },
  cardPhoto: { height: 196, borderRadius: 18, backgroundColor: '#2A2724' },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 4 },
  cardBy: { fontFamily: fonts.serif, fontSize: 17, color: INK },
  cardWhen: { color: MUTED, fontSize: 12 },
  buttons: { flexDirection: 'row', gap: 8 },
  btn: { flex: 1, minHeight: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btnQuiet: { borderWidth: 1, borderColor: '#D6D0C8' },
  btnQuietText: { color: INK, fontWeight: '700', fontSize: 15 },
  btnOn: { backgroundColor: '#7A64C0' },
  btnOnText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  strip: { backgroundColor: '#1F1D1B', borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4, gap: 4, overflow: 'hidden' },
  holes: { flexDirection: 'row', justifyContent: 'space-between' },
  hole: { width: 6, height: 5, borderRadius: 1, backgroundColor: 'rgba(245,242,238,0.8)' },
  frames: { flexDirection: 'row', gap: 6 },
  frame: { flex: 1, height: 58, borderRadius: 4, backgroundColor: '#2A2724' },
  rollRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 2 },
  rollName: { fontFamily: fonts.serif, fontSize: 21, color: INK },
  rollCount: { color: MUTED, fontSize: 13 },
  rollMeta: { color: MUTED, fontSize: 13, paddingHorizontal: 2, marginTop: -4 },
});
