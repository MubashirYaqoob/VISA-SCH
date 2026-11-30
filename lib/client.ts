// Browser-side helpers.

// Downscale photos before upload: keeps requests small (Vercel body limit)
// and fast on mobile data. PDFs are passed through unchanged.
export async function compressImage(file: File, maxSide = 1600, quality = 0.82): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  if (scale === 1 && file.size < 900_000) return file;
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob: Blob = await new Promise((res) => canvas.toBlob((b) => res(b!), "image/jpeg", quality));
  return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
}

export async function postJSON<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data as T;
}

export const SAMPLE_FILES = [
  "/samples/fraud-1-offer-letter.png",
  "/samples/fraud-2-contract.png",
  "/samples/fraud-3-agent-chat.png",
];

export async function loadSamples(): Promise<File[]> {
  return Promise.all(
    SAMPLE_FILES.map(async (url) => {
      const blob = await (await fetch(url)).blob();
      return new File([blob], url.split("/").pop()!, { type: blob.type || "image/png" });
    })
  );
}
