import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { supabase } from "@/api/supabaseClient";
import AuthLayout, { FormError } from "@/components/AuthLayout";
import SocialSignIn from "@/components/SocialSignIn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email, password });
    if (err) { setError(err.message); setLoading(false); }
    else navigate("/");
  };

  return (
    <AuthLayout title="Welcome back" footer={<>New here? <Link to="/register" className="font-semibold text-primary">Join the Tribe</Link></>}>
      <FormError>{error}</FormError>
      <SocialSignIn onError={setError}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div><Label htmlFor="email">Email</Label><Input id="email" type="email" autoComplete="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
          <div>
            <Label htmlFor="password">Password</Label>
            <Input id="password" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            <Link to="/forgot-password" className="mt-1 inline-block py-2 text-sm font-semibold text-primary">Forgot your password?</Link>
          </div>
          <Button type="submit" size="lg" className="w-full" disabled={loading}>{loading && <Loader2 className="animate-spin" />}Log in</Button>
        </form>
      </SocialSignIn>
    </AuthLayout>
  );
}
