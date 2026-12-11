export function contentDispositionFilename(
  filename: string,
  disposition: "inline" | "attachment"
): string {
  const safe = filename.replace(/[\r\n"]/g, "_").slice(0, 200) || "document";
  const encoded = encodeURIComponent(safe);
  return `${disposition}; filename="${safe}"; filename*=UTF-8''${encoded}`;
}