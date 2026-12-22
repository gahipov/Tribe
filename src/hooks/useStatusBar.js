import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { StatusBar, Style } from "@capacitor/status-bar";

const BONE = "#f4efe6";

function apply(style, color) {
  StatusBar.setStyle({ style }).catch(() => {});
  if (Capacitor.getPlatform() === "android") StatusBar.setBackgroundColor({ color }).catch(() => {});
}

// Light status bar text for screens whose top edge is a dark colour.
// Goes back to dark text on bone when the screen closes.
export function useLightStatusBar(color) {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    apply(Style.Dark, color);
    return () => apply(Style.Light, BONE);
  }, [color]);
}
