import { vi } from "vitest";

// Existing route unit tests seed the isolated root DB directly. The account
// integration tests exercise the full wrapper with cookies and real storage.
vi.mock("@/features/auth/server", () => ({
  withAuthenticatedWorkspace: (_request: Request | undefined, run: () => Promise<Response>) => run(),
}));
