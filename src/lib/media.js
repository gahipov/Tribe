// Photos and videos, from the camera or the library to a file that is ready to upload
import { Capacitor } from "@capacitor/core";
import { Camera, CameraDirection } from "@capacitor/camera";

export const MAX_VIDEO_SECONDS = 30;
const MAX_VIDEO_MB = 50; // the storage limit per file
const MAX_PHOTO_SIDE = 1600;
const VIDEO_NAMES = /\.(mp4|mov|m4v|webm|3gp)$/i;

// An error whose message can be shown as it is
class MediaError extends Error {}
export const mediaMessage = (error, otherwise = "Couldn't open that file. Try another one.") => (error instanceof MediaError ? error.message : otherwise);

export const isNative = Capacitor.isNativePlatform();
export const isAndroid = Capacitor.getPlatform() === "android";
export const isVideo = (file) => file.type.startsWith("video/") || (!file.type && VIDEO_NAMES.test(file.name));
export const fileEnding = (file) => (file.name.match(/\.(\w+)$/)?.[1] || (isVideo(file) ? "mp4" : "jpg")).toLowerCase();

// A smaller copy: quick to send, the right way up, and without the place it was taken
async function shrinkPhoto(file, side) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const scale = Math.min(1, side / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.naturalWidth * scale);
    canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (!blob) throw new Error("No picture came out");
    return new File([blob], "photo.jpg", { type: "image/jpeg" });
  } catch {
    throw new MediaError("Couldn't read that photo. Try another one.");
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Length in seconds, or null when the phone won't say
function videoSeconds(file) {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    const url = URL.createObjectURL(file);
    const finish = (then, value) => {
      clearTimeout(timer);
      URL.revokeObjectURL(url);
      then(value);
    };
    const timer = setTimeout(() => finish(resolve, null), 8000);
    video.muted = true;
    video.playsInline = true;
    video.preload = "metadata";
    video.onloadedmetadata = () => finish(resolve, Number.isFinite(video.duration) ? video.duration : null);
    video.onerror = () => finish(reject, new MediaError("Couldn't read that video. Try another one."));
    video.src = url;
    video.load();
  });
}

export async function preparePhoto(file, side = MAX_PHOTO_SIDE) {
  if (isVideo(file)) throw new MediaError("Pick a photo, not a video.");
  return shrinkPhoto(file, side);
}

export async function prepareMedia(file) {
  if (!isVideo(file)) return shrinkPhoto(file, MAX_PHOTO_SIDE);
  if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
    const size = Math.round(file.size / 1024 / 1024);
    throw new MediaError(isNative && !isAndroid
      ? `That video is ${size} MB and the limit is ${MAX_VIDEO_MB}. Pick it from your library instead, which makes it smaller.`
      : `That video is ${size} MB and the limit is ${MAX_VIDEO_MB}. Make it shorter and try again.`);
  }
  const seconds = await videoSeconds(file);
  if (seconds > MAX_VIDEO_SECONDS + 0.9) throw new MediaError(`Videos can be up to ${MAX_VIDEO_SECONDS} seconds. This one is ${Math.round(seconds)}.`);
  return file;
}

const CANCELLED = ["OS-PLUG-CAMR-0006", "OS-PLUG-CAMR-0017"];
const NOT_ALLOWED = "OS-PLUG-CAMR-0003";

// Opens the phone's own camera. Gives a file, or null if the person closed it.
async function capture(open, name, type) {
  try {
    const { webPath } = await open();
    const blob = await (await fetch(webPath)).blob();
    return new File([blob], name(webPath), { type: blob.type || type });
  } catch (error) {
    if (CANCELLED.includes(error?.code)) return null;
    if (error?.code === NOT_ALLOWED) throw new MediaError("Tribe can't use the camera. Turn it on in your phone's settings, under Tribe.");
    throw new MediaError("The camera didn't work. Try again.");
  }
}

export const takePhoto = ({ front = false } = {}) => capture(
  () => Camera.takePhoto({ quality: 90, cameraDirection: front ? CameraDirection.Front : CameraDirection.Rear }),
  () => "photo.jpg",
  "image/jpeg",
);

// On iPhone the video is also kept in the library, so a clip is never lost to a failed post
export const recordVideo = () => capture(
  () => Camera.recordVideo({ saveToGallery: !isAndroid, isPersistent: false }),
  (path) => `video.${path.match(/\.(\w+)$/)?.[1] || "mp4"}`,
  "video/mp4",
);
