import Ionicons from '@expo/vector-icons/Ionicons';
import { SymbolView, type SFSymbol, type SymbolWeight } from 'expo-symbols';
import type { ComponentProps } from 'react';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

/**
 * Razzi's icons. On iPhone these are Apple's SF Symbols (the icons Photos and Messages use),
 * so they match iOS and stay crisp at every size. Each name keeps an Ionicons twin as the
 * fallback for anywhere SF Symbols can't draw.
 */
const SF: Record<string, SFSymbol> = {
  add: 'plus',
  filter: 'line.3.horizontal.decrease',
  'chevron-down': 'chevron.down',
  film: 'film',
  'film-outline': 'film',
  'arrow-back': 'chevron.left',
  'chevron-back': 'chevron.left',
  'scan-outline': 'person.crop.square',
  'arrow-forward': 'arrow.right',
  bookmark: 'bookmark.fill',
  'bookmark-outline': 'bookmark',
  camera: 'camera.fill',
  'camera-outline': 'camera',
  'person-add-outline': 'person.badge.plus',
  'videocam-outline': 'video',
  'chatbubble-outline': 'bubble.right',
  chatbubbles: 'bubble.left.and.bubble.right.fill',
  'chatbubbles-outline': 'bubble.left.and.bubble.right',
  checkmark: 'checkmark',
  chatbubble: 'bubble.right.fill',
  'file-tray': 'tray.fill',
  'file-tray-outline': 'tray',
  flash: 'bolt.fill',
  'flash-off': 'bolt.slash',
  'flash-outline': 'bolt',
  images: 'photo.on.rectangle',
  'images-outline': 'photo.on.rectangle',
  'checkmark-circle': 'checkmark.circle.fill',
  'checkmark-circle-outline': 'checkmark.circle',
  close: 'xmark',
  'ellipsis-horizontal': 'ellipsis',
  heart: 'heart.fill',
  'heart-outline': 'heart',
  home: 'house.fill',
  'home-outline': 'house',
  person: 'person.fill',
  'person-outline': 'person',
  play: 'play.fill',
  search: 'magnifyingglass',
  'settings-outline': 'gearshape',
  'sync-outline': 'arrow.triangle.2.circlepath',
  'time-outline': 'clock',
  'volume-high': 'speaker.wave.2.fill',
  'volume-mute': 'speaker.slash.fill',
};

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({
  name,
  size = 24,
  color,
  weight = 'regular',
  style,
}: {
  name: IconName;
  size?: number;
  color?: ColorValue;
  weight?: SymbolWeight;
  style?: StyleProp<ViewStyle>;
}) {
  const fallback = <Ionicons name={name} size={size} color={color as string} style={style as never} />;
  const sf = SF[name];
  if (!sf) return fallback;
  return (
    <SymbolView
      name={sf}
      size={size}
      tintColor={color}
      weight={weight}
      resizeMode="scaleAspectFit"
      style={[{ width: size, height: size }, style]}
      fallback={fallback}
    />
  );
}
