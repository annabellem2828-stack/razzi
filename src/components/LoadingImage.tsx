import { Image, type ImageProps } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FilmReel } from './FilmReel';

/** A spinning film reel in the middle of a photo's spot until the photo arrives. */
export function ReelPlaceholder({ size = 26 }: { size?: number }) {
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, s.center]}>
      <FilmReel size={size} holeColor="#ECE7E0" />
    </View>
  );
}

/** An expo-image that shows the film reel until it has loaded. */
export function LoadingImage({ onLoad, onError, reelSize, ...props }: ImageProps & { reelSize?: number }) {
  const [loaded, setLoaded] = useState(false);
  return (
    <>
      {!loaded ? <ReelPlaceholder size={reelSize} /> : null}
      <Image
        {...props}
        onLoad={(e) => {
          setLoaded(true);
          onLoad?.(e);
        }}
        onError={(e) => {
          setLoaded(true);
          onError?.(e);
        }}
      />
    </>
  );
}

const s = StyleSheet.create({ center: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#ECE7E0' } });
