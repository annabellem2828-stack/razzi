import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useMyId } from '../lib/auth';
import { haptics } from '../lib/haptics';
import { finishTour, isTourQueued, onTourQueued } from '../lib/tour';
import { colors, fonts } from './ui';

/** `up`: the card sits at the top of the screen and points at the roll button instead of a tab. */
type Step = { tab: number; route: string; title: string; body: string; up?: boolean };

const STEPS: Step[] = [
  {
    tab: 0,
    route: '/(tabs)',
    title: 'snap a friend',
    body: 'Take a photo or video of someone you follow and tag them. It has to be taken in the moment.',
  },
  {
    tab: 0,
    route: '/(tabs)',
    title: 'make a roll',
    up: true,
    body: 'Tap roll at the top left to turn any photos into an album, from film scans to your camera roll. It goes on your profile.',
  },
  {
    tab: 1,
    route: '/(tabs)/inbox',
    title: 'you decide',
    body: 'When a friend razzis you, it lands here first. Nothing shows on your profile until you approve it.',
  },
  {
    tab: 2,
    route: '/(tabs)/feed',
    title: 'your people',
    body: 'See the razzis and rolls from people you follow.',
  },
  {
    tab: 3,
    route: '/(tabs)/chats',
    title: 'say hi',
    body: 'Message friends. Razzis you send each other show up in the chat too.',
  },
  {
    tab: 4,
    route: '/(tabs)/profile',
    title: 'you, by them',
    body: "Your profile has two sides: razzis other people took of you, and the rolls you've added yourself.",
  },
];

/**
 * The walkthrough card, drawn just above the tab bar with a little pointer at
 * the tab it talks about. Each step opens its tab behind the card.
 */
export function Tour({ slot, tabIndex }: { slot: number; tabIndex: number }) {
  const insets = useSafeAreaInsets();
  const myId = useMyId();
  const [step, setStep] = useState<number | null>(null);
  const fade = useRef(new Animated.Value(0)).current;
  const pointer = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    let live = true;
    const check = () =>
      isTourQueued(myId).then((q) => {
        if (live && q) setStep(0);
      });
    void check();
    const off = onTourQueued(check);
    return () => {
      live = false;
      off();
    };
  }, [myId]);

  useEffect(() => {
    if (step == null) return;
    router.navigate(STEPS[step].route as never);
    fade.setValue(0);
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
      Animated.timing(pointer, {
        toValue: STEPS[step].tab,
        duration: 380,
        easing: Easing.bezier(0.2, 0.8, 0.2, 1),
        useNativeDriver: true,
      }),
    ]).start();
  }, [step, fade, pointer]);

  // If they tap a different tab mid-tour, jump to that tab's step instead of leaving the card stranded.
  useEffect(() => {
    if (step == null || STEPS[step].tab === tabIndex) return;
    const to = STEPS.findIndex((x) => x.tab === tabIndex);
    if (to >= 0) setStep(to);
  }, [tabIndex]); // eslint-disable-line react-hooks/exhaustive-deps

  if (step == null) return null;
  const last = step === STEPS.length - 1;
  const cur = STEPS[step];

  function end(findFriends = false) {
    haptics.select();
    setStep(null);
    void finishTour(myId);
    if (findFriends) router.push('/search' as never);
  }

  // The roll button sits in the camera header: 10pt below the safe area, 36pt tall, centred about 50pt from the left.
  return (
    <View pointerEvents="box-none" style={cur.up ? [s.wrapUp, { top: insets.top + 58 }] : s.wrap}>
      <Animated.View
        style={[s.card, { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }]}>
        <View style={s.topRow}>
          <Text style={s.count}>
            {step + 1} / {STEPS.length}
          </Text>
          {!last ? (
            <Pressable onPress={() => end()} hitSlop={10} accessibilityRole="button">
              <Text style={s.skip}>Skip</Text>
            </Pressable>
          ) : null}
        </View>
        <Text style={s.title}>
          {cur.title}
          <Text style={{ color: colors.dot }}>.</Text>
        </Text>
        <Text style={s.body}>{cur.body}</Text>
        <View style={s.buttons}>
          {last ? (
            <>
              <Pressable onPress={() => end()} style={s.ghost} accessibilityRole="button">
                <Text style={s.ghostText}>Done</Text>
              </Pressable>
              <Pressable onPress={() => end(true)} style={s.next} accessibilityRole="button">
                <Text style={s.nextText}>Find friends</Text>
              </Pressable>
            </>
          ) : (
            <Pressable
              onPress={() => {
                haptics.select();
                setStep(step + 1);
              }}
              style={s.next}
              accessibilityRole="button">
              <Text style={s.nextText}>Next</Text>
            </Pressable>
          )}
        </View>
      </Animated.View>
      {cur.up ? (
        <Animated.View style={[s.pointerUp, { opacity: fade, transform: [{ translateX: 41 }, { rotate: '45deg' }] }]} />
      ) : (
      <Animated.View
        style={[s.pointer, { transform: [{ translateX: Animated.add(Animated.multiply(pointer, slot), slot / 2 - 9) }, { rotate: '45deg' }] }]}
      />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 14, paddingBottom: 6 },
  wrapUp: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 14, paddingTop: 6 },
  card: {
    backgroundColor: colors.ink,
    borderRadius: 22,
    padding: 18,
    gap: 6,
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  count: { color: 'rgba(255,255,255,0.5)', fontSize: 12, fontWeight: '700', letterSpacing: 1 },
  skip: { color: 'rgba(255,255,255,0.7)', fontSize: 14, fontWeight: '600' },
  title: { fontFamily: fonts.serifItalic, fontSize: 26, letterSpacing: -0.8, color: '#FFFFFF' },
  body: { color: 'rgba(255,255,255,0.82)', fontSize: 15, lineHeight: 21 },
  buttons: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 },
  next: { backgroundColor: colors.lilac, borderRadius: 20, paddingHorizontal: 20, paddingVertical: 10 },
  nextText: { color: '#FFFFFF', fontFamily: fonts.serif, fontSize: 16 },
  ghost: { borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' },
  ghostText: { color: '#FFFFFF', fontWeight: '600', fontSize: 15 },
  pointer: { position: 'absolute', left: 0, bottom: 0, width: 18, height: 18, backgroundColor: colors.ink, borderRadius: 3 },
  pointerUp: { position: 'absolute', left: 0, top: 0, width: 18, height: 18, backgroundColor: colors.ink, borderRadius: 3 },
});
