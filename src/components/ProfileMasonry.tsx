import { router } from 'expo-router';
import { useMemo, useRef, useState, type ComponentRef, type ReactElement } from 'react';
import {
  Animated,
  PanResponder,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { LoadingImage } from './LoadingImage';

import type { Roll } from '../lib/api';
import { haptics } from '../lib/haptics';
import type { ProfileLayout, ProfilePhoto } from '../lib/types';
import { RazziMedia } from './FilmLook';
import { FilmStrip } from './RollCards';
import { colors, fonts, TAB_SPACE } from './ui';
import { PlayMark } from './Video';

const PAD = 16;

type Item = { kind: 'photo'; key: string; photo: ProfilePhoto } | { kind: 'roll'; key: string; roll: Roll };
type Box = { x: number; y: number; w: number; h: number };

/**
 * Puts the rolls in among the photos. A roll the owner moved sits at its saved
 * place; the others are spread out (third tile, then every seventh).
 */
export function mixRolls(photos: ProfilePhoto[], rolls: Roll[]): Item[] {
  let spread = 0;
  const placed = rolls
    .map((r) => ({ r, slot: r.gridSlot ?? 2 + 7 * spread++ }))
    .sort((a, b) => a.slot - b.slot);
  const items: Item[] = photos.map((p) => ({ kind: 'photo', key: 'p' + p.photoId, photo: p }));
  for (const { r, slot } of placed) items.splice(Math.min(slot, items.length), 0, { kind: 'roll', key: 'r' + r.id, roll: r });
  return items;
}

/** Heights for a column width: photos are 3:4, rolls a short strip of film with their name. */
function sizes(cw: number, columns: ProfileLayout) {
  const photo = cw * (columns === 1 ? 5 / 4 : 4 / 3);
  // Wide columns get the sideways strip; narrow ones stack three frames down a strip.
  const sideways = cw > 240;
  const roll = sideways ? 66 + 24 + NAME : (cw - 2 * HOLES) * 0.75 * 3 + FRAME_GAP * 2 + 12 + NAME;
  return { photo, roll, sideways };
}
const HOLES = 11;
const FRAME_GAP = 4;
const NAME = 26;

/** Each tile goes to the shortest column, so columns drift apart after a roll and leave no gaps. */
function layout(items: Item[], columns: ProfileLayout, width: number) {
  const gap = columns === 3 ? 6 : 10;
  const cw = (width - PAD * 2 - gap * (columns - 1)) / columns;
  const sz = sizes(cw, columns);
  const tops = Array<number>(columns).fill(0);
  const boxes = new Map<string, Box>();
  for (const it of items) {
    let c = 0;
    for (let i = 1; i < columns; i++) if (tops[i] < tops[c] - 0.5) c = i;
    const h = it.kind === 'roll' ? sz.roll : sz.photo;
    boxes.set(it.key, { x: c * (cw + gap), y: tops[c], w: cw, h });
    tops[c] += h + gap;
  }
  return { boxes, height: Math.max(0, ...tops), sz, radius: columns === 3 ? 12 : 16 };
}

/**
 * A profile's photos and rolls in drifting columns. On your own profile you can
 * hold a roll and drag it anywhere; letting go saves where it sits.
 */
export function ProfileMasonry({
  photos,
  rolls,
  columns = 3,
  caption,
  header,
  empty,
  onPressPhoto,
  onLongPressPhoto,
  canMoveRolls,
  onMoveStart,
  onRollsMoved,
  refreshing,
  onRefresh,
  topPad = 0,
}: {
  photos: ProfilePhoto[];
  rolls: Roll[];
  columns?: ProfileLayout;
  /** Text on each photo; none by default. */
  caption?: (p: ProfilePhoto) => string;
  header?: ReactElement;
  /** Shown when there is nothing at all. */
  empty?: ReactElement | null;
  onPressPhoto?: (p: ProfilePhoto) => void;
  onLongPressPhoto?: (p: ProfilePhoto) => void;
  canMoveRolls?: boolean;
  onMoveStart?: () => void;
  /** Every roll's new place among the tiles, after a drag. */
  onRollsMoved?: (slots: { id: string; slot: number }[]) => void;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Space above the header, so it starts below the fade at the top. */
  topPad?: number;
}) {
  const { width } = useWindowDimensions();
  const items = useMemo(() => mixRolls(photos, rolls), [photos, rolls]);

  // Dragging: which roll, and where it would land (its index among the other tiles).
  const [drag, setDrag] = useState<{ key: string; at: number } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const pos = useRef(new Animated.ValueXY()).current;
  const grab = useRef({ dx: 0, dy: 0, gridX: 0, gridY: 0 });
  const gridRef = useRef<ComponentRef<typeof View>>(null);
  // True once the grid has taken over the touch from the roll (the finger moved).
  const panning = useRef(false);

  const shown = useMemo(() => {
    if (!drag) return items;
    const moving = items.find((i) => i.key === drag.key)!;
    const rest = items.filter((i) => i.key !== drag.key);
    rest.splice(drag.at, 0, moving);
    return rest;
  }, [items, drag]);
  const lay = useMemo(() => layout(shown, columns, width), [shown, columns, width]);
  const layRef = useRef(lay);
  layRef.current = lay;
  const shownRef = useRef(shown);
  shownRef.current = shown;

  function startDrag(it: Item, e: GestureResponderEvent) {
    if (!canMoveRolls) return;
    const box = layRef.current.boxes.get(it.key)!;
    const { locationX, locationY } = e.nativeEvent;
    gridRef.current?.measure((_x, _y, _w, _h, px, py) => {
      grab.current = { dx: locationX, dy: locationY, gridX: px, gridY: py };
    });
    pos.setValue({ x: box.x, y: box.y });
    haptics.snap();
    onMoveStart?.();
    setDrag({ key: it.key, at: items.findIndex((i) => i.key === it.key) });
  }

  function moveTo(pageX: number, pageY: number) {
    const d = dragRef.current;
    if (!d) return;
    const g = grab.current;
    const x = pageX - g.gridX;
    const y = pageY - g.gridY;
    pos.setValue({ x: x - g.dx, y: y - g.dy });
    // Land on whichever tile is under the finger.
    const others = shownRef.current.filter((i) => i.key !== d.key);
    const { boxes } = layRef.current;
    const hit = others.findIndex((i) => {
      const b = boxes.get(i.key)!;
      return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    });
    if (hit >= 0 && hit !== d.at) {
      haptics.select();
      setDrag({ key: d.key, at: hit });
    }
  }

  function drop() {
    panning.current = false;
    const d = dragRef.current;
    if (!d) return;
    setDrag(null);
    const slots = shownRef.current.flatMap((i, n) => (i.kind === 'roll' ? [{ id: i.roll.id, slot: n }] : []));
    onRollsMoved?.(slots);
  }

  const moveRef = useRef(moveTo);
  moveRef.current = moveTo;
  const dropRef = useRef(drop);
  dropRef.current = drop;
  const pan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => !!dragRef.current,
      onMoveShouldSetPanResponderCapture: () => !!dragRef.current,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => (panning.current = true),
      onPanResponderMove: (e) => moveRef.current(e.nativeEvent.pageX, e.nativeEvent.pageY),
      onPanResponderRelease: () => dropRef.current(),
      onPanResponderTerminate: () => dropRef.current(),
    }),
  ).current;

  const draggingItem = drag ? items.find((i) => i.key === drag.key) : undefined;

  return (
    <ScrollView
      scrollEnabled={!drag}
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingTop: topPad, paddingBottom: TAB_SPACE, flexGrow: 1 }}
      refreshControl={onRefresh ? <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} /> : undefined}>
      {header}
      {items.length === 0 ? (
        empty ?? null
      ) : (
        <View ref={gridRef} collapsable={false} style={{ height: lay.height }} {...pan.panHandlers}>
          {shown.map((it) => {
            const b = lay.boxes.get(it.key)!;
            const at = { position: 'absolute' as const, left: b.x, top: b.y, width: b.w, height: b.h };
            if (drag?.key === it.key) return <View key={it.key} style={[at, s.landing, { borderRadius: lay.radius }]} />;
            return it.kind === 'photo' ? (
              <Pressable
                key={it.key}
                style={at}
                onPress={onPressPhoto ? () => onPressPhoto(it.photo) : undefined}
                onLongPress={onLongPressPhoto ? () => onLongPressPhoto(it.photo) : undefined}>
                <PhotoTile photo={it.photo} radius={lay.radius} caption={caption?.(it.photo)} small={columns === 3} />
              </Pressable>
            ) : (
              <Pressable
                key={it.key}
                style={at}
                delayLongPress={300}
                onPress={() => router.push(`/roll/${it.roll.id}`)}
                onLongPress={canMoveRolls ? (e) => startDrag(it, e) : undefined}
                // Held and let go without moving: put it back down.
                onPressOut={() => setTimeout(() => !panning.current && dropRef.current(), 0)}
                accessibilityRole="button"
                accessibilityLabel={`Open roll ${it.roll.name || 'untitled'}`}
                accessibilityHint={canMoveRolls ? 'Hold to move it' : undefined}>
                <RollTile roll={it.roll} sideways={lay.sz.sideways} />
              </Pressable>
            );
          })}
          {draggingItem?.kind === 'roll' ? (
            <Animated.View
              pointerEvents="none"
              style={[
                s.lifted,
                { width: lay.boxes.get(draggingItem.key)!.w, height: lay.sz.roll },
                { transform: [...pos.getTranslateTransform(), { rotate: '3deg' }, { scale: 1.05 }] },
              ]}>
              <RollTile roll={draggingItem.roll} sideways={lay.sz.sideways} />
            </Animated.View>
          ) : null}
        </View>
      )}
    </ScrollView>
  );
}

