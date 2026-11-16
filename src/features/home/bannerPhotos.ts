/**
 * Banner photographs (Dan, 2026-11-16): free stock photos loaded by link, so they need an internet connection.
 * Keyed by the seeded banner; a banner the brokerage adds keeps its own image. The drawn image stays underneath as
 * the fallback, so an offline demo shows that and never an empty box. Credits: Pexels (free to use), photo pages
 * pexels.com/photo/<id>.
 */
const px = (id: number) => `https://images.pexels.com/photos/${id}/pexels-photo-${id}.jpeg?auto=compress&cs=tinysrgb&w=1600&h=520&fit=crop`;
export const BANNER_PHOTO: Record<string, string> = {
  "pr-1": px(36729704), // a couple holding the keys to a new home
  "pr-2": px(8292820), // a couple moving in
  "pr-3": px(7693713), // a group celebrating
  "pr-4": px(31737860), // a modern house lit at night
};
