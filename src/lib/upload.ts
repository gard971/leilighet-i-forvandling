import type { Attachment } from "./types";

export interface PreparedImage {
  blob: Blob;
  width: number;
  height: number;
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Kunne ikke lage bilde"))), "image/jpeg", 0.85);
  });
}

/** Scales a photo down on the phone before upload, so uploads are quick and small. */
export async function prepareImage(file: Blob, maxSide = 1600): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Kunne ikke lage bilde");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return { blob: await canvasToBlob(canvas), width, height };
}

/** Renders the first page of a PDF to an image (used for floor plans). */
export async function pdfFirstPageToImage(file: File): Promise<Blob> {
  const pdfjs = await import("pdfjs-dist");
  const { default: pdfWorkerUrl } = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
  pdfjs.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const page = await doc.getPage(1);
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(3, 2000 / Math.max(base.width, base.height)) });
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(viewport.width);
  canvas.height = Math.round(viewport.height);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Kunne ikke lese PDF");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  return canvasToBlob(canvas);
}

export async function uploadBlob(blob: Blob, name: string): Promise<Attachment> {
  const form = new FormData();
  form.append("file", blob, name);
  const res = await fetch("/api/upload", { method: "POST", body: form, credentials: "same-origin" });
  if (!res.ok) throw new Error((await res.text()) || "Opplastingen feilet");
  return (await res.json()) as Attachment;
}

/** Uploads a picked file; photos are scaled down first, other files go up as they are. */
export async function uploadFile(file: File): Promise<Attachment> {
  if (file.type.startsWith("image/")) {
    try {
      const prepared = await prepareImage(file);
      return await uploadBlob(prepared.blob, file.name.replace(/\.[^.]+$/, "") + ".jpg");
    } catch {
      // A format the browser cannot read (for example HEIC on some phones): upload it untouched.
    }
  }
  return uploadBlob(file, file.name);
}

export const fileUrl = (fileId: string) => `/api/files/${fileId}`;
export const isImage = (mime: string) => /^image\/(jpeg|png|webp|gif)$/.test(mime);
