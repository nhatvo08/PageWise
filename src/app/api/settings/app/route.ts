import { NextResponse } from "next/server";
import { getDb, schema } from "@/db";

export async function GET() {
  const db = getDb();
  const rows = db.select().from(schema.appSettings).all();
  const settings: Record<string, string> = {
    theme: "light",
    locale: "vi",
    dailyGoalMinutes: "30",
    learnerLevel: "intermediate",
    explanationStyle: "balanced",
    preserveEnglishTerms: "true",
    customStudyInstructions: "",
  };
  for (const row of rows) {
    settings[row.key] = row.value;
  }
  return NextResponse.json({ settings });
}

export async function PUT(req: Request) {
  try {
    const body = (await req.json()) as Record<string, string | number | boolean>;
    const db = getDb();
    const now = Date.now();
    const allowed = new Set([
      "theme",
      "locale",
      "dailyGoalMinutes",
      "learnerLevel",
      "explanationStyle",
      "preserveEnglishTerms",
      "customStudyInstructions",
    ]);

    for (const [key, val] of Object.entries(body)) {
      if (!allowed.has(key)) continue;
      const strVal = String(val);
      db.insert(schema.appSettings)
        .values({ key, value: strVal, updatedAt: now })
        .onConflictDoUpdate({
          target: schema.appSettings.key,
          set: { value: strVal, updatedAt: now },
        })
        .run();
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to save settings";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
