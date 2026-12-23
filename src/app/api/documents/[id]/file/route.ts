import {Readable} from "node:stream";
import {fileMime} from "@/lib/adapters/formats";
import { withApiHandler } from "@/shared/api/route-handler";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import fs from "fs";
import { getDb, resolveUploadFilePath, schema } from "@/db";
import { buildAttachmentContentDisposition } from "@/lib/content-disposition";

const MIME_BY_TYPE: Record<string, string> = {
  pdf: "application/pdf",
  epub: "application/epub+zip",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  md: "text/markdown; charset=utf-8",
  txt: "text/plain; charset=utf-8",
  html: "text/html; charset=utf-8",
};

export const GET = withApiHandler(async (
  req: Request,
  context: { params: Promise<{ id: string }> }
) => {
  const { id } = await context.params;
  const db = getDb();
  const doc = db
    .select({id:schema.documents.id,fileName:schema.documents.fileName,fileType:schema.documents.fileType,filePath:schema.documents.filePath})
    .from(schema.documents)
    .where(eq(schema.documents.id, id))
    .get();

  const resolvedPath = doc ? resolveUploadFilePath(doc.filePath) : null;
  if (!doc || !resolvedPath) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const size = fs.statSync(resolvedPath).size;
  const contentType = MIME_BY_TYPE[doc.fileType] || fileMime(doc.fileName);
  const rawFileName = doc.fileName || `${doc.id}.${doc.fileType}`;

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Content-Length": String(size),
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  };

  // Prevent stored XSS if a user navigates directly to uploaded/imported HTML or non-PDF files
  if (doc.fileType !== "pdf" && !/^(image\/(png|jpeg|webp|gif|bmp)$|audio\/|video\/)/.test(contentType)) {
    headers["Content-Disposition"] = buildAttachmentContentDisposition(rawFileName);
    headers["Content-Security-Policy"] = "sandbox";
  }

  headers["Accept-Ranges"]="bytes";
  const range=req.headers.get("range");
  let start=0,end=size-1;
  if(range){
    const match=/^bytes=(\d*)-(\d*)$/i.exec(range.trim());
    if(match){
      start=match[1]?Number(match[1]):Math.max(0,size-Number(match[2]));
      if(match[1]&&match[2])end=Math.min(end,Number(match[2]));
    }
    if(!match||start>end||start>=size)return new NextResponse(null,{status:416,headers:{"Content-Range":"bytes */"+size}});
    headers["Content-Range"]="bytes "+start+"-"+end+"/"+size;
    headers["Content-Length"]=String(end-start+1);
  }
  const stream=size&&req.method!=="HEAD"?Readable.toWeb(fs.createReadStream(resolvedPath,{start,end})) as ReadableStream<Uint8Array>:null;
  return new NextResponse(stream,{status:range?206:200,headers});
});
