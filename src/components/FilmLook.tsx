import { LinearGradient } from 'expo-linear-gradient';
import { LoadingImage } from './LoadingImage';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { VideoClip } from './Video';

const grain = require('../../assets/film-grain.png');

/**
 * The film grain look, laid over a photo: a warm tint, fine grain and soft dark
 * edges. The photo file itself is never changed, so it can be turned off later.
 */
export function FilmLook({ on = true }: { on?: boolean }) {
  if (!on) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(255,170,90,0.10)' }]} />
      <Image source={grain} resizeMode="repeat" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity: 0.45 }]} />
      <LinearGradient colors={['rgba(20,12,6,0.32)', 'transparent', 'transparent', 'rgba(20,12,6,0.38)']} locations={[0, 0.22, 0.75, 1]} style={StyleSheet.absoluteFill} />
      <LinearGradient start={{ x: 0, y: 0.5 }} end={{ x: 1, y: 0.5 }} colors={['rgba(20,12,6,0.25)', 'transparent', 'transparent', 'rgba(20,12,6,0.25)']} locations={[0, 0.2, 0.8, 1]} style={StyleSheet.absoluteFill} />
    </View>
  );
}

/** A razzi's photo or video, filling `style`, with the film look if it was sent with it. */
export function RazziMedia({
  item,
  style,
  onSize,
}: {
  item: { photoId?: string; mediaType: 'image' | 'video'; imageUrl?: string; videoUrl?: string; durationMs?: number | null; film?: boolean; silent?: boolean };
  style?: StyleProp<ViewStyle>;
  /** Called with the photo's or video's own width and height once it loads. */
  onSize?: (width: number, height: number) => void;
}) {
  return (
    <View style={[{ overflow: 'hidden' }, style]}>
      {item.mediaType === 'video' && item.videoUrl ? (
        <VideoClip key={item.photoId} uri={item.videoUrl} durationMs={item.durationMs} silent={item.silent} style={StyleSheet.absoluteFill} onSize={onSize} />
      ) : item.imageUrl ? (
        <LoadingImage
          transition={180}
          source={{ uri: item.imageUrl }}
          style={StyleSheet.absoluteFill}
          onLoad={onSize ? (e) => e.source.width && e.source.height && onSize(e.source.width, e.source.height) : undefined}
        />
      ) : null}
      <FilmLook on={!!item.film} />
    </View>
  );
}
