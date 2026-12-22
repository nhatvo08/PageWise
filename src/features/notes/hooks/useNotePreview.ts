import { useEffect, useState } from "react";

// Only derived views may lag behind typing. Save and AI actions always use the live text.
export function useNotePreview(content: string) {
  const [preview, setPreview] = useState(content);
  useEffect(() => {
    const timer = setTimeout(() => setPreview(content), 180);
    return () => clearTimeout(timer);
  }, [content]);
  return preview;
}
