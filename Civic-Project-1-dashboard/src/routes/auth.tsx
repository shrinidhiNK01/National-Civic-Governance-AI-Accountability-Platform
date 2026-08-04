import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { Loader2, MapPin, Shield, Eye, EyeOff, Sparkles, AlertTriangle } from "lucide-react";
import { aws } from "@/lib/aws";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { FuturisticGlobe } from "@/components/FuturisticGlobe";

export const Route = createFileRoute("/auth")({
  ssr: false,
  beforeLoad: async () => {
    const { user } = await aws.auth.getUser();
    if (user) throw redirect({ to: "/feed" });
  },
  component: AuthPage,
});

const TAGLINES = [
  "Your city. Your voice. Your power.",
  "Report it. Fix it. Live better.",
  "Every complaint counts. Every street matters.",
];

function AuthPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [showPass, setShowPass] = useState(false);
  const tagline = TAGLINES[Math.floor(Math.random() * TAGLINES.length)];

  const handle = async () => {
    setLoading(true);
    try {
      if (mode === "signin") {
        const { error } = await aws.auth.signIn(email, password);
        if (error) throw error;
        window.location.href = "/feed";
      } else {
        const { error } = await aws.auth.signUp(
          email,
          password,
          name || email.split("@")[0]
        );
        if (error) throw error;
        toast.success("✅ Account created! You can now Sign In.");
        setMode("signin");
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-10">
      {/* 3D Background Orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <FuturisticGlobe />
        <div
          className="absolute -top-40 -left-40 h-[500px] w-[500px] rounded-full opacity-20"
          style={{
            background: "radial-gradient(circle, oklch(0.65 0.22 255) 0%, transparent 70%)",
            filter: "blur(40px)",
            animation: "spin-slow 20s linear infinite",
          }}
        />
        <div
          className="absolute -bottom-40 -right-40 h-[400px] w-[400px] rounded-full opacity-15"
          style={{
            background: "radial-gradient(circle, oklch(0.72 0.26 280) 0%, transparent 70%)",
            filter: "blur(60px)",
          }}
        />
        <div
          className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-[600px] w-[600px] rounded-full opacity-5"
          style={{
            background: "radial-gradient(circle, oklch(0.72 0.26 270) 0%, transparent 70%)",
          }}
        />
      </div>

      {/* Card */}
      <div className="relative w-full max-w-sm animate-slide-in">
        {/* Logo */}
        <div className="mb-8 flex flex-col items-center text-center">
          <div
            className="mb-5 flex size-20 items-center justify-center rounded-3xl pulse-live"
            style={{
              background: "linear-gradient(135deg, oklch(0.65 0.22 255), oklch(0.72 0.26 280))",
              boxShadow: "0 0 40px oklch(0.65 0.22 255 / 0.5), 0 20px 40px oklch(0 0 0 / 0.4)",
            }}
          >
            <MapPin className="size-10 text-white" strokeWidth={1.5} />
          </div>
          <h1 className="font-display text-4xl font-bold gradient-text">CivicPulse</h1>
          <p className="mt-2 text-sm text-muted-foreground">{tagline}</p>

          {/* Trust badges */}
          <div className="mt-4 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1">
              <Shield className="size-3 text-status-resolved-foreground" />
              AI Monitored
            </span>
            <span className="h-1 w-1 rounded-full bg-border" />
            <span className="flex items-center gap-1">
              <Sparkles className="size-3 text-status-progress-foreground" />
              Smart Routing
            </span>
            <span className="h-1 w-1 rounded-full bg-border" />
            <span className="flex items-center gap-1">
              <AlertTriangle className="size-3 text-status-pending-foreground" />
              Civic Only
            </span>
          </div>
        </div>

        {/* Auth Form */}
        <div className="glass-strong rounded-3xl p-6 shadow-[var(--shadow-card)]">
          <Tabs value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
            <TabsList className="grid w-full grid-cols-2 rounded-2xl bg-muted/30 p-1">
              <TabsTrigger
                value="signin"
                className="rounded-xl data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                Sign In
              </TabsTrigger>
              <TabsTrigger
                value="signup"
                className="rounded-xl data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
              >
                Sign Up
              </TabsTrigger>
            </TabsList>

            <TabsContent value="signup" className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="name" className="text-xs text-muted-foreground">
                  Display Name
                </Label>
                <Input
                  id="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Priya Kumar"
                  className="glass rounded-xl border-border/50 bg-transparent"
                />
              </div>
            </TabsContent>

            <div className="mt-4 space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email" className="text-xs text-muted-foreground">
                  Email Address
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="glass rounded-xl border-border/50 bg-transparent"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-xs text-muted-foreground">
                  Password
                </Label>
                <div className="relative">
                  <Input
                    id="password"
                    type={showPass ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    minLength={6}
                    placeholder="Min. 6 characters"
                    className="glass rounded-xl border-border/50 bg-transparent pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass(!showPass)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </button>
                </div>
              </div>

              <Button
                onClick={handle}
                disabled={loading || !email || password.length < 6}
                className="w-full rounded-xl py-6 text-base font-semibold glow-primary"
                style={{
                  background: "linear-gradient(135deg, oklch(0.65 0.22 255), oklch(0.6 0.2 280))",
                  boxShadow: "0 0 30px oklch(0.65 0.22 255 / 0.4)",
                }}
                size="lg"
              >
                {loading ? (
                  <Loader2 className="mr-2 size-5 animate-spin" />
                ) : (
                  <MapPin className="mr-2 size-5" />
                )}
                {mode === "signin" ? "Enter CivicPulse" : "Join CivicPulse"}
              </Button>
            </div>
          </Tabs>

          {/* Disclaimer */}
          <p className="mt-4 text-center text-[10px] leading-relaxed text-muted-foreground">
            By joining, you agree to post only civic issues.
            <br />
            AI monitors all content — non-civic posts result in a{" "}
            <span className="text-status-rejected-foreground">3-month ban</span>.
          </p>
        </div>
      </div>
    </div>
  );
}
