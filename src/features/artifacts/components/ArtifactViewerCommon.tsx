import { translations, type Locale } from "@/lib/i18n/translations";
import { buildArtifactSeed, type TemplateKind } from "../templates";

export interface ViewerProps {
  locale: Locale;
  title: string;
  code: string;
  fileUrl?: string;
  onChangeCode: (code: string) => void;
}

export function InvalidArtifact({ kind, locale }: { kind: TemplateKind; locale: Locale }) {
  return (
    <div className="h-full overflow-auto p-5 text-sm">
      <p role="alert" className="text-[var(--danger)]">{translations[locale].studioInvalid}</p>
      <pre className="mt-4 overflow-auto rounded-lg bg-[var(--bg-secondary)] p-4 text-xs">
        {buildArtifactSeed(kind, locale).code}
      </pre>
    </div>
  );
}
