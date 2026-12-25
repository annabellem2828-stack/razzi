import { useEvent } from 'expo';
import { useEffect } from 'react';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon } from './Icon';

/** "0:09" */
export function formatDuration(ms: number | null | undefined): string {
  const total = Math.max(0, Math.round((ms ?? 0) / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/**
 * A razzi video. Razzi videos have no sound: it plays silently on a loop, and a
 * tap pauses or plays it. Shows its length in the corner.
 */
export function VideoClip({
  uri,
  durationMs,
  style,
  autoPlay = true,
  onSize,
}: {
  uri: string;
  durationMs?: number | null;
  style?: StyleProp<ViewStyle>;
  autoPlay?: boolean;
  /** Called with the video's own width and height once it's known. */
  onSize?: (width: number, height: number) => void;
}) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    if (autoPlay) p.play();
  });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  useEffect(() => {
    if (!onSize) return;
    const sub = player.addListener('videoTrackChange', ({ videoTrack }) => {
      const size = videoTrack?.size;
      if (size?.width && size.height) onSize(size.width, size.height);
    });
    return () => sub.remove();
  }, [player, onSize]);

  return (
    <Pressable
      style={[{ overflow: 'hidden' }, style]}
      onPress={() => {
        player.muted = true; // never play sound, even from older videos recorded with it
        if (player.playing) player.pause();
        else player.play();
      }}
      accessibilityRole="button"
      accessibilityLabel={isPlaying ? 'Pause video' : 'Play video'}>
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
      <View style={s.corner} pointerEvents="none">
        {!isPlaying ? <Icon name="play" size={12} color="#fff" /> : null}
        {durationMs ? <Text style={s.cornerText}>{formatDuration(durationMs)}</Text> : null}
      </View>
    </Pressable>
  );
}

/** A small play mark for a video's still in a grid or list. */
export function PlayMark({ size = 'small' }: { size?: 'small' | 'large' }) {
  const big = size === 'large';
  return (
    <View
      pointerEvents="none"
      style={[s.mark, big ? s.markLarge : s.markSmall]}
      accessibilityLabel="Video">
      <Icon name="play" size={big ? 22 : 11} color="#fff" style={{ marginLeft: big ? 3 : 1 }} />
    </View>
  );
}

const s = StyleSheet.create({
  corner: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  cornerText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  mark: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  markSmall: { top: 6, right: 6, width: 22, height: 22, borderRadius: 11 },
  markLarge: { alignSelf: 'center', top: '50%', marginTop: -26, width: 52, height: 52, borderRadius: 26 },
});

/** A roll video: always silent, loops on its own, no sound button. */
export function SilentClip({ uri, style }: { uri: string; style?: StyleProp<ViewStyle> }) {
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = true;
    p.play();
  });
  return <VideoView player={player} style={style} contentFit="cover" nativeControls={false} />;
}
