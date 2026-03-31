/**
 * Fetches a listing image through the app origin so ZIP builds work (S3/Wix block browser CORS on direct fetch).
 */
export async function fetchImageViaProxy(imageUrl: string): Promise<Blob> {
  const res = await fetch('/api/proxy-image', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: imageUrl }),
  });
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const data = (await res.json()) as { error?: string };
      if (data.error) message = data.error;
    } catch {
      /* ignore */
    }
    throw new Error(message);
  }
  return res.blob();
}
