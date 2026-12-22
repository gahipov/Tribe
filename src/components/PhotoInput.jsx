import { useState } from "react";
import { Camera, Image } from "lucide-react";
import { toast } from "sonner";
import { isAndroid, mediaMessage, takePhoto } from "@/lib/media";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

const row = "flex h-14 w-full cursor-pointer items-center gap-3 rounded-2xl bg-secondary px-4 text-base font-semibold";

function LibraryInput({ label, onFile }) {
  return (
    <input type="file" accept="image/*" aria-label={label} className="sr-only" onChange={(e) => {
      const file = e.target.files?.[0];
      e.target.value = ""; // so the same photo can be picked twice
      if (file) onFile(file);
    }} />
  );
}

// A button that gives one photo. The iPhone's own menu offers the camera and the library.
// Android's only offers the library, so there we ask first.
export default function PhotoInput({ label, onFile, front, className, children }) {
  const [asking, setAsking] = useState(false);
  if (!isAndroid) return <label className={className}>{children}<LibraryInput label={label} onFile={onFile} /></label>;

  const shoot = async () => {
    setAsking(false);
    try {
      const file = await takePhoto({ front });
      if (file) onFile(file);
    } catch (error) {
      toast.error(mediaMessage(error));
    }
  };
  return (
    <>
      <button type="button" aria-label={label} className={className} onClick={() => setAsking(true)}>{children}</button>
      <Dialog open={asking} onOpenChange={setAsking}>
        <DialogContent>
          <DialogHeader><DialogTitle>{label}</DialogTitle></DialogHeader>
          <button className={row} onClick={shoot}><Camera className="h-5 w-5" />Take a photo</button>
          <label className={row}><Image className="h-5 w-5" />Choose from library<LibraryInput label="Choose from library" onFile={(file) => { setAsking(false); onFile(file); }} /></label>
        </DialogContent>
      </Dialog>
    </>
  );
}
