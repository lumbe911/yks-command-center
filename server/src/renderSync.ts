// Render Free (geçici disk) için veri kalıcılığı: server/data (yks.db + uploads)
// özel bir GitHub deposuna tar.gz olarak yedeklenir ve açılışta geri yüklenir.
// Harici bağımlılık yok; ortam değişkenleri ayarlı değilse tamamen devre dışıdır.
//
//   DATA_BACKUP_REPO=KULLANICI/OZEL-DEPO   (zorunlu)
//   DATA_BACKUP_TOKEN=ghp_...              (zorunlu, contents:read + write)
//   DATA_BACKUP_BRANCH=main                (opsiyonel)
//   DATA_BACKUP_PATH=yks-data.tar.gz       (opsiyonel)

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { execFileSync } from "child_process";

const SERVER_DIR = path.resolve(__dirname, "..");
const DATA_DIR = path.join(SERVER_DIR, "data");
const DB_FILE = path.join(DATA_DIR, "yks.db");
const ARCHIVE = path.join(SERVER_DIR, ".render-data.tar.gz");
const LAST_HASH = path.join(SERVER_DIR, ".render-data.sha256");

function config() {
  const repo = process.env.DATA_BACKUP_REPO || "";
  const token = process.env.DATA_BACKUP_TOKEN || "";
  if (!repo || !token) return null;
  return {
    api: `https://api.github.com/repos/${repo}/contents/${process.env.DATA_BACKUP_PATH || "yks-data.tar.gz"}`,
    branch: process.env.DATA_BACKUP_BRANCH || "main",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "yks-command-center-render-sync",
    } as Record<string, string>,
  };
}

export function backupEnabled(): boolean {
  return !!config();
}

export async function pullBackup(): Promise<void> {
  const cfg = config();
  if (!cfg) return;
  // Yerel veri zaten varsa üzerine yazmayız (yerel geliştirme / sıcak yeniden başlatma).
  if (fs.existsSync(DB_FILE)) {
    console.log("[render-sync] Yerel veri mevcut; uzaktan geri yükleme atlandı.");
    return;
  }
  try {
    const res = await fetch(`${cfg.api}?ref=${encodeURIComponent(cfg.branch)}`, { headers: cfg.headers });
    if (res.status === 404) { console.log("[render-sync] Uzaktan yedek yok; boş veriyle başlanıyor."); return; }
    if (!res.ok) { console.warn(`[render-sync] Yedek alınamadı (${res.status}); boş veriyle devam ediliyor.`); return; }
    const json: any = await res.json();
    if (!json.content) { console.warn("[render-sync] Yedek içeriği boş; boş veriyle devam ediliyor."); return; }
    fs.writeFileSync(ARCHIVE, Buffer.from(String(json.content).replace(/\s+/g, ""), "base64"));
    fs.mkdirSync(SERVER_DIR, { recursive: true });
    execFileSync("tar", ["-xzf", ARCHIVE, "-C", SERVER_DIR], { stdio: "ignore" });
    fs.unlinkSync(ARCHIVE);
    console.log("[render-sync] server/data uzaktan yedekten geri yüklendi.");
  } catch (err: any) {
    console.warn("[render-sync] Geri yükleme hatası:", err?.message || err);
  }
}

export async function pushBackup(): Promise<void> {
  const cfg = config();
  if (!cfg) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    execFileSync("tar", ["-czf", ARCHIVE, "-C", SERVER_DIR, "data"], { stdio: "ignore" });
    const buf = fs.readFileSync(ARCHIVE);
    const hash = crypto.createHash("sha256").update(buf).digest("hex");
    if (fs.existsSync(LAST_HASH) && fs.readFileSync(LAST_HASH, "utf8").trim() === hash) return;
    const current = await fetch(`${cfg.api}?ref=${encodeURIComponent(cfg.branch)}`, { headers: cfg.headers });
    const sha = current.ok ? (await current.json() as any).sha : undefined;
    const body = {
      message: `yks data backup ${new Date().toISOString()}`,
      content: buf.toString("base64"),
      branch: cfg.branch,
      ...(sha ? { sha } : {}),
    };
    const res = await fetch(cfg.api, {
      method: "PUT",
      headers: { ...cfg.headers, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) { console.warn(`[render-sync] Yedek yüklenemedi (${res.status})`); return; }
    fs.writeFileSync(LAST_HASH, hash);
    console.log(`[render-sync] Yedek güncellendi (${(buf.length / 1024).toFixed(1)} KB).`);
  } catch (err: any) {
    console.warn("[render-sync] Yedekleme hatası:", err?.message || err);
  } finally {
    if (fs.existsSync(ARCHIVE)) { try { fs.unlinkSync(ARCHIVE); } catch {} }
  }
}

if (require.main === module) {
  const cmd = process.argv[2];
  if (cmd === "pull") pullBackup().catch(() => {});
  else if (cmd === "push") pushBackup().catch(() => {});
  else { console.error("Kullanım: node dist/renderSync.js pull|push"); process.exit(1); }
}
