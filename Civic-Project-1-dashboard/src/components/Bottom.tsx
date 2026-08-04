import { Link, useRouterState } from "@tanstack/react-router";
import { Home, User, MapPin, BarChart2 } from "lucide-react";

const NAV_ITEMS = [
  { to: "/feed" as const, icon: Home, label: "Feed" },
  { to: "/map" as const, icon: MapPin, label: "Map" },
  { to: "/profile" as const, icon: User, label: "Profile" },
] as const;

export function BottomNav() {
  const state = useRouterState();
  const path = state.location.pathname;

  return (
    <nav className="bottom-nav">
      <div
        className="glass-strong flex items-center justify-around rounded-2xl px-2 py-3"
        style={{
          boxShadow: "0 -4px 30px oklch(0 0 0 / 0.4), 0 0 0 1px oklch(1 0 0 / 0.06)",
        }}
      >
        {NAV_ITEMS.map(({ to, icon: Icon, label }) => {
          const active = path === to || path.startsWith(to + "/");
          return (
            <Link
              key={to}
              to={to}
              className={`flex flex-col items-center gap-1 px-5 py-1 transition-all duration-200 ${
                active ? "scale-105" : "opacity-50 hover:opacity-80"
              }`}
            >
              <div
                className={`flex size-10 items-center justify-center rounded-xl transition-all duration-200 ${
                  active
                    ? "text-white"
                    : "text-muted-foreground"
                }`}
                style={
                  active
                    ? {
                        background: "linear-gradient(135deg, oklch(0.65 0.22 255), oklch(0.6 0.2 280))",
                        boxShadow: "0 0 16px oklch(0.65 0.22 255 / 0.5)",
                      }
                    : {}
                }
              >
                <Icon className="size-5" />
              </div>
              <span
                className={`text-[10px] font-medium ${
                  active ? "text-primary" : "text-muted-foreground"
                }`}
              >
                {label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
