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
  return fetch("/api/documents", { method: "POST", body: form });
}
