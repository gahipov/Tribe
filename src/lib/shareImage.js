import { Directory, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { isNative } from "@/lib/media";

const asBase64 = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result.split(",")[1]);
  reader.onerror = () => reject(reader.error);
  reader.readAsDataURL(file);
});

// Opens the phone's share menu with a picture. Browsers without one save the picture instead.
// Gives "shared", "saved", or null if the person closed the menu.
export async function shareImage(file) {
  try {
    if (isNative) {
      const { uri } = await Filesystem.writeFile({ path: file.name, data: await asBase64(file), directory: Directory.Cache });
      await Share.share({ files: [uri] });
      return "shared";
    }
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return "shared";
    }
  } catch (error) {
    if (error?.name === "AbortError" || /cancel/i.test(error?.message || "")) return null;
    throw error;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  return "saved";
}
