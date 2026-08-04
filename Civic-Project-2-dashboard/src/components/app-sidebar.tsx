import { Link, useRouterState } from "@tanstack/react-router";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarHeader,
  SidebarFooter,
} from "@/components/ui/sidebar";
import {
  Inbox, BarChart3, MapPin, Shield, Building2,
  Brain, Zap, Activity,
} from "lucide-react";

const NAV = [
  {
    group: "Operations",
    items: [
      { to: "/", icon: Inbox, label: "Incident Queue" },
      { to: "/analytics", icon: BarChart3, label: "Analytics" },
      { to: "/map", icon: MapPin, label: "Heatmap" },
    ],
  },
];

const DEPT_ITEMS = [
  { emoji: "💧", label: "Water Dept", key: "water" },
  { emoji: "🛣️", label: "Roads", key: "roads" },
  { emoji: "🌳", label: "Forest", key: "forest" },
  { emoji: "⚡", label: "Electricity", key: "electricity" },
  { emoji: "🗑️", label: "Sanitation", key: "sanitation" },
  { emoji: "📋", label: "Land", key: "land" },
  { emoji: "🌊", label: "Drainage", key: "drainage" },
];

export function AppSidebar() {
  const state = useRouterState();
  const path = state.location.pathname;
  const searchParams = new URLSearchParams(state.location.search);
  const deptParam = searchParams.get("dept");

  return (
    <Sidebar className="border-r border-border bg-card/60 backdrop-blur">
      <SidebarHeader className="px-4 py-4">
        <div className="flex items-center gap-2.5">
          <div
            className="flex size-9 items-center justify-center rounded-xl"
            style={{
              background: "linear-gradient(135deg, oklch(0.78 0.18 75), oklch(0.72 0.16 65))",
              boxShadow: "0 0 20px oklch(0.78 0.18 75 / 0.4)",
            }}
          >
            <Shield className="size-5 text-background" />
          </div>
          <div>
            <div className="font-display text-base font-bold gradient-text">CivicOps</div>
            <div className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
              Command Center
            </div>
          </div>
        </div>

        {/* AI Status */}
        <div className="mt-3 flex items-center gap-2 rounded-lg border border-border bg-background/50 px-3 py-2">
          <Brain className="size-3.5 text-blue-400 animate-pulse" />
          <span className="font-mono text-[10px] text-muted-foreground">AI Engine Active</span>
          <span className="ml-auto size-2 rounded-full bg-green-400 pulse-dot" />
        </div>
      </SidebarHeader>

      <SidebarContent className="px-2">
        {NAV.map((group) => (
          <SidebarGroup key={group.group}>
            <SidebarGroupLabel className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
              {group.group}
            </SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {group.items.map(({ to, icon: Icon, label }) => {
                  const active = path === to;
                  return (
                    <SidebarMenuItem key={to}>
                      <SidebarMenuButton asChild isActive={active}>
                        <Link
                          to={to}
                          className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-all ${
                            active
                              ? "bg-primary/10 text-primary font-medium"
                              : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                          }`}
                        >
                          <Icon
                            className={`size-4 ${active ? "text-primary" : ""}`}
                            style={active ? { filter: "drop-shadow(0 0 6px oklch(0.78 0.18 75 / 0.6))" } : {}}
                          />
                          {label}
                          {active && (
                            <span
                              className="ml-auto size-1.5 rounded-full"
                              style={{ background: "oklch(0.78 0.18 75)", boxShadow: "0 0 6px oklch(0.78 0.18 75)" }}
                            />
                          )}
                        </Link>
                      </SidebarMenuButton>
                    </SidebarMenuItem>
                  );
                })}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        ))}

        {/* Departments */}
        <SidebarGroup>
          <SidebarGroupLabel className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">
            Departments
          </SidebarGroupLabel>
          <SidebarGroupContent>
            <div className="space-y-1 px-1">
              <Link
                to="/"
                search={{ dept: undefined }}
                className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                  !deptParam
                    ? "bg-primary/10 text-primary font-medium"
                    : "text-muted-foreground hover:bg-muted/30 hover:text-foreground"
                }`}
              >
                <span>🌐</span>
                <span>All Departments</span>
              </Link>
              {DEPT_ITEMS.map((d) => {
                const active = deptParam === d.key;
                return (
                  <Link
                    key={d.key}
                    to="/"
                    search={{ dept: d.key }}
                    className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-xs transition-colors ${
                      active
                        ? "bg-primary/10 text-primary font-medium font-bold"
                        : "text-muted-foreground hover:bg-muted/30 hover:text-foreground"
                    }`}
                  >
                    <span>{d.emoji}</span>
                    <span>{d.label}</span>
                  </Link>
                );
              })}
            </div>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-border px-4 py-3">
        <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
          <Activity className="size-3 text-green-400" />
          <span className="font-mono">System Status: Operational</span>
        </div>
        <div className="mt-1 flex items-center gap-2 text-[10px] text-muted-foreground">
          <Zap className="size-3 text-primary" />
          <span className="font-mono">AI Routing: Online</span>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
