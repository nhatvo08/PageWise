"use client";

import { Suspense, useEffect } from "react";
import { useSearchParams } from "next/navigation";

interface Props {
  action: "new" | "upload";
  onCreate: (videoId: string | null) => void;
}

// Next keeps the current page mounted when only the query changes.
function Intent({ action, onCreate }: Props) {
  const params = useSearchParams();
  useEffect(() => {
    if (params.get(action) !== "1") return;
    const url = new URL(location.href);
    if (url.searchParams.get(action) !== "1") return;
    const video = url.searchParams.get("video");
    url.searchParams.delete(action);
    if (action === "upload") url.searchParams.delete("video");
    // Consume before dispatch so re-renders and Strict Mode cannot replay it.
    history.replaceState(null, "", url);
    onCreate(video);
  }, [params, action, onCreate]);
  return null;
}

export function QuickCreateIntent(props: Props) {
  return <Suspense fallback={null}><Intent {...props} /></Suspense>;
}
