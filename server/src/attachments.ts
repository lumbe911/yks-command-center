import fs from "fs";
import path from "path";
import crypto from "crypto";

export const UPLOAD_DIR = path.resolve(__dirname, "..", "data", "uploads");
export const MAX_PDF_BYTES = 8 * 1024 * 1024;

export function ensureUploadDir() {
  if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

function safeName(name: unknown): string {
  const raw = String(name || "").replace(/[\\/:*?"<>|\r\n]/g, " ").trim();
  const cleaned = raw.replace(/\s+/g, " ");
  if (!cleaned) return "odev.pdf";
  return (cleaned.toLowerCase().endsWith(".pdf") ? cleaned : cleaned + ".pdf").slice(0, 120);
}

// İstemci FileReader ile data URL olarak gönderir; ham base64 de kabul edilir.
export function savePdf(base64Input: string, originalName?: unknown): { name: string; file: string } {
  const raw = String(base64Input || "").trim();
  const match = /^data:[^;]*;base64,(.+)$/s.exec(raw);
  const payload = match ? match[1] : raw;
  if (!payload || !/^[A-Za-z0-9+/=\s]+$/.test(payload)) throw new Error("Geçersiz PDF dosyası");
  const buf = Buffer.from(payload.replace(/\s+/g, ""), "base64");
  if (!buf.length || buf.length > MAX_PDF_BYTES) throw new Error("PDF dosyası en fazla 8 MB olabilir");
  if (!buf.subarray(0, 5).toString("ascii").startsWith("%PDF-")) throw new Error("Yalnızca PDF dosyası yükleyebilirsiniz");
  ensureUploadDir();
  const file = crypto.randomUUID() + ".pdf";
  fs.writeFileSync(path.join(UPLOAD_DIR, file), buf);
  return { name: safeName(originalName), file };
}

export function safeLink(url: unknown): string | null {
  const raw = String(url || "").trim();
  if (!raw) return null;
  if (raw.length > 2000) throw new Error("Bağlantı çok uzun");
  if (!/^https?:\/\/[^\s]+$/i.test(raw)) throw new Error("Bağlantı http:// veya https:// ile başlamalı");
  return raw;
}

export type AttachmentInput = {
  attachment_name: string | null;
  attachment_file: string | null;
  attachment_url: string | null;
};

export function parseAttachment(body: any, allowPdf: boolean): AttachmentInput {
  const fileRaw = body?.attachment_file ? String(body.attachment_file) : null;
  const urlRaw = body?.attachment_url ? String(body.attachment_url) : null;
  if (fileRaw && !allowPdf) throw new Error("PDF yükleme yetkin yok");
  if (fileRaw && urlRaw) throw new Error("PDF dosyası ile bağlantıyı birlikte ekleyemezsiniz");
  const url = fileRaw ? null : safeLink(urlRaw);
  if (urlRaw && !url) throw new Error("Geçersiz bağlantı");
  const file = fileRaw ? savePdf(fileRaw, body.attachment_name) : null;
  return {
    attachment_name: file ? file.name : (body?.attachment_name ? String(body.attachment_name).slice(0, 120) : null),
    attachment_file: file ? file.file : null,
    attachment_url: url,
  };
}

export function attachmentView(row: any, kind: "assignment" | "post" | "material") {
  const file = kind === "material" ? row?.file : row?.attachment_file;
  const name = kind === "material" ? row?.name : row?.attachment_name;
  const link = kind === "material" ? row?.url : row?.attachment_url;
  if (file) {
    return {
      kind: "pdf" as const,
      name: name || "PDF dosyası",
      url: `/api/attachments/${kind}/${row.id}`,
    };
  }
  const safe = safeLink(link);
  if (safe) return { kind: "link" as const, name: name || safe, url: safe };
  return null;
}

export function removeAttachmentFile(file: string | null | undefined) {
  if (!file || !/^[a-f0-9-]+\.pdf$/i.test(file)) return;
  try { fs.unlinkSync(path.join(UPLOAD_DIR, file)); } catch {}
}

// Kopyalanan ödev/şablon/materyal eklerinin dosyaları birbirinden bağımsız olsun.
export function duplicateAttachmentFile(file: string | null | undefined): string | null {
  if (!file || !/^[a-f0-9-]+\.pdf$/i.test(file)) return null;
  ensureUploadDir();
  const src = path.join(UPLOAD_DIR, file);
  if (!fs.existsSync(src)) return null;
  const copy = crypto.randomUUID() + ".pdf";
  fs.copyFileSync(src, path.join(UPLOAD_DIR, copy));
  return copy;
}
