import { useId } from "react";
import { cn } from "@/lib/utils";
import { Highlight } from "@/components/Motion";
import { Loader2 } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

// Shared building blocks, so every screen has the same rhythm.

export function Screen({ children, className }) {
  return <div className={cn("settle mx-auto max-w-lg px-5 pb-10 pt-5", className)}>{children}</div>;
}

export function ScreenHeader({ title, children }) {
  return (
    <header className="mb-5 flex min-h-11 items-center justify-between gap-3">
      <h1 className="font-title text-[32px] leading-none">{title}</h1>
      <div className="flex items-center gap-2">{children}</div>
    </header>
  );
}

export function Segments({ items, value, onChange, className }) {
  const group = useId();
  return (
    <div role="tablist" className={cn("mb-6 flex rounded-full bg-secondary p-1", className)}>
      {items.map(({ id, label, badge }) => (
        <button
          key={id}
          role="tab"
          aria-selected={value === id}
          onClick={() => onChange(id)}
          className={cn(
            "relative flex h-10 flex-1 items-center justify-center gap-1.5 rounded-full text-sm font-semibold transition-colors",
            value === id ? "text-foreground" : "text-muted-foreground"
          )}
        >
          {value === id && <Highlight id={group} className="bg-card shadow-card" />}
          <span className="relative">{label}</span>
          {badge > 0 && <span className="relative flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-bone">{badge}</span>}
        </button>
      ))}
    </div>
  );
}

export function Section({ title, action, children, className }) {
  return (
    <section className={cn("mt-8", className)}>
      <div className="mb-3 flex min-h-7 items-center justify-between gap-3">
        <h2 className="text-lg font-bold tracking-tight">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function TextButton({ className, ...props }) {
  return <button className={cn("-my-2 py-2 text-sm font-semibold text-primary active:opacity-60", className)} {...props} />;
}

export function Card({ className, ...props }) {
  return <div className={cn("overflow-hidden rounded-3xl bg-card shadow-card", className)} {...props} />;
}

export function IconButton({ label, className, ...props }) {
  return (
    <button
      aria-label={label}
      className={cn("flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-foreground transition active:scale-95 active:bg-secondary [&_svg]:h-5 [&_svg]:w-5", className)}
      {...props}
    />
  );
}

export function Avatar({ src, name, className }) {
  return (
    <span className={cn("relative flex h-11 w-11 flex-shrink-0 items-center justify-center overflow-hidden rounded-full bg-sea font-bold text-bone", className)}>
      {(name || "?")[0].toUpperCase()}
      {src && <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" onError={(e) => { e.currentTarget.hidden = true; }} />}
    </span>
  );
}

export function EmptyState({ icon: Icon, title, text, children, className }) {
  return (
    <div className={cn("flex flex-col items-center rounded-3xl bg-card shadow-card px-6 py-10 text-center", className)}>
      <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-sun text-char"><Icon className="h-6 w-6" /></span>
      <h3 className="font-title text-[21px] leading-tight">{title}</h3>
      {text && <p className="mt-1.5 max-w-[17rem] text-[15px] text-muted-foreground">{text}</p>}
      {children && <div className="mt-5">{children}</div>}
    </div>
  );
}

export function Loading({ className }) {
  return (
    <div role="status" aria-label="Loading" className={cn("flex justify-center py-16", className)}>
      <Loader2 className="h-6 w-6 animate-spin text-primary" />
    </div>
  );
}

export function Confirm({ open, onClose, title, text, action = "Delete", onConfirm }) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{text}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
