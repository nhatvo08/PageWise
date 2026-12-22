"use client";

import { Suspense } from "react";
import { SettingsWorkspace } from "@/features/settings";

export default function SettingsPage() {
  return (
    <Suspense fallback={null}>
      <SettingsWorkspace />
    </Suspense>
  );
}
