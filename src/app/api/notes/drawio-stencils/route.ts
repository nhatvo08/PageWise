import fs from "node:fs";
import path from "node:path";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, withApiHandler } from "@/shared/api/route-handler";
import { fetchExternalWithPinnedDns } from "@/lib/security/safe-fetch";

const querySchema = z.object({
  path: z
    .string()
    .trim()
    .min(5)
    .max(120)
    .regex(
      /^[a-z0-9][a-z0-9/_-]{0,100}\.xml$/i,
      "Library path must be a relative .xml path under jgraph/drawio-libs/libs/"
    ),
});

const DRAWIO_LIBS_RAW_BASE =
  "https://raw.githubusercontent.com/jgraph/drawio-libs/main/libs/";

/**
 * Strictly whitelisted proxy to fetch official draw.io XML libraries from `jgraph/drawio-libs`
 * on GitHub. Prevents arbitrary URL fetching (zero SSRF) and caps payload size to 5 MB.
 */
export const GET = withApiHandler(async (req: NextRequest) => {
  const rawPath = req.nextUrl.searchParams.get("path") ?? "";
  const parsed = querySchema.safeParse({ path: rawPath });
  if (!parsed.success) {
    throw new ApiError(
      400,
      "INVALID_STENCIL_PATH",
      parsed.error.issues[0]?.message || "Invalid path"
    );
  }
  const relPath = parsed.data.path;
  if (relPath.includes("..") || relPath.startsWith("/")) {
    throw new ApiError(400, "INVALID_STENCIL_PATH", "Path traversal is not allowed");
  }

  // Prefer local `libs/` directory first (zero network dependency, offline-ready)
  const libsRoot = path.resolve(process.cwd(), "libs");
  const localPath = path.resolve(libsRoot, relPath);
  if (localPath.startsWith(libsRoot + path.sep) && fs.existsSync(localPath)) {
    const xml = fs.readFileSync(localPath, "utf8");
    if (xml.includes("<mxlibrary") || xml.includes("<shape")) {
      return NextResponse.json({
        path: relPath,
        source: `local:libs/${relPath}`,
        xml,
      });
    }
  }

  const targetUrl = `${DRAWIO_LIBS_RAW_BASE}${relPath}`;
  const { response } = await fetchExternalWithPinnedDns(targetUrl, {
    headers: {
      Accept: "application/xml, text/xml, text/plain;q=0.9",
      "User-Agent": "PageWise-Canvas/1.0",
    },
    maxResponseBytes: 5 * 1024 * 1024,
  });

  if (!response.ok) {
    throw new ApiError(
      response.status === 404 ? 404 : 502,
      "DRAWIO_STENCIL_FETCH_FAILED",
      response.status === 404
        ? `Library "${relPath}" not found in jgraph/drawio-libs.`
        : `GitHub returned HTTP ${response.status} while fetching draw.io library.`
    );
  }

  const xml = await response.text();
  if (!xml.includes("<mxlibrary") && !xml.includes("<shape")) {
    throw new ApiError(
      422,
      "INVALID_STENCIL_XML",
      "Fetched file does not contain <mxlibrary> or <shape> definitions."
    );
  }

  return NextResponse.json({
    path: relPath,
    source: targetUrl,
    xml,
  });
});
