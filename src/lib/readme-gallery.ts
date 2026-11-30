// A gallery for a GitHub project that has none from elsewhere: the images in
// its README that are content — not inside a link (install badges, buttons)
// and not icon-sized. Size comes from the image file itself (the README's
// cached copy), not from any width/height the README declares.

import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/** Smallest side, in pixels, for an image to count as content, not an icon. */
const MIN_SIDE = 200;

/** `html` is the rendered README, its image URLs already rewritten to the
 *  local cache under `base`. Returns those image URLs, in README order. */
export async function readmeGalleryImages(html: string, base: string): Promise<string[]> {
  // Images inside a link are badges / buttons, not content.
  const unlinked = html.replace(/<a\b[^>]*>[\s\S]*?<\/a>/gi, '');
  const srcs = [...unlinked.matchAll(/<img\b[^>]*?\bsrc=["']([^"']+)["']/gi)].map((m) => m[1]);
  const out: string[] = [];
  for (const src of new Set(srcs)) {
    if (!src.startsWith(base)) continue; // only the measured local copies
    const file = resolve(process.cwd(), 'public', src.slice(base.length).split(/[?#]/)[0]);
    if (!existsSync(file)) continue;
    try {
      const { width, height } = await sharp(file).metadata();
      if (width && height && Math.min(width, height) >= MIN_SIDE) out.push(src);
    } catch {
      /* not an image sharp can read — skip */
    }
  }
  return out;
}
