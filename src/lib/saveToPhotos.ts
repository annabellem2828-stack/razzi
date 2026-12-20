import { Directory, File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library/legacy';

/**
 * Downloads a photo or video from a signed URL and saves it to the phone's Photos app.
 * Asks for add-only access to Photos the first time. Returns false if the person said no.
 */
export async function saveToPhotos(url: string, kind: 'image' | 'video'): Promise<boolean> {
  const perm = await MediaLibrary.requestPermissionsAsync(true);
  if (!perm.granted) return false;
  const ext = kind === 'video' ? 'mp4' : 'jpg';
  const dir = new Directory(Paths.cache, 'saves');
  if (!dir.exists) dir.create({ intermediates: true });
  const target = new File(dir, `razzi-${Date.now()}.${ext}`);
  const file = await File.downloadFileAsync(url, target);
  try {
    await MediaLibrary.saveToLibraryAsync(file.uri);
  } finally {
    if (file.exists) file.delete();
  }
  return true;
}
