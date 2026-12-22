import { AlertCircle, CloudOff } from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { retryFailed, useOffline } from "@/lib/offline";

export default function OfflineBanner() {
  const { user } = useAuth();
  const { queue, offline } = useOffline();
  const mine = queue.filter((op) => op.userId === user?.id);
  const failed = mine.filter((op) => op.failed).length;

  if (failed) return (
    <button onClick={retryFailed} className="flex h-11 w-full flex-shrink-0 items-center justify-center gap-2 bg-primary px-5 text-sm font-semibold text-bone">
      <AlertCircle className="h-4 w-4" />{failed === 1 ? "1 change" : `${failed} changes`} didn't sync. Tap to try again.
    </button>
  );
  if (!offline) return null;
  return (
    <p role="status" className="flex h-9 flex-shrink-0 items-center justify-center gap-2 bg-char px-5 text-[13px] font-medium text-bone">
      <CloudOff className="h-4 w-4" />{mine.length ? "Offline. Saved on this phone, syncs later." : "Offline. You can still train and log."}
    </p>
  );
}
