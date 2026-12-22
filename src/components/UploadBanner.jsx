import { useUpload } from "@/lib/uploadContext";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export default function UploadBanner() {
  const { status, progress, retry } = useUpload();

  if (status === "idle") return null;

  const isUploading = status === "uploading";
  const isSuccess = status === "success";
  const isError = status === "error";

  const Icon = isUploading ? Loader2 : isSuccess ? Check : AlertCircle;
  return (
    <div role="status" className={cn("relative flex-shrink-0 overflow-hidden text-bone", isError ? "bg-primary" : "bg-char")}>
      {isUploading && <div className="absolute inset-y-0 left-0 bg-white/15 transition-[width] duration-300" style={{ width: `${progress}%` }} />}
      <button disabled={!isError} onClick={retry} className="relative flex h-12 w-full items-center gap-3 px-5 text-left text-[15px] font-semibold">
        <Icon className={cn("h-5 w-5", isUploading && "animate-spin", isSuccess && "text-sun")} />
        {isUploading ? `Posting, ${progress}%` : isSuccess ? "Posted" : "Upload didn't finish. Tap to try again."}
      </button>
    </div>
  );
}
