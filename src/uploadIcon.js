const ALLOWED = "image/png,image/jpeg,image/webp,image/gif";
const MAX_SIDE = 1024;

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read the image."));
    };
    img.src = url;
  });
}

// Resize and compress large images on a canvas before upload, so covers and
// logos stay small. GIF files are kept as they are to keep the animation.
async function shrinkImage(file) {
  if (file.type === "image/gif") return file;
  const img = await loadImage(file);
  const width = img.naturalWidth || img.width;
  const height = img.naturalHeight || img.height;
  if (!width || !height) return file;
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  if (scale === 1 && file.size <= 400 * 1024) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.85));
  if (!blob) return file;
  return blob.size < file.size || scale < 1 ? blob : file;
}

// Uploads an image to the hub server and returns its URL.
export async function uploadIcon(file) {
  if (!file || !ALLOWED.split(",").includes(file.type)) {
    throw new Error("Send a PNG, JPEG, WebP or GIF image.");
  }
  const body = await shrinkImage(file).catch(() => file);
  const type = body.type || file.type;
  const res = await fetch("/api/icon", {
    method: "POST",
    headers: { "Content-Type": type },
    body,
  });
  if (!res.ok) throw new Error("The image upload failed.");
  const json = await res.json();
  if (!json.url) throw new Error("The image upload failed.");
  return json.url;
}
