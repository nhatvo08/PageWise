"use client";

import { useState } from "react";

export function UserAvatar({
  name,
  email,
  avatar,
  size = "sm",
}: {
  name?: string | null;
  email: string;
  avatar?: string | null;
  size?: "sm" | "md" | "lg";
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const label = (name?.trim() || email.split("@")[0] || email).trim();
  const initials = label
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || "")
    .join("")
    .toUpperCase()
    .slice(0, 2) || "U";

  const sizeClass =
    size === "lg"
      ? "h-16 w-16 text-lg"
      : size === "md"
        ? "h-10 w-10 text-sm"
        : "h-7 w-7 text-[11px]";

  if (avatar && !imgFailed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={avatar}
        alt={label}
        onError={() => setImgFailed(true)}
        className={`${sizeClass} shrink-0 rounded-full object-cover border border-border-strong`}
      />
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-bg-hover font-semibold text-text-primary border border-border-strong`}
    >
      {initials}
    </div>
  );
}
