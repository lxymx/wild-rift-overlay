const ALLOWED = "image/png,image/jpeg,image/webp,image/gif";

// Uploads a champion icon to the hub server and returns its URL.
export async function uploadIcon(file) {
  if (!file || !ALLOWED.split(",").includes(file.type)) {
    throw new Error("Send a PNG, JPEG, WebP or GIF image.");
  }
  const res = await fetch("/api/icon", {
    method: "POST",
    headers: { "Content-Type": file.type },
    body: file,
  });
  if (!res.ok) throw new Error("The icon upload failed.");
  const json = await res.json();
  if (!json.url) throw new Error("The icon upload failed.");
  return json.url;
}
