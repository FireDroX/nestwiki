export function mediaRawUrl(
  baseUrl: string,
  attachment: { id: string; filename: string; mimeType: string },
): string {
  const rawUrl = `${baseUrl}/api/media/${attachment.id}/raw`;
  const isPdf =
    attachment.mimeType === 'application/pdf' ||
    attachment.filename.toLowerCase().endsWith('.pdf');
  return isPdf
    ? `${rawUrl}/${encodeURIComponent(attachment.filename)}`
    : rawUrl;
}
