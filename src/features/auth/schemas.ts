import { z } from "zod";

export const credentialsSchema = z.object({
  action: z.enum(["register", "login"]),
  email: z.string().trim().max(254).email().toLowerCase(),
  password: z.string().min(12).max(256),
});
export type Credentials = z.infer<typeof credentialsSchema>;
export type Account = { id: string; email: string };
