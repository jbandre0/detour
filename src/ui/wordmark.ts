/** The wordmark with its cream background knocked out, so only the ink sits on parchment. */
export const WORDMARK = import.meta.env.BASE_URL + 'img/wordmark.png';

let cached: Promise<string> | null = null;

/** Resolves to a data URL of the ink-only wordmark, or to the original image if the canvas fails. */
export function knockedOutWordmark(): Promise<string> {
  cached ??= new Promise((resolve) => {
    const im = new Image();
    im.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = im.naturalWidth;
        c.height = im.naturalHeight;
        const g = c.getContext('2d')!;
        g.drawImage(im, 0, 0);
        const d = g.getImageData(0, 0, c.width, c.height);
        const px = d.data;
        for (let i = 0; i < px.length; i += 4) {
          const lum = 0.3 * px[i] + 0.59 * px[i + 1] + 0.11 * px[i + 2];
          const a = Math.max(0, Math.min(1, (225 - lum) / 150));
          px[i] = 24;
          px[i + 1] = 38;
          px[i + 2] = 64;
          px[i + 3] = Math.round(a * 255);
        }
        g.putImageData(d, 0, 0);
        resolve(c.toDataURL('image/png'));
      } catch {
        resolve(WORDMARK);
      }
    };
    im.onerror = () => resolve(WORDMARK);
    im.src = WORDMARK;
  });
  return cached;
}
