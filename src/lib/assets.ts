import { asset } from "$app/paths";
import type { AssetPath } from "$app/types";

/**
 * The URL of a file in `static/` whose name the app only knows at run time: the
 * built-in packs are read from an index the parent can extend, and a letter's
 * clip is named by the key the child pressed. `asset()` is the same call for a
 * name the build knows; it is narrowed to the files that ship, so a name built
 * from data needs the path it already is. Both resolve under the base the app
 * is served from, and neither leaves the device.
 */
export function assetUrl(path: string): string {
  return asset(path as AssetPath);
}

/**
 * The URL a word's drawing points at. A picture the parent gave the word is
 * already a data URL and is drawn as it stands; a picture the app ships is a
 * path under `static/`, resolved against the base the app is served from.
 */
export function imageUrl(image: string): string {
  return image.startsWith("data:") ? image : assetUrl(image);
}
