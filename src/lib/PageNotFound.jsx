import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";

export default function PageNotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center bg-background p-6 text-center">
      <h1 className="font-display text-[40px] uppercase leading-none">Nothing here</h1>
      <p className="mt-2 text-base text-muted-foreground">This page doesn't exist.</p>
      <Button asChild size="lg" className="mt-6"><Link to="/">Back to Today</Link></Button>
    </div>
  );
}
