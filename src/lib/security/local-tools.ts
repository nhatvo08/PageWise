export function isLocalStdioMcpAllowed(): boolean {
  if (process.env.PAGEWISE_PUBLIC === "1" || /^(true|1)$/i.test(process.env.PAGEWISE_CLOUD_MODE?.trim() ?? "")) return false;
  return !/^(false|0)$/i.test(process.env.PAGEWISE_ENABLE_LOCAL_MCP?.trim() ?? "");
}
