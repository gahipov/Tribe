import { Outlet, Link, useLocation } from "react-router-dom";
import { Sun, Dumbbell, Beef, BookOpen, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { COURSES } from "@/lib/courses";
import { Highlight } from "@/components/Motion";
import OfflineBanner from "@/components/OfflineBanner";
import UploadBanner from "@/components/UploadBanner";
import { WorkoutSessionProvider } from "@/lib/workoutSession";

// Your own page is behind the photo on Today
const TABS = [
  { path: "/", icon: Sun, label: "Today", tour: "today" },
  { path: "/workouts", icon: Dumbbell, label: "Train", tour: "train" },
  { path: "/nutrition", icon: Beef, label: "Eat", tour: "eat" },
  ...(COURSES.length ? [{ path: "/learn", icon: BookOpen, label: "Learn", tour: "learn" }] : []),
  { path: "/tribe", icon: Users, label: "Tribe", tour: "tribe" },
];

export default function Layout() {
  const { pathname } = useLocation();
  const today = pathname === "/";
  return (
    <WorkoutSessionProvider>
      <div className="flex h-dvh flex-col overflow-hidden bg-background">
        {/* Today's sunrise runs up behind the status bar; other screens start below it */}
        <main key={pathname} className="flex-1 overflow-y-auto overscroll-contain" style={today ? undefined : { paddingTop: "env(safe-area-inset-top)" }}>
          <Outlet />
        </main>
        <OfflineBanner />
        <UploadBanner />
        <nav aria-label="Main" className="z-50 flex-shrink-0 border-t border-char/[0.07] bg-card/90 backdrop-blur-xl" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
          <div className="mx-auto flex max-w-lg px-2 pb-1.5 pt-2">
            {TABS.map(({ path, icon: Icon, label, tour }) => {
              const active = path === "/" ? today : pathname.startsWith(path);
              return (
                <Link
                  key={path}
                  to={path}
                  data-tour={tour}
                  aria-current={active ? "page" : undefined}
                  className={cn("flex flex-1 flex-col items-center gap-1 transition active:scale-95", active ? "text-foreground" : "text-muted-foreground")}
                >
                  <span className={cn("relative flex h-8 w-14 items-center justify-center")}>
                    {active && <Highlight id="tab" className="bg-sun" />}
                    <Icon className="relative h-[22px] w-[22px]" strokeWidth={active ? 2.1 : 1.8} />
                  </span>
                  <span className={cn("text-[11px] leading-none", active ? "font-semibold" : "font-medium")}>{label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      </div>
    </WorkoutSessionProvider>
  );
}
