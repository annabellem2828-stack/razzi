import { useEffect, useState, useSyncExternalStore } from 'react';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { Icon } from './Icon';
import { ReelPlaceholder } from './LoadingImage';

/** "0:09" */
export function formatDuration(ms: number | null | undefined): string {
  const total = Math.max(0, Math.round((ms ?? 0) / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

// One mute switch for the whole app: mute one video and the rest stay muted until you turn sound back on.
let appMuted = false;
const listeners = new Set<() => void>();
function setAppMuted(v: boolean) {
  appMuted = v;
  listeners.forEach((l) => l());
}
function useAppMuted() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => appMuted,
  );
}

/**
 * A razzi video. Plays with sound on a loop; tap to mute or unmute (remembered across videos).
 * Shows a sound icon and its length in the corner.
 */
export function VideoClip({
  uri,
  durationMs,
  style,
  autoPlay = true,
  silent = false,
  hideBadge = false,
  onSize,
}: {
  uri: string;
  durationMs?: number | null;
  style?: StyleProp<ViewStyle>;
  autoPlay?: boolean;
  /** Posted without sound: always muted, and tapping only pauses or plays. */
  silent?: boolean;
  /** Leave out the corner sound/length badge (the screen shows its own control). */
  hideBadge?: boolean;
  /** Called with the video's own width and height once it's known. */
  onSize?: (width: number, height: number) => void;
}) {
  const appIsMuted = useAppMuted();
  const muted = silent || appIsMuted;
  const player = useVideoPlayer(uri, (p) => {
    p.loop = true;
    p.muted = silent || appMuted;
    if (autoPlay) p.play();
  });
  useEffect(() => {
    player.muted = muted;
  }, [player, muted]);
  // Film reel until the first frame is ready.
  const [ready, setReady] = useState(player.status === 'readyToPlay');
  useEffect(() => {
    const sub = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay' || status === 'error') setReady(true);
    });
    return () => sub.remove();
  }, [player]);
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
        if (silent) {
          if (player.playing) player.pause();
          else player.play();
          return;
        }
        setAppMuted(!muted);
        if (!player.playing) player.play();
      }}
      accessibilityRole="button"
      accessibilityLabel={silent ? 'Video without sound' : muted ? 'Turn sound on' : 'Turn sound off'}>
      {!ready ? <ReelPlaceholder /> : null}
      <VideoView player={player} style={StyleSheet.absoluteFill} contentFit="cover" nativeControls={false} />
      {hideBadge ? null : (
      <View style={s.corner} pointerEvents="none">
        <Icon name={muted ? 'volume-mute' : 'volume-high'} size={17} color="#fff" />
        {durationMs ? <Text style={s.cornerText}>{formatDuration(durationMs)}</Text> : null}
      </View>
      )}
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
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: 16,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  cornerText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  mark: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' },
  markSmall: { top: 6, right: 6, width: 22, height: 22, borderRadius: 11 },
  markLarge: { alignSelf: 'center', top: '50%', marginTop: -26, width: 52, height: 52, borderRadius: 26 },
});
