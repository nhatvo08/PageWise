"use client";

import React from "react";
import { CheckCircle2, Circle, ListChecks } from "lucide-react";
import type { ChatTaskPlanPart } from "../types";

interface TaskPlanCardProps {
  part: ChatTaskPlanPart;
}

export const TaskPlanCard = React.memo(function TaskPlanCard({
  part,
}: TaskPlanCardProps) {
  const doneCount = part.steps.filter((s) => s.status === "done").length;

  return (
    <div
      className="my-2 rounded-xl border p-2.5 text-xs not-prose space-y-1.5"
      style={{
        backgroundColor: "var(--bg-secondary)",
        borderColor: "var(--border-subtle)",
      }}
    >
      <div className="flex items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1.5 font-semibold"
          style={{ color: "var(--text-primary)" }}
        >
          <ListChecks className="h-3.5 w-3.5" style={{ color: "var(--accent)" }} />
          <span>{part.title}</span>
        </span>
        <span
          className="font-mono text-[10.5px]"
          style={{ color: "var(--text-muted)" }}
        >
          {doneCount}/{part.steps.length}
        </span>
      </div>
      <div className="space-y-1">
        {part.steps.map((step, idx) => (
          <div key={idx} className="flex items-start gap-2 text-[11.5px]">
            {step.status === "done" ? (
              <CheckCircle2 className="h-3.5 w-3.5 mt-0.5 shrink-0 text-emerald-500" />
            ) : step.status === "in_progress" ? (
              <span
                className="pw-thinking-dot mt-1.5 inline-block h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: "var(--accent)" }}
              />
            ) : (
              <Circle
                className="h-3.5 w-3.5 mt-0.5 shrink-0 opacity-45"
                style={{ color: "var(--text-muted)" }}
              />
            )}
            <span
              style={{
                color:
                  step.status === "done"
                    ? "var(--text-muted)"
                    : "var(--text-primary)",
                textDecoration: step.status === "done" ? "line-through" : "none",
              }}
            >
              {step.title}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
});
