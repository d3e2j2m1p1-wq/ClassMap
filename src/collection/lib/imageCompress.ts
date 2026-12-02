/**
 * Compresses a user-selected image file to a portrait-friendly JPEG data URL + Blob
 * (max 720px on longest edge, quality 0.82) so IndexedDB stays fast and R2 uploads stay tiny.
 */
export async function compressCoverFile(
  file: File,
  maxDimension = 720,
  quality = 0.82
): Promise<{ dataUrl: string; blob: Blob }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not decode selected image."));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("JPEG compression failed."))),
        "image/jpeg",
        quality
      );
    });

    return { dataUrl, blob };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
