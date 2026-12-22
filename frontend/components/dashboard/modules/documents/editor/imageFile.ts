// Images are stored inside the document as data: URLs. Large photos are scaled down and re-encoded
// (PNG keeps transparency, everything else becomes JPEG) so documents stay light and open in Word.

const MAX_SIDE = 1600;
const MAX_INPUT_BYTES = 20 * 1024 * 1024;
const MAX_OUTPUT_CHARS = 3 * 1024 * 1024;

const readAsDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Couldn't read the image"));
    reader.readAsDataURL(blob);
  });

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("This file isn't an image we can use"));
    img.src = src;
  });

/** { src, width } ready for editor.commands.setImage. width is the size to show it at (px). */
export async function imageFromFile(file: File): Promise<{ src: string; width: number }> {
  if (!/^image\/(png|jpe?g|gif|webp|bmp)$/.test(file.type)) throw new Error("Use a PNG, JPG, GIF or WebP image");
  if (file.size > MAX_INPUT_BYTES) throw new Error("This image is larger than 20 MB");

  const original = await readAsDataUrl(file);
  const img = await loadImage(original);
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
  const keepPng = file.type === "image/png" || file.type === "image/gif";
  const reencode = scale < 1 || file.size > 600 * 1024 || !/^image\/(png|jpeg)$/.test(file.type);

  let src = original;
  if (reencode) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Couldn't process the image");
    if (!keepPng) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    src = keepPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.86);
  }
  if (src.length > MAX_OUTPUT_CHARS) throw new Error("This image is too large even after shrinking it; use a smaller one");

  // Show it no wider than the text column of an A4 page with normal margins.
  return { src, width: Math.min(Math.round(img.naturalWidth * scale), 600) };
}
