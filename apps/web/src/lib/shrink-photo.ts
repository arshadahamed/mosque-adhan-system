/**
 * Phones make photos of several megabytes. They are made smaller before they are sent, so sending
 * them also works on a weak connection. A sign or a TV in them stays readable.
 */

const LONGEST_SIDE = 1600;
/** The API takes up to 600,000 bytes. */
const MAX_BYTES = 500_000;
const QUALITIES = [0.85, 0.72, 0.6];
const SMALLER_STEPS = 5;

interface Size {
  width: number;
  height: number;
}

export function fitWithin(width: number, height: number, longest: number): Size {
  const scale = Math.min(1, longest / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/** The best copy of at most `maxBytes`: first with less quality, then smaller. */
export async function smallestGoodCopy(
  { width, height }: Size,
  encode: (width: number, height: number, quality: number) => Promise<Blob>,
  maxBytes = MAX_BYTES
): Promise<Blob> {
  for (let step = 0; step < SMALLER_STEPS; step++) {
    const size = fitWithin(width, height, LONGEST_SIDE * 0.75 ** step);
    for (const quality of QUALITIES) {
      const copy = await encode(size.width, size.height, quality);
      if (copy.size <= maxBytes) return copy;
    }
  }
  throw new Error("The photo stays too large");
}

/** A JPEG copy that is small enough to send. Fails if this browser cannot open the picture. */
export async function shrinkPhoto(file: Blob): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const picture = new Image();
    picture.src = url;
    await picture.decode();
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot draw pictures");
    return await smallestGoodCopy(
      { width: picture.naturalWidth, height: picture.naturalHeight },
      (width, height, quality) => {
        Object.assign(canvas, { width, height });
        context.imageSmoothingQuality = "high";
        // A JPEG has no transparency, and see-through parts would turn black.
        context.fillStyle = "#fff";
        context.fillRect(0, 0, width, height);
        context.drawImage(picture, 0, 0, width, height);
        return new Promise((resolve, reject) =>
          canvas.toBlob((copy) => (copy ? resolve(copy) : reject(new Error("No copy"))), "image/jpeg", quality)
        );
      }
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
