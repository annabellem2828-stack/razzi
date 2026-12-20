import { FlatList, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { RazziMedia } from './FilmLook';

import type { ProfileLayout, ProfilePhoto } from '../lib/types';
import { colors, TAB_SPACE } from './ui';
import { PlayMark } from './Video';

const PAD = 16;

/** Profile photos in the owner's chosen layout, each with a short caption. */
export function PhotoGrid({
  photos,
  columns = 3,
  caption = (p) => `by @${p.photographer.username}`,
  onPress,
  onLongPress,
  empty,
  header,
  refreshing,
  onRefresh,
  topPad = 12,
}: {
  photos: ProfilePhoto[];
  columns?: ProfileLayout;
  /** Text on each tile; defaults to who took it. */
  caption?: (p: ProfilePhoto) => string;
  onPress?: (p: ProfilePhoto) => void;
  onLongPress?: (p: ProfilePhoto) => void;
  /** Text, or a whole element, shown when there are no photos. */
  empty: string | React.ReactElement;
  header?: React.ReactElement;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** Space above the header, so it clears a fade at the top. */
  topPad?: number;
}) {
  const { width } = useWindowDimensions();
  const gap = columns === 3 ? 6 : 10;
  const size = (width - PAD * 2 - gap * (columns - 1)) / columns;
  const ratio = columns === 1 ? 5 / 4 : 4 / 3;
  const radius = columns === 3 ? 12 : 16;
  return (
    <FlatList
      // numColumns can't change on the fly, so remount when the layout changes.
      key={columns}
      data={photos}
      keyExtractor={(p) => p.photoId}
      numColumns={columns}
      ListHeaderComponent={header}
      refreshing={refreshing}
      onRefresh={onRefresh}
      showsVerticalScrollIndicator={false}
      ListEmptyComponent={typeof empty === 'string' ? <Text style={s.empty}>{empty}</Text> : empty}
      columnWrapperStyle={columns > 1 ? { gap } : undefined}
      contentContainerStyle={{ gap, paddingTop: topPad, paddingBottom: TAB_SPACE, flexGrow: 1 }}
      renderItem={({ item }) => (
        <Pressable
          onPress={onPress ? () => onPress(item) : undefined}
          onLongPress={onLongPress ? () => onLongPress(item) : undefined}>
          <View style={[s.tile, { width: size, height: size * ratio, borderRadius: radius }]}>
            <RazziMedia item={{ ...item, mediaType: 'image' }} style={StyleSheet.absoluteFill} />
            {item.mediaType === 'video' ? <PlayMark /> : null}
            <Text style={[s.credit, columns === 3 && { fontSize: 10, left: 6, right: 6, bottom: 5 }]} numberOfLines={1}>
              {caption(item)}
            </Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const s = StyleSheet.create({
  tile: { overflow: 'hidden', backgroundColor: colors.card },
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
  empty: { color: colors.muted, textAlign: 'center', marginTop: 40, paddingHorizontal: 24 },
});
