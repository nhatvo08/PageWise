import { TopNav } from "@/components/layout/TopNav";
import { DashboardWorkspace } from "@/features/dashboard";

export default function DashboardPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <TopNav />
      <DashboardWorkspace />
    </div>
  );
}
