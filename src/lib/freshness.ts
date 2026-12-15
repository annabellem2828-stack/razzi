import {
  Asset,
  AssetField,
  AssetUriVersion,
  MediaSubtype,
  MediaType,
  Query,
  type AssetMetadata,
} from 'expo-media-library';
import { Platform } from 'react-native';

/** Photos must be submitted within this many milliseconds of being taken. */
export const FRESHNESS_WINDOW_MS = 5 * 60 * 1000;

/** Media-library timestamps may be in seconds or milliseconds; normalise to ms. */
export function toMillis(t: number): number {
  return t < 1e12 ? t * 1000 : t;
}

export function msLeft(takenAt: number, now = Date.now()): number {
  return Math.max(0, takenAt + FRESHNESS_WINDOW_MS - now);
}

export function formatCountdown(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

// Things in the camera roll that are not photos taken by this phone's camera.
const REJECTED_SUBTYPES = new Set<MediaSubtype>([
  MediaSubtype.SCREENSHOT,
  MediaSubtype.SCREEN_RECORDING,
  MediaSubtype.ANIMATION,
  MediaSubtype.PANORAMA,
]);

export type RecentPhoto = { id: string; takenAt: number };

/**
 * Camera-roll photos taken in the last 5 minutes, newest first.
 * Uses the creation time from the Photos library (PhotoKit), not the file's
 * editable EXIF, and leaves out screenshots and similar.
 */
export async function getRecentPhotos(now = Date.now()): Promise<RecentPhoto[]> {
  const rows: AssetMetadata[] = await new Query()
    .eq(AssetField.MEDIA_TYPE, MediaType.IMAGE)
    .orderBy({ key: AssetField.CREATION_TIME, ascending: false })
    .limit(40)
    .exeForMetadata();

  return rows
    .filter((r) => r.creationTime != null)
    .map((r) => ({ row: r, takenAt: toMillis(r.creationTime as number) }))
    .filter(({ takenAt }) => now - takenAt <= FRESHNESS_WINDOW_MS && takenAt <= now + 60_000)
    .filter(({ row }) => !(row.mediaSubtypes ?? []).some((s) => REJECTED_SUBTYPES.has(s)))
    .map(({ row, takenAt }) => ({ id: row.id, takenAt }));
}

/** Reads a nested EXIF value whatever the platform's key layout is. */
function exifValue(exif: Record<string, any>, key: string): unknown {
  if (key in exif) return exif[key];
  for (const group of ['{TIFF}', '{Exif}']) {
    const g = exif[group];
    if (g && typeof g === 'object' && key in g) return g[key];
  }
  return undefined;
}

export class NotFreshError extends Error {}

/**
 * Checks one camera-roll photo just before sending and returns a local URI of
 * the unedited original. Throws NotFreshError with a message for the user.
 */
export async function prepareCameraRollPhoto(id: string): Promise<{ uri: string; takenAt: number }> {
  const asset = new Asset(id);
  const created = await asset.getCreationTime();
  if (created == null) throw new NotFreshError("Can't tell when this photo was taken.");
  const takenAt = toMillis(created);
  if (Date.now() - takenAt > FRESHNESS_WINDOW_MS) {
    throw new NotFreshError('This photo is more than 5 minutes old.');
  }

  // Photos saved from the web or other apps usually lack camera EXIF.
  try {
    const exif = await asset.getExif();
    const make = exifValue(exif, 'Make');
    const original = exifValue(exif, 'DateTimeOriginal');
    if (!make || !original) {
      throw new NotFreshError('Only photos taken with this phone’s camera can be sent.');
    }
  } catch (e) {
    if (e instanceof NotFreshError) throw e;
    // EXIF can't be read (e.g. still in iCloud); the server time check still applies.
  }

  // Always send the original, so filters and edits are left out.
  const uri =
    Platform.OS === 'ios'
      ? await asset.getUri({ version: AssetUriVersion.ORIGINAL })
      : await asset.getUri();
  return { uri, takenAt };
}
