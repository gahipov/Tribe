// Photos and videos, from the camera or the library to a file that is ready to upload
import { Capacitor, registerPlugin } from "@capacitor/core";
import { Camera, CameraDirection, MediaType, MediaTypeSelection } from "@capacitor/camera";

export const MAX_VIDEO_SECONDS = 30;
const MAX_VIDEO_MB = 50; // the storage limit per file
const MAX_PHOTO_SIDE = 1600;
const LONGEST_VIDEO = MAX_VIDEO_SECONDS + 0.9; // a 30 second recording often runs a moment over
const VIDEO_NAMES = /\.(mp4|mov|m4v|webm|3gp)$/i;

// An error whose message can be shown as it is
class MediaError extends Error {}
export const mediaMessage = (error, otherwise = "Couldn't open that file. Try another one.") => (error instanceof MediaError ? error.message : otherwise);

export const isNative = Capacitor.isNativePlatform();
export const isAndroid = Capacitor.getPlatform() === "android";
export const isVideo = (file) => file.type.startsWith("video/") || (!file.type && VIDEO_NAMES.test(file.name));
export const fileEnding = (file) => (file.name.match(/\.(\w+)$/)?.[1] || (isVideo(file) ? "mp4" : "jpg")).toLowerCase();

const tooLong = (seconds) => new MediaError(`Videos can be up to ${MAX_VIDEO_SECONDS} seconds. This one is ${Math.round(seconds)}.`);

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

// Reads a file that the phone keeps outside the app's web side
async function readPhoneFile(webPath, name, type) {
  const blob = await (await fetch(webPath)).blob();
  return new File([blob], name, { type: blob.type || type });
}

// iPhones record far bigger videos than a post needs, so the app makes a smaller copy (ios/App/App/VideoShrinker.swift).
// If that doesn't work, the video goes up as it was recorded.
const VideoShrinker = registerPlugin("VideoShrinker");
const SHRINK_TIMEOUT = 90 * 1000;

async function smallerVideo({ uri, webPath }) {
  let timer;
  const timeout = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error("Shrinking took too long")), SHRINK_TIMEOUT); });
  try {
    const { seconds, uri: smaller } = await Promise.race([VideoShrinker.shrink({ uri, maxSeconds: LONGEST_VIDEO }), timeout]);
    if (seconds > LONGEST_VIDEO) throw tooLong(seconds);
    return await readPhoneFile(Capacitor.convertFileSrc(smaller), "video.mp4", "video/mp4");
  } catch (error) {
    if (error instanceof MediaError) throw error;
    console.warn("Couldn't shrink the video:", error);
    return readPhoneFile(webPath, `video.${webPath.match(/\.(\w+)$/)?.[1] || "mov"}`, "video/quicktime");
  } finally {
    clearTimeout(timer);
  }
}

// `picked` is a file, or on iPhone a video that is still on the phone: { uri, webPath }
export async function prepareMedia(picked) {
  const file = picked.uri ? await smallerVideo(picked) : picked;
  if (!isVideo(file)) return shrinkPhoto(file, MAX_PHOTO_SIDE);
  if (file.size > MAX_VIDEO_MB * 1024 * 1024) {
    const size = Math.round(file.size / 1024 / 1024);
    throw new MediaError(`That video is ${size} MB and the limit is ${MAX_VIDEO_MB}. Make it shorter and try again.`);
  }
  const seconds = await videoSeconds(file);
  if (seconds > LONGEST_VIDEO) throw tooLong(seconds);
  return file;
}

const CANCELLED = ["OS-PLUG-CAMR-0006", "OS-PLUG-CAMR-0017", "OS-PLUG-CAMR-0020"];
const NOT_ALLOWED = { "OS-PLUG-CAMR-0003": "use the camera", "OS-PLUG-CAMR-0005": "see your photos" };

// Opens the phone's own camera or library. Gives something for prepareMedia, or null if the person closed it.
async function ask(open, otherwise) {
  try {
    return await open();
  } catch (error) {
    if (CANCELLED.includes(error?.code)) return null;
    if (NOT_ALLOWED[error?.code]) throw new MediaError(`Tribe can't ${NOT_ALLOWED[error.code]}. Turn it on in your phone's settings, under Tribe.`);
    throw new MediaError(otherwise);
  }
}

const NO_CAMERA = "The camera didn't work. Try again.";

export const takePhoto = ({ front = false } = {}) => ask(async () => {
  const { webPath } = await Camera.takePhoto({ quality: 90, cameraDirection: front ? CameraDirection.Front : CameraDirection.Rear });
  return readPhoneFile(webPath, "photo.jpg", "image/jpeg");
}, NO_CAMERA);

// On iPhone the video is also kept in the library, so a clip is never lost to a failed post
export const recordVideo = () => ask(async () => {
  const { uri, webPath } = await Camera.recordVideo({ saveToGallery: !isAndroid, isPersistent: false });
  if (!isAndroid && uri) return { uri, webPath };
  return readPhoneFile(webPath, `video.${webPath.match(/\.(\w+)$/)?.[1] || "mp4"}`, "video/mp4");
}, NO_CAMERA);

// iPhone only: a file input would hand over the video without a way to make it smaller first
export const chooseMedia = () => ask(async () => {
  const { results: [picked] } = await Camera.chooseFromGallery({ mediaType: MediaTypeSelection.All });
  if (!picked) return null;
  return picked.type === MediaType.Video ? { uri: picked.uri, webPath: picked.webPath } : readPhoneFile(picked.webPath, "photo.jpg", "image/jpeg");
}, "Couldn't open that. Try another one.");
