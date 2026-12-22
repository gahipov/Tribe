import * as tus from "tus-js-client";
import { supabase } from "@/api/supabaseClient";

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const BUCKET = "media";
const CHUNK_SIZE = 6 * 1024 * 1024; // the size Supabase requires

// An upload to the media bucket that can stop and carry on. Call start() to begin, and again to resume.
export function createTusUpload(file, objectPath, { onProgress, onSuccess, onError }) {
  const upload = new tus.Upload(file, {
    endpoint: `${SUPABASE_URL}/storage/v1/upload/resumable`,
    retryDelays: [0, 3000, 5000, 10000, 20000],
    chunkSize: CHUNK_SIZE,
    headers: { "x-upsert": "true" },
    metadata: {
      bucketName: BUCKET,
      objectName: objectPath,
      contentType: file.type || "application/octet-stream",
      cacheControl: "31536000",
    },
    // By path, so posting the same file twice doesn't pick up the first upload
    fingerprint: async () => `tribe-${objectPath}`,
    removeFingerprintOnSuccess: true,
    // Asked for on every request, because a slow upload can outlive one sign-in token
    onBeforeRequest: async (request) => {
      const { data: { session } } = await supabase.auth.getSession();
      request.setHeader("authorization", `Bearer ${session?.access_token}`);
    },
    onProgress: (sent, total) => onProgress(Math.round((sent / total) * 100)),
    onSuccess: () => onSuccess(),
    onError,
  });

  const start = async () => {
    try {
      const [previous] = await upload.findPreviousUploads();
      if (previous) upload.resumeFromPreviousUpload(previous);
      upload.start();
    } catch (error) {
      onError(error);
    }
  };
  return { start };
}

export function getPublicUrl(objectPath) {
  return supabase.storage.from(BUCKET).getPublicUrl(objectPath).data.publicUrl;
}
