import { useState } from "react";
import { Link } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import AuthLayout, { FormError } from "@/components/AuthLayout";
import SocialSignIn from "@/components/SocialSignIn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Register() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (password !== confirmPassword) { setError("The passwords don't match."); return; }
    setLoading(true);
    const { error: err } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } });
    if (err) setError(err.message);
    else setSent(true);
    setLoading(false);
  };

  if (sent) return (
    <AuthLayout title="Check your email" subtitle={`We sent a link to ${email}. Open it, then come back and log in.`}>
      <Button asChild size="lg" className="w-full"><Link to="/login">Log in</Link></Button>
    </AuthLayout>
  );

  return (
    <AuthLayout title="Join the Tribe" footer={<>Already in? <Link to="/login" className="font-semibold text-primary">Log in</Link></>}>
      <FormError>{error}</FormError>
      <SocialSignIn onError={setError}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div><Label htmlFor="email">Email</Label><Input id="email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <div><Label htmlFor="password">Password</Label><Input id="password" type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
          <div><Label htmlFor="confirm">Password again</Label><Input id="confirm" type="password" autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} required /></div>
          <Button type="submit" size="lg" className="w-full" disabled={loading}>{loading && <Loader2 className="animate-spin" />}Create account</Button>
        </form>
      </SocialSignIn>
    </AuthLayout>
  );
}
