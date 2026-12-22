import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Mail } from "lucide-react";
import { signInWithApple, signInWithGoogle } from "@/lib/appleAuth";
import { Button } from "@/components/ui/button";

const TERMS = "https://doc-hosting.flycricket.io/tribe-terms-of-use/62be134f-66f3-4e9c-9ccf-3e5070a1cf81/terms";
const PRIVACY = "https://doc-hosting.flycricket.io/tribe-privacy-policy/7e096891-025c-41fc-8151-f9a99d5c962f/privacy";

// Apple and Google first; the email form opens underneath when it is wanted
export default function SocialSignIn({ onError, children }) {
  const [busy, setBusy] = useState(false);
  const [showEmail, setShowEmail] = useState(false);
  const navigate = useNavigate();

  const run = (signIn, name) => async () => {
    onError("");
    setBusy(true);
    try {
      await signIn();
      navigate("/");
    } catch (e) {
      onError(e.message || `${name} sign in didn't work. Try again.`);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="grid gap-3">
        <Button size="lg" className="bg-char text-bone" disabled={busy} onClick={run(signInWithApple, "Apple")}>
          <svg aria-hidden="true" viewBox="0 0 24 24" fill="currentColor"><path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.7 9.05 7.42c1.39.07 2.35.74 3.15.8 1.2-.22 2.35-.93 3.62-.84 1.54.13 2.7.77 3.44 1.94-3.13 1.87-2.39 5.98.53 7.14-.62 1.61-1.44 3.21-2.74 3.82zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/></svg>
          Continue with Apple
        </Button>
        <Button size="lg" variant="outline" className="bg-card" disabled={busy} onClick={run(signInWithGoogle, "Google")}>
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
          Continue with Google
        </Button>
        {!showEmail && <Button size="lg" variant="secondary" onClick={() => setShowEmail(true)}><Mail />Use email</Button>}
      </div>
      {showEmail && <div className="mt-6 border-t border-char/10 pt-6">{children}</div>}
      <p className="mt-5 text-center text-[13px] leading-relaxed text-muted-foreground">
        By continuing you agree to the <a href={TERMS} target="_blank" rel="noopener noreferrer" className="underline">terms of use</a> and <a href={PRIVACY} target="_blank" rel="noopener noreferrer" className="underline">privacy policy</a>.
      </p>
    </>
  );
}