function PhotoTile({ photo, radius, caption, small }: { photo: ProfilePhoto; radius: number; caption?: string; small: boolean }) {
  return (
    <View style={[s.tile, { borderRadius: radius }]}>
      <RazziMedia item={{ ...photo, mediaType: 'image' }} style={StyleSheet.absoluteFill} />
      {photo.mediaType === 'video' ? <PlayMark /> : null}
      {caption ? (
        <Text style={[s.credit, small && { fontSize: 10, left: 6, right: 6, bottom: 5 }]} numberOfLines={1}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

/** A roll in the grid: three frames down a strip of film (or a sideways strip in wide columns), then its name. */
function RollTile({ roll, sideways }: { roll: Roll; sideways: boolean }) {
  return (
    <View style={{ flex: 1 }}>
      {sideways ? (
        <FilmStrip covers={roll.covers} frameHeight={66} />
      ) : (
        <View style={s.vstrip}>
          <Holes />
          <View style={s.vframes}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={s.vframe}>
                {roll.covers[i] ? <LoadingImage reelSize={18} source={{ uri: roll.covers[i] }} style={StyleSheet.absoluteFill} transition={180} /> : null}
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,170,90,0.08)' }]} />
              </View>
            ))}
          </View>
          <Holes />
        </View>
      )}
      <Text style={s.rollName} numberOfLines={1}>
        {roll.name || 'untitled roll'}
      </Text>
    </View>
  );
}

