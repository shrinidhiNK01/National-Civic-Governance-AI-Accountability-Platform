import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { aws } from "@/lib/aws";
import { BottomNav } from "@/components/Bottom";
import { SubmitReportFab } from "@/components/SubmitReport";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { user, error } = await aws.auth.getUser();
    if (error || !user) throw redirect({ to: "/auth" });
    return { user };
  },
  component: AuthedLayout,
});

function AuthedLayout() {
  return (
    <div className="mx-auto min-h-screen max-w-md bg-background">
      <Outlet />
      <SubmitReportFab />
      <BottomNav />
    </div>
  );
}
