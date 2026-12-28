// Kimlik doğrulama ve oturum katmanı.
// Yerel modda giriş yapılmazsa cihazın yerel kullanıcısı kullanılır.
// Hesapla giriş yapılırsa Bearer oturum belirteci kullanıcıyı belirler.
import crypto from "crypto";
import { execute, id, nowIso, queryOne } from "./db";

export type AppMode = "local" | "online";

export function appMode(): AppMode {
  // Render üzerinde APP_MODE ayarı yapılmasa bile asla yerel/admin moduna düşmez.
  if (process.env.RENDER === "true" || !!process.env.RENDER_SERVICE_ID) return "online";
  return process.env.APP_MODE === "online" ? "online" : "local";
}

export function localUser(): any | undefined {
  return queryOne("SELECT * FROM users WHERE is_local=1 LIMIT 1");
}

export function publicUser(user: any): any {
  if (!user) return null;
  const { password_hash, ...rest } = user;
  return rest;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored?: string | null): boolean {
  if (!stored) return false;
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  return candidate.length === expected.length && crypto.timingSafeEqual(candidate, expected);
}

export function tokenHash(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function createSession(userId: string): { token: string; expires_at: string } {
  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
  execute("INSERT INTO sessions(id,user_id,token_hash,expires_at,created_at) VALUES(?,?,?,?,?)",
    [id("sess"), userId, tokenHash(token), expiresAt, nowIso()]);
  return { token, expires_at: expiresAt };
}

export function bearerToken(req: any): string | null {
  const header = String(req?.headers?.authorization || "");
  return header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : null;
}

export function sessionUser(token: string | null): any | null {
  if (!token) return null;
  const row = queryOne(`SELECT u.*, s.expires_at as session_expires_at
    FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.expires_at > ?`, [tokenHash(token), nowIso()]);
  return row || null;
}

// Her istekte oturum belirtecini çözer; oturum yoksa req.user null kalır.
export function attachUser(req: any, _res: any, next: any) {
  req.user = sessionUser(bearerToken(req));
  next();
}

export function currentUser(req?: any): any | null {
  if (req?.user) return req.user;
  return appMode() === "online" ? null : localUser() ?? null;
}

// Yerel modda cihaz sahibi ve 'admin' rolü yöneticidir.
// Online modda yalnızca 'admin' rolü geçerlidir; yerel kayıt asla yönetici açmaz.
export function isAdminUser(user: any): boolean {
  if (!user) return false;
  if (appMode() === "online") return user.role === "admin";
  return Number(user.is_local) === 1 || user.role === "admin";
}

// Online modda ilk yöneticiyi ortam değişkenlerinden oluşturur.
// Yalnızca boş/eksikse ekler; mevcut hesabın şifresini her başlatmada ezmez.
export function bootstrapAdmin(): void {
  if (appMode() !== "online") return;
  // Yerel moddan kalan olası oturum belirtecleri online modda yönetici açmasın.
  execute("DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE is_local=1)");
  const onRender = process.env.RENDER === "true" || !!process.env.RENDER_SERVICE_ID;
  const username = (process.env.ADMIN_USERNAME || (onRender ? "lumbe" : "")).trim();
  let password = process.env.ADMIN_PASSWORD || "";
  let generated = false;
  if (!password && onRender) {
    // Env verilmediyse güçlü bir şifre üret ve bir kez Render Logs'a yaz.
    password = crypto.randomBytes(18).toString("base64url") + "A9!x";
    generated = true;
  }
  if (!username || !password) {
    console.log("[auth] Online mod: ADMIN_USERNAME / ADMIN_PASSWORD ayarlı değil; yönetici otomatik oluşturulmadı.");
    return;
  }
  if (!/^[a-zA-Z0-9_.-]+$/.test(username) || username.length < 3) {
    console.warn("[auth] ADMIN_USERNAME geçersiz (harf, rakam, nokta, tire, alt çizgi; en az 3 karakter).");
    return;
  }
  if (password.length < 12) {
    console.warn("[auth] ADMIN_PASSWORD çok kısa; yönetici şifresi en az 12 karakter olmalı.");
    return;
  }
  const existing = queryOne("SELECT * FROM users WHERE lower(username)=lower(?)", [username]);
  if (existing) {
    if (existing.role !== "admin") {
      execute("UPDATE users SET role='admin', teacher_status=NULL, updated_at=? WHERE id=?", [nowIso(), existing.id]);
      console.log(`[auth] Yönetici rolü ${username} hesabına verildi.`);
    }
    // Render Environment'da ADMIN_PASSWORD sonradan girilirse/degistirilirse yonetici sifresini guncelle.
    if (process.env.ADMIN_PASSWORD && !verifyPassword(process.env.ADMIN_PASSWORD, existing.password_hash)) {
      execute("UPDATE users SET password_hash=?, updated_at=? WHERE id=?", [hashPassword(process.env.ADMIN_PASSWORD), nowIso(), existing.id]);
      console.log(`[auth] ${username} yönetici şifresi ADMIN_PASSWORD ile güncellendi.`);
    }
    return;
  }
  const uid = id("usr");
  const now = nowIso();
  execute("INSERT INTO users(id,name,email,role,avatar_color,is_local,created_at,updated_at,username,password_hash,teacher_status) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
    [uid, process.env.ADMIN_NAME?.trim() || username, null, "admin", "#2563EB", 0, now, now, username, hashPassword(password), null]);
  console.log(`[auth] Online mod yöneticisi oluşturuldu: ${username}`);
  if (generated) console.log(`[auth] İlk yönetici şifresi (bir kez, Render Logs): ${password}`);
}

export function onlineReadiness() {
  return {
    mode: appMode(),
    onlineEnabled: appMode() === "online",
    accountsEnabled: true,
    auth: "bearer-session",
    message: appMode() === "local"
      ? "Hesaplar ve giriş etkin; uygulama bu cihazdaki yerel sunucuda çalışıyor. Giriş yapmadan yerel kullanıcıyla devam edebilirsin."
      : "Hesaplar ve giriş etkin; tüm kullanıcılar şifresiyle giriş yapar.",
  };
}