function Holes() {
  return (
    <View style={s.vholes}>
      {Array.from({ length: 14 }, (_, i) => (
        <View key={i} style={s.vhole} />
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  tile: { flex: 1, overflow: 'hidden', backgroundColor: colors.card },
  credit: {
    position: 'absolute',
    left: 10,
    bottom: 8,
    right: 10,
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
    textShadowColor: '#000',
    textShadowRadius: 3,
  },
  vstrip: { flexDirection: 'row', backgroundColor: '#1F1D1B', borderRadius: 8, paddingVertical: 6, overflow: 'hidden' },
  vholes: { width: HOLES, alignItems: 'center', justifyContent: 'space-between', paddingVertical: 2 },
  vhole: { width: 4, height: 5, borderRadius: 1, backgroundColor: 'rgba(245,242,238,0.75)' },
  vframes: { flex: 1, gap: FRAME_GAP },
  vframe: { aspectRatio: 4 / 3, borderRadius: 2, overflow: 'hidden', backgroundColor: '#3A3632' },
  rollName: { fontFamily: fonts.serif, fontSize: 14, color: colors.text, marginTop: 5, paddingHorizontal: 2 },
  landing: { borderWidth: 2, borderStyle: 'dashed', borderColor: '#B9B2A8' },
  lifted: {
    position: 'absolute',
    left: 0,
    top: 0,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 12 },
  },
});
