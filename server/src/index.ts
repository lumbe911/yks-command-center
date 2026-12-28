import "dotenv/config";
import express from "express";
import cors from "cors";
import path from "path";
import { initDb } from "./db";
import { applyCurriculumUpgrade } from "./curriculum";
import { router, flushDueScheduledMessages } from "./routes";
import { pullBackup, pushBackup, backupEnabled } from "./renderSync";
import { bootstrapAdmin } from "./auth";

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: "12mb" }));

app.get("/api/health", (_req, res) => res.json({ ok: true }));
app.use("/api", router);

const clientDist = path.resolve(__dirname, "../../client/dist");
app.use(express.static(clientDist));
app.get("*", (req, res) => {
  if (req.path.startsWith("/api")) return res.status(404).json({ error: "Not found" });
  res.sendFile(path.join(clientDist, "index.html"), (err) => {
    if (err) res.status(200).send("YKS Command Center API çalışıyor. Frontend için client'ı build edin veya dev modunu kullanın.");
  });
});

async function start() {
  await pullBackup();
  await initDb();
  bootstrapAdmin();
  const upgrade = applyCurriculumUpgrade();
  if (upgrade.applied) {
    console.log(`Müfredat ${upgrade.version}: ${upgrade.matchedTopics} eşleşti, ${upgrade.createdTopics} yeni, ${upgrade.archivedTopics} arşivlendi.`);
  }
  const server = app.listen(PORT, () => {
    console.log(`YKS Command Center server http://localhost:${PORT} üzerinde çalışıyor`);
    flushDueScheduledMessages();
    setInterval(() => {
      try { flushDueScheduledMessages(); } catch (err) { console.error("Planlı duyuru hatası:", err); }
    }, 30_000);
    if (backupEnabled()) {
      setInterval(() => { void pushBackup(); }, 60_000);
    }
  });

  if (backupEnabled()) {
    let stopping = false;
    const shutdown = () => {
      if (stopping) return;
      stopping = true;
      void pushBackup().finally(() => {
        server.close(() => process.exit(0));
        setTimeout(() => process.exit(0), 3000).unref();
      });
    };
    process.once("SIGTERM", shutdown);
    process.once("SIGINT", shutdown);
  }
}

start().catch((err) => {
  console.error("DB başlatılamadı:", err);
  process.exit(1);
});
