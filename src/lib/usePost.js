import { toast } from "sonner";
import { supabase } from "@/api/supabaseClient";
import { useAuth } from "@/lib/AuthContext";
import { fileEnding, isVideo } from "@/lib/media";
import { newId } from "@/lib/offline";
import { createTusUpload, getPublicUrl } from "@/lib/tusUpload";
import { useUpload } from "@/lib/uploadContext";

const ALREADY_SAVED = "23505"; // an earlier try got through, but its answer was lost

export function usePost() {
  const { user } = useAuth();
  const { status, startUpload, onUploadProgress, onSuccess, onError } = useUpload();

  const savePost = async (fields) => {
    const { error } = await supabase.from("posts").insert({
      media_url: null,
      media_type: null,
      user_id: user.id,
      author_name: user.full_name || "Tribe member",
      author_image: user.profile_image || "",
      ...fields,
    });
    if (error && error.code !== ALREADY_SAVED) throw error;
  };

  // Uploads in the background, then adds the post. A retry carries on from where it stopped.
  // Gives false when an earlier post is still on its way.
  const postMedia = (file, content) => {
    if (status === "uploading" || status === "error") {
      toast.info("Your last post is still uploading. Give it a moment.");
      return false;
    }
    const id = newId();
    const path = `${user.id}/${id}.${fileEnding(file)}`;
    let uploaded = false;
    const finish = async () => {
      uploaded = true;
      try {
        await savePost({ id, content: content.trim(), media_url: getPublicUrl(path), media_type: isVideo(file) ? "video" : "image" });
        onSuccess();
      } catch (error) {
        onError(error);
      }
    };
    const upload = createTusUpload(file, path, { onProgress: onUploadProgress, onSuccess: finish, onError });
    startUpload(() => (uploaded ? finish() : upload.start()));
    return true;
  };

  return { savePost, postMedia };
}
