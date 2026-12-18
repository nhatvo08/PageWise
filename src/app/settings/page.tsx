"use client";

import { TopNav } from "@/components/layout/TopNav";
import { SettingsWorkspace } from "@/features/settings";

export default function SettingsPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <TopNav />
      <SettingsWorkspace />
    </div>
  );
}
