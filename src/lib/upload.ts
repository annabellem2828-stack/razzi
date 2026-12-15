import { CryptoDigestAlgorithm, digest, randomUUID } from 'expo-crypto';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { PHOTO_BUCKET, supabase } from './supabase';
import type { CapturedPhoto } from './types';

const MAX_WIDTH = 1600;

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Sends a photo to the people in it. The server re-checks the 5-minute rule
 * and that you follow everyone tagged; its error message is shown to the user.
 */
export async function sendPhoto(photo: CapturedPhoto, myId: string, subjectIds: string[], caption = '') {
  // Fingerprint the original so the same photo can't be posted twice.
  const original = await new File(photo.uri).arrayBuffer();
  const sha256 = toHex(await digest(CryptoDigestAlgorithm.SHA256, original));

  // Re-encode: shrinks the file and drops EXIF metadata such as GPS location.
  const rendered = await ImageManipulator.manipulate(photo.uri)
    .resize({ width: MAX_WIDTH })
    .renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });
  const bytes = await new File(saved.uri).arrayBuffer();

  const path = `${myId}/${randomUUID()}.jpg`;
  const { error: uploadError } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, bytes, { contentType: 'image/jpeg' });
  if (uploadError) throw new Error(uploadError.message);

  const { error } = await supabase.rpc('submit_photo', {
    p_storage_path: path,
    p_sha256: sha256,
    p_source: photo.source,
    p_taken_at: new Date(photo.takenAt).toISOString(),
    p_subject_ids: subjectIds,
    p_caption: caption.trim() || null,
  });
  if (error) {
    await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    throw new Error(error.message);
  }
}
