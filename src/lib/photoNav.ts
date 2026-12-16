import type { ProfilePhoto } from './types';

/**
 * The grid a photo was opened from, so the photo screen can swipe through its
 * neighbours. Set just before opening a photo; newest first, like the grid.
 */
let current: ProfilePhoto[] = [];

export function setPhotoList(list: ProfilePhoto[]) {
  current = list;
}

export function getPhotoList(): ProfilePhoto[] {
  return current;
}
