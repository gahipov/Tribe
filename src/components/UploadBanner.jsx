import { AlertCircle, Check, Loader2 } from "lucide-react";
import { useUpload } from "@/lib/uploadContext";
import { useOffline } from "@/lib/offline";
import { cn } from "@/lib/utils";

export default function UploadBanner() {
  const { status, progress, error, retry, dismiss } = useUpload();
  const { offline } = useOffline();
  if (status === "idle") return null;

  const uploading = status === "uploading";
  const stopped = status === "error" || status === "refused";
  const waiting = status === "error" && offline;
  const Icon = uploading ? Loader2 : stopped ? AlertCircle : Check;
  const text = {
    uploading: `Posting, ${progress}%. Keep the app open.`,
    success: "Posted",
    refused: error,
    error: waiting ? "Your post goes up when you're back online." : "Your post didn't upload. Tap to try again.",
  }[status];
  return (
    <div role="status" className={cn("relative flex-shrink-0 overflow-hidden text-bone", stopped && !waiting ? "bg-primary" : "bg-char")}>
      {uploading && <div className="absolute inset-y-0 left-0 bg-white/15 transition-[width] duration-300" style={{ width: `${progress}%` }} />}
      <button disabled={!stopped} onClick={status === "refused" ? dismiss : retry} className="relative flex h-12 w-full items-center gap-3 px-5 text-left text-[15px] font-semibold">
        <Icon className={cn("h-5 w-5 flex-shrink-0", uploading && "animate-spin", status === "success" && "text-sun")} />{text}
      </button>
    </div>
  );
}
