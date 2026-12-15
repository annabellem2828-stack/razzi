import { FlatList, Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import type { ProfilePhoto } from '../lib/types';
import { colors } from './ui';

/** A 3-column grid of photos, each credited to the friend who took it. */
export function PhotoGrid({
  photos,
  onLongPress,
  empty,
  header,
  refreshing,
  onRefresh,
}: {
  photos: ProfilePhoto[];
  onLongPress?: (p: ProfilePhoto) => void;
  empty: string;
  header?: React.ReactElement;
  refreshing?: boolean;
  onRefresh?: () => void;
}) {
  const { width } = useWindowDimensions();
  const size = (width - 4) / 3;
  return (
    <FlatList
      data={photos}
      keyExtractor={(p) => p.photoId}
      numColumns={3}
      ListHeaderComponent={header}
      refreshing={refreshing}
      onRefresh={onRefresh}
      ListEmptyComponent={<Text style={s.empty}>{empty}</Text>}
      columnWrapperStyle={{ gap: 2 }}
      contentContainerStyle={{ gap: 2 }}
      renderItem={({ item }) => (
        <Pressable onLongPress={onLongPress ? () => onLongPress(item) : undefined}>
          <View style={{ width: size, height: size * 1.33 }}>
            {item.imageUrl ? <Image source={{ uri: item.imageUrl }} style={StyleSheet.absoluteFill} /> : null}
            <Text style={s.credit} numberOfLines={1}>
              📸 @{item.photographer.username}
            </Text>
          </View>
        </Pressable>
      )}
    />
  );
}

const s = StyleSheet.create({
  credit: {
    position: 'absolute',
    left: 4,
    bottom: 4,
    right: 4,
    color: '#fff',
    fontSize: 11,
    fontWeight: '600',
    textShadowColor: '#000',
    textShadowRadius: 3,
  },
  empty: { color: colors.muted, textAlign: 'center', marginTop: 40, paddingHorizontal: 24 },
});
