export type AccountType = 'person' | 'creator' | 'brand';

export type Profile = {
  id: string;
  username: string;
  display_name: string | null;
  bio?: string | null;
  /** Your own profile picture, in the avatars bucket. */
  avatar_path?: string | null;
  /** Photos across on the profile: 3 = Grid, 2 = Big, 1 = Stack. */
  profile_layout?: ProfileLayout;
  /** Private accounts approve each follower. */
  is_private?: boolean;
  /** creator: shows on Razzin. brand: verified by Razzi, and anyone can tag it. */
  account_type?: AccountType;
};

export type ProfileLayout = 1 | 2 | 3;

export const PROFILE_LAYOUTS: { value: ProfileLayout; label: string }[] = [
  { value: 3, label: 'Grid' },
  { value: 2, label: 'Big' },
  { value: 1, label: 'Stack' },
];

export type ProfileStats = { photos_of: number; followers: number; following: number; photos_taken: number };

export type PhotoSource = 'razzi_camera' | 'camera_roll';

/** A photo ready to send: a local file plus when it was taken. */
export type CapturedPhoto = {
  uri: string;
  /** Milliseconds since epoch. */
  takenAt: number;
  source: PhotoSource;
  /** A video clip instead of a photo. */
  mediaType?: MediaType;
  /** Length of a video, in milliseconds. */
  durationMs?: number;
  /** Show it with the film grain look. */
  film?: boolean;
  /** A video posted without sound. */
  silent?: boolean;
};

export type MediaType = 'image' | 'video';

export type PhotoCard = {
  photoId: string;
  storagePath: string;
  takenAt: string;
  source: PhotoSource;
  photographer: Profile;
  /** The photographer's words, shown after the names of the people in it. */
  caption: string | null;
  mediaType: MediaType;
  /** Length of a video, in milliseconds. */
  durationMs: number | null;
  /** A video's still frame, in storage. */
  posterPath: string | null;
  /** Signed URL, filled in by withImageUrls(). For a video this is its still frame. */
  imageUrl?: string;
  /** Signed URL of the video itself, filled in by withImageUrls(). */
  videoUrl?: string;
  /** Shown with the film grain look. */
  film?: boolean;
  /** A video posted without sound: always plays muted. */
  silent?: boolean;
};

export type ProfilePhoto = PhotoCard & { subject: Profile };

export type Comment = { id: string; body: string; createdAt: string; author: Profile };

/** "You & them": approved photos each of you took of the other. */
export type Relationship = { theySnappedMe: number; iSnappedThem: number; firstSnap: string | null };

export type Message = { id: string; sender_id: string; recipient_id: string; body: string; created_at: string };

/** One row in the Chats list: the newest message with each person. */
export type ChatSummary = { other: Profile; body: string; fromMe: boolean; createdAt: string; unread: boolean };
