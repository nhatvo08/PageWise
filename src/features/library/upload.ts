export async function uploadFiles(
  files: File[], send: (file: File) => Promise<void>, fallback: string
) {
  const errors: string[] = [];
  const failed: File[] = [];
  for (const file of files) {
    try {
      await send(file);
    } catch (err) {
      failed.push(file);
      errors.push(file.name + " — " + (err instanceof Error ? err.message : fallback));
    }
  }
  return { errors, failed };
}

export async function uploadDocument(form: FormData) {
  const file = form.get("file");
  const chunk = 3 * 1024 ** 2;
  if (process.env.NEXT_PUBLIC_PAGEWISE_CHUNKS === "1" && file instanceof File && file.size > chunk) {
    if (file.size > 50 * 1024 ** 2) throw new Error("50 MB maximum");
    const upload = crypto.randomUUID();
    for (let offset = 0; offset < file.size; offset += chunk) {
      const part = new FormData();
      part.set("upload", upload);
      part.set("offset", String(offset));
      part.set("part", file.slice(offset, offset + chunk));
      const res = await fetch("/api/documents/parts", { method: "POST", body: part });
      if (!res.ok) return res;
    }
    form.delete("file");
    form.set("upload", upload);
    form.set("size", String(file.size));
    form.set("name", file.name);
  }
  return fetch("/api/documents", { method: "POST", body: form });
}
