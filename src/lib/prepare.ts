// Browser-only: prepares a tenant's files before anything leaves the device.
// 1. SHA-256 of the ORIGINAL bytes (WebCrypto), so the tenant can later prove the exhibit is unaltered.
// 2. The date: the photo's own EXIF capture time if present, else the file's modified date, each labelled.
// 3. A downscaled JPEG copy (longest side 1280 px) is what gets sent for analysis. The original stays here.
import type { EvidenceFile } from "./types";

const MAX_SIDE = 1280;

export const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
const pad = (n: number) => String(n).padStart(2, "0");
export const localStamp = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

async function exifDate(file: File): Promise<Date | null> {
  try {
    const { default: exifr } = await import("exifr");
    const tags = (await exifr.parse(file, ["DateTimeOriginal", "CreateDate"])) as { DateTimeOriginal?: Date; CreateDate?: Date } | undefined;
    const d = tags?.DateTimeOriginal ?? tags?.CreateDate;
    return d instanceof Date && !Number.isNaN(d.getTime()) ? d : null;
  } catch {
    return null;
  }
}

async function downscale(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

export async function prepareFile(file: File, index: number): Promise<EvidenceFile> {
  const bytes = await file.arrayBuffer();
  const sha256 = hex(await crypto.subtle.digest("SHA-256", bytes));
  const exif = await exifDate(file);
  const takenAt = exif ? localStamp(exif) : file.lastModified ? localStamp(new Date(file.lastModified)) : null;
  return {
    id: `E${index + 1}`,
    name: file.name,
    sha256,
    bytes: file.size,
    image: await downscale(file),
    takenAt,
    dateSource: exif ? "photo metadata" : takenAt ? "file date" : "none",
  };
}
