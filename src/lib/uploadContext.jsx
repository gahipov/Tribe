import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { queryClientInstance } from "@/lib/query-client";

const UploadContext = createContext(null);

// Answers that stay the same however often you try
const REFUSED = { 413: "That file is too big to post.", 415: "That kind of file can't be posted." };

export function UploadProvider({ children }) {
  const [status, setStatus] = useState("idle"); // idle, uploading, success, error or refused
  const [progress, setProgress] = useState(0); // 0-100
  const [error, setError] = useState(null);
  const startRef = useRef(null); // begins the upload, or carries on with it
  const timerRef = useRef(null);

  const startUpload = useCallback((start) => {
    clearTimeout(timerRef.current);
    startRef.current = start;
    setStatus("uploading");
    setProgress(0);
    setError(null);
    start();
  }, []);

  const onUploadProgress = useCallback((percent) => setProgress(percent), []);

  const onSuccess = useCallback(() => {
    clearTimeout(timerRef.current);
    startRef.current = null;
    setStatus("success");
    setProgress(100);
    queryClientInstance.invalidateQueries({ queryKey: ["posts"] });
    queryClientInstance.invalidateQueries({ queryKey: ["my-posts"] });
    timerRef.current = setTimeout(() => setStatus("idle"), 3000);
  }, []);

  const onError = useCallback((err) => {
    const refusal = REFUSED[err?.originalResponse?.getStatus?.()];
    setError(refusal || null);
    setStatus(refusal ? "refused" : "error");
  }, []);

  const retry = useCallback(() => {
    if (!startRef.current) return;
    setStatus("uploading");
    setError(null);
    startRef.current();
  }, []);

  const dismiss = useCallback(() => {
    startRef.current = null;
    setStatus("idle");
  }, []);

  // Carry on by itself when the signal or the person comes back
  useEffect(() => {
    if (status !== "error") return;
    const resume = () => { if (!document.hidden && navigator.onLine !== false) retry(); };
    window.addEventListener("online", resume);
    document.addEventListener("visibilitychange", resume);
    return () => {
      window.removeEventListener("online", resume);
      document.removeEventListener("visibilitychange", resume);
    };
  }, [status, retry]);

  return (
    <UploadContext.Provider value={{ status, progress, error, startUpload, onUploadProgress, onSuccess, onError, retry, dismiss }}>
      {children}
    </UploadContext.Provider>
  );
}

export function useUpload() {
  const context = useContext(UploadContext);
  if (!context) throw new Error("useUpload must be used inside UploadProvider");
  return context;
}
