# Render.com Ücretsiz Yayınlama

Bu proje tek bir Node servisidir (`server/dist/index.js` hem `/api` hem `client/dist` dosyalarını sunar). Render **Free Web Service** olarak doğrudan çalışır; ek bağımlılık veya kod değişikliği gerekmez.

> **Önemli:** Render ücretsiz planda geçici disk (ephemeral) kullanır; servis uykuya geçtiğinde veya yeniden başladığında `server/data/` silinir. Bu yüzden `server/src/renderSync.ts` veritabanı (`yks.db`) ve PDF eklerini (`uploads/`) **özel bir GitHub deposuna** yedekler, açılışta geri yükler. Ortam değişkenleri verilmezse bu mekanizma tamamen kapalıdır (yerel çalışma etkilenmez).

## 1) Veri yedeği için özel GitHub deposu aç
1. GitHub'da **Private** bir repo oluştur (örn. `yks-veri-yedek`). Herkese açık **olmasın**.
2. *Settings → Developer settings → Personal access tokens → Tokens (classic)* → **Generate new token**:
   - `repo` (veya yalnızca *Contents* read/write) yetkisi, süre: süresiz veya uzun.
   - Token'ı kopyala (bir daha gösterilmez).

## 2) Render'da yayınla
1. [render.com](https://render.com) → **New → Blueprint** → projeyi GitHub'a pushlayıp seç → `render.yaml` otomatik algılanır.
   - Alternatif: **New → Web Service** → *Node*, `buildCommand: npm run install:all && npm run build`, `startCommand: node server/dist/index.js`, `Health Check Path: /api/health`.
2. **Environment** bölümüne ekle:
   | Key | Value |
   |---|---|
   | `APP_MODE` | `online` (Render'da `RENDER=true` olduğu için otomatik online; yine de eklemek iyi) |
   | `ADMIN_USERNAME` | `lumbe` (varsayılan) |
   | `ADMIN_PASSWORD` | güçlü bir şifre (en az 12 karakter); verilmezse açılışta rastgele üretilip **Render Logs**'a yazılır |
   | `DATA_BACKUP_REPO` | `KULLANICI/yks-veri-yedek` |
   | `DATA_BACKUP_TOKEN` | 1. adımdaki PAT |
   | `DATA_BACKUP_BRANCH` | `main` (varsayılan) |
3. **Create Web Service**. İlk build ~2-3 dakika sürer; ardından `https://yks-command-center.onrender.com` adresinden açılır.

> Render'da (`RENDER=true`) servis **her zaman online** başlar: environment ayarı unutulsa bile ziyaretçiler otomatik yerel/admin olmaz, tüm sayfalar `/login` ekranına kilitlenir. `/login` üzerinden öğrenci/öğretmen kaydı yapılır, öğretmen onayı ve yönetici işlemleri Admin sayfasından yürütülür. `ADMIN_USERNAME`/`ADMIN_PASSWORD` yalnızca ilk yöneticiyi oluşturur; sonraki açılışlarda şifreyi ezmez.

## 3) Mevcut yerel verilerini Render'a taşı (opsiyonel)
Yerel `server/data/` içinde gerçek hesap/deneme/ödev verin varsa, ilk açılıştan önce yedeği özel depoya yükle:

```powershell
cd server
tar -czf yks-data.tar.gz data
```
`server/yks-data.tar.gz` dosyasını özel depoya `yks-data.tar.gz` adıyla `main` dalına commit et. Render açılırken otomatik indirip geri yükler. Yerel veri aktarmak istemiyorsan bu adımı atla; boş veriyle başlar ve ilk hesabı kendin oluşturursun.

## Nasıl çalışır?
- **Açılışta:** `server/data/yks.db` yoksa özel depodaki `yks-data.tar.gz` indirilir ve açılır; sonra `initDb()` çalışır.
- **Çalışırken:** veri değiştiyse 60 saniyede bir (ve **SIGTERM / kapanışta** bir kez) yeni yedek yüklenir. Değişiklik yoksa yükleme yapılmaz.
- **Güvenlik:** PAT yalnızca Render sunucu ortamında tutulur, istemciye asla gönderilmez; yedek deposu private olmalıdır.

## Ücretsiz plan notları
- 15 dakika istek gelmezse servis uyur; ilk istekte ~30-60 sn uyanma süresi olabilir. Sürekli açık tutmak için ücretsiz bir ping servisi (UptimeRobot / Cronitor) veya Render **Cron Job** kullanılabilir.
- Workspace başına aylık **750 ücretsiz instance saati** vardır; tek servis 7/24 açık kalsa ~744 saat eder ve sınırın altında kalır (ikinci bir ücretsiz servis eklenirse sınır aşılabilir).
- PDF ekleri arttıkça yedek dosyası büyür; GitHub tek dosya için 100 MB üst sınırı vardır. Kişisel kullanımda yeterli olur; büyürse periyodik eski ek temizliği veya ücretli disk (`Starter` + Persistent Disk) gerekir.
- Üretime geçmeden önce demo hesaplarını (`demo_ogretmen`, `demo_ogrenci`) değiştir veya sil.

## Yerel geliştirme
`DATA_BACKUP_REPO` / `DATA_BACKUP_TOKEN` tanımlı değilse `pullBackup()` ve `pushBackup()` hiçbir şey yapmaz; `npm start` ve `npm run test:smoke` önceki gibi çalışır.
