export type Profile = {
  id: string;
  username: string;
  display_name: string | null;
};

export type PhotoSource = 'razzi_camera' | 'camera_roll';

/** A photo ready to send: a local file plus when it was taken. */
export type CapturedPhoto = {
  uri: string;
  /** Milliseconds since epoch. */
  takenAt: number;
  source: PhotoSource;
};

export type PhotoCard = {
  photoId: string;
  storagePath: string;
  takenAt: string;
  source: PhotoSource;
  photographer: Profile;
  /** Signed URL, filled in by withImageUrls(). */
  imageUrl?: string;
};

export type ProfilePhoto = PhotoCard & { subject: Profile };
