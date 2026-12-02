export function mediaRawUrl(
  baseUrl: string,
  attachment: { id: string; filename: string; mimeType: string },
): string {
  const rawUrl = `${baseUrl}/api/media/${attachment.id}/raw`;
  if (attachment.mimeType !== 'application/pdf') return rawUrl;
  const encodedFilename = encodeURIComponent(attachment.filename)
    .replace(/\(/g, '%28')
    .replace(/\)/g, '%29');
  return `${rawUrl}/${encodedFilename}`;
}
