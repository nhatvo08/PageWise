"use client";

import dynamic from "next/dynamic";

export const ExtensionStudio = dynamic(
  () => import("./ExtensionStudio").then(module => module.ExtensionStudio),
  { ssr: false, loading: () => <div aria-busy className="h-32 animate-pulse rounded-xl bg-current/5" /> }
);
