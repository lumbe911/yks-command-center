# YKS Command Center

Kişisel YKS hazırlık sürecini tek ekrandan yönetmek için geliştirilmiş, tamamen Türkçe bir planlama ve takip platformu. Karanlık, profesyonel bir arayüz; kalıcı yerel veritabanı; kamplar, videolar, günlük program, konular, yapılacaklar, denemeler, istatistikler ve verilerini analiz eden bir asistan içerir.

## Özellikler

- **Genel Bakış:** Günün görevleri, izlenecek videolar, bugünün performansı, haftalık ilerleme grafiği, eksik uyarıları ve genel konu ilerlemesi.
- **Günlük Programım:** Günlük / haftalık / aylık görünüm, görev türleri, sürükle-bırak ile sıralama ve gün değiştirme, tamamlama, tamamlanmayanları **onay sonrası** yarına aktarma.
- **Okul Ders Programı:** Haftalık okul programı (gün, saat, ders, öğretmen, derslik, not), saat çakışması kontrolü ve isteğe bağlı görsel/PDF program eki. Ek dosyalar yalnızca saklanır; otomatik okunmaz.
- **Günlük Performans:** Günlük planlanan/yapılan görevler, izlenen videolar, çalışılan dersler, toplam dakika, tamamlanmayan görevler (asla otomatik silinmez), geçmişle karşılaştırma ve devir önerisi.
- **Kamp Yönetimi:** Birden fazla TYT/AYT kampı oluşturma, düzenleme, arşivleme ve silme; kamp oluştururken YouTube oynatma listesi bağlantısından videoları tek tıkla aktarma.
- **Video Takip Sistemi:** Tüm kampların videolarını tek listede; gerçek YouTube kapakları, kamp/ders/konu/durum filtreleri, geciken video tespiti, izlendi işareti, izlenme tarihi ve otomatik kamp ilerlemesi.
- **Dersler ve Konular:** MEB Türkiye Yüzyılı Maarif Modeli ve güncel YKS kapsamına dayalı `Ders → Ünite → Konu → Alt konu` hiyerarşisi. TYT/AYT kapsamı ile sınıf düzeyi ayrı alanlarda tutulur. Konu durumları (`Başlanmadı / Çalışılıyor / Tamamlandı / Tekrar edilmeli`), video/soru/tekrar tamamlanma kriterleri, video ilerlemesi (`1/5 video`) ve arşivlenen eski konuları geri yükleme.
- **Yapılacaklar:** Programdan bağımsız görevler; bekleyen, geciken ve tamamlanan sekmeleri.
- **Deneme Takibi:** TYT/AYT denemeleri, ders bazlı net girişi, toplam net ve net eğrisi.
- **Hesaplar:** Öğrenci veya öğretmen olarak kayıt ve giriş (şifreler `scrypt` ile hash'lenir, oturumlar Bearer belirteçlidir). Öğretmen kayıtları yönetici onayı bekler. Giriş yapmadan yerel kullanıcıyla devam etmek de mümkündür.
- **Yönetici Paneli:** Öğretmen başvurularını onaylama/reddetme, tüm grupları görme ve silme, kullanıcı rollerini (öğrenci / öğretmen / yönetici) değiştirme. Yerel cihaz sahibi ve `admin` rolündeki hesaplar erişebilir.
- **Sınıf ve Ödevler:** Öğretmen ve öğrenciler grup oluşturabilir; davet koduyla gruba katılabilir. Öğretmen ödev verir, teslimleri takip eder, puan ve geri bildirim girer. Ödev kabul edilince günlük programa görev düşer; görev tamamlanınca teslim durumu güncellenir. Grup panosunda mesajlaşma vardır ve **öğrenci yazması grup ayarından açılıp kapatılabilir**.
- **İstatistikler:** Ders bazında konu dağılımı, kamp ilerlemeleri ve deneme net eğilimleri.
- **Yapay Zekâ Asistanı:** Günlük rehberlik, sistem analizi, dengeli gün/hafta planı ve doğal dil komutları (“bugün ne çalışsam”, “daha fazla çalışmak istiyorum”, “ek ders çalış”, “boş zamanım var”). Plan; okul programını, kamp bitiş tarihlerini, izlenmemiş videoları, konu eksiklerini ve çalışma hedeflerini dikkate alır. **Öneriler onaylanmadan veritabanına yazılmaz.**
- **Ayarlar:** Kişisel hedefler, veri dışa aktarma (JSON) ve tüm verileri silme.

## Teknoloji

| Katman | Teknoloji |
| --- | --- |
| Frontend | React 18, Vite, TypeScript, Tailwind CSS, Recharts, React Router |
| Backend | Node.js, Express, TypeScript, Zod |
| Veritabanı | SQLite (`sql.js`) — `server/data/yks.db` dosyasında kalıcı |
| AI | Yerel kural motoru + isteğe bağlı, sunucu tarafında modüler LLM hook'u |
| YouTube | Data API v3 (anahtar varsa) veya herkese açık sayfa okuma |

## Kurulum ve çalıştırma

Gereksinim: **Node.js 18+** (npm ile birlikte).

```bash
cd yks-command-center
npm run install:all
```

### Geliştirme modu (önerilen)

```bash
npm run dev
```

- Arayüz: <http://localhost:5173>
- API: <http://localhost:4000/api>
- Vite, `/api` isteklerini otomatik olarak 4000 portuna yönlendirir.

### Üretim modu

```bash
npm run build
npm start
```

Ardından <http://localhost:4000> adresini açın. Express hem API'yi hem de derlenmiş arayüzü sunar.

### İsteğe bağlı demo verisi

Uygulama ilk açılışta **boş başlar** (yalnızca TYT/AYT dersleri ve konuları otomatik oluşur). Örnek kamp/video/görev/deneme görmek isterseniz:

```bash
npm run db:seed
```

Demo kayıtları **Ayarlar → Tüm Verileri Sil** ekranından kalıcı olarak kaldırabilirsiniz.

## YouTube içe aktarma

Kamp oluştururken veya kamp detayında bir YouTube oynatma listesi ya da tek video bağlantısı girin:

- Video başlığı, orijinal sırası, süresi, video kimliği ve gerçek kapak resmi alınır.
- Aynı video ikinci kez içe aktarılmaz (yinelenenler atlanır).
- Bağlantı geçersizse veya liste özel/boşsa açık bir hata mesajı gösterilir; sahte video oluşturulmaz.

`YOUTUBE_API_KEY` **isteğe bağlıdır**. Anahtar yoksa herkese açık sayfalardan okuma denenir; bu yol her zaman çalışmayabilir. Anahtar yalnızca sunucu ortamında tutulur ve tarayıcıya asla gönderilmez.

## Yapay zekâ ve API anahtarı

Asistan varsayılan olarak yerel kural motoruyla çalışır; **API anahtarı olmadan da kullanılabilir**.

Harici bir sağlayıcı bağlamak için:

```bash
copy server\.env.example server\.env
```

`server/.env` dosyasında ilgili satırları doldurun:

- `OPENAI_API_KEY`: isteğe bağlı LLM entegrasyonu (`server/src/ai.ts` içindeki `interpretWithLLM` entegrasyon noktasıdır).
- `YOUTUBE_API_KEY`: isteğe bağlı YouTube Data API v3 anahtarı.

Anahtarlar yalnızca sunucu sürecinde okunur; frontend kodunda ya da tarayıcıya gönderilen hiçbir yanıtta yer almaz.

> Asistanın önerdiği plan, görev taşıma, kamp hedefi veya günlük hedef güncelleme işlemleri yalnızca siz **“Onayla ve Uygula”** dedikten sonra veritabanına yazılır.

## Hesaplar, oturum ve online hazırlık

Uygulama bu cihazdaki yerel sunucuda çalışır (`APP_MODE=local`). Hesaplar ve giriş artık gerçektir:

- `users`, `sessions`, `groups`, `group_members`, `group_posts`, `assignments`, `assignment_submissions` tabloları kullanılır.
- Şifreler düz metin saklanmaz; `scrypt` ile tuzlanıp hash'lenir. Oturum belirteci 30 gün geçerlidir ve istemciye Bearer başlığıyla gider; sunucuda yalnızca SHA-256 özeti tutulur.
- Öğrenci ve öğretmen rolleri kayıt sırasında seçilir. Öğretmen kayıtları `pending` açılır; yönetici onaylayana kadar grup açamazlar. Grup oluşturan kullanıcı grubun yöneticisi olur; diğerleri davet koduyla katılır.
- Arayüz role göre şekillenir: öğrenci yalnızca öğrenci görünümünü, öğretmen yalnızca öğretmen görünümünü görür; yönetici ve yerel cihaz sahibi ikisini birlikte görür.
- Grup ayarında **öğrenci yazması** aç/kapa yapılabilir. Kapalıyken öğrencinin pano mesajı göndermesi sunucu tarafından reddedilir; öğretmen yazmaya devam eder.
- Giriş yapılmazsa cihazın yerel kullanıcısı geçerli olur; mevcut tüm çalışma verisi korunur.

Her hesabın verisi ayrıdır:
- Kamp/video, görev, ders programı, deneme, günlük performans, program dosyaları ve ayarlar `owner_id` ile o hesaba bağlıdır.
- Konu ilerlemesi (durum, soru/tekrar kriterleri, notlar, tamamlanma tarihi) `topic_progress` tablosunda kullanıcı bazında tutulur; ortak müfredat herkese aynı görünür ama ilerleme kişiseldir.
- Cihazın yerel kimliği “Lumbe” hesabıdır. Başka bir hesapla giriş yapıldığında o hesap yalnızca kendi verisini görür; yeni hesaplar boş veriyle başlar.

Gerçek online dağıtım için henüz olmayanlar: uzak sunucu/HTTPS, e-posta daveti ve doğrulama, yedekleme ve KVKK/veli izni akışları.

## Müfredat ve veri geçişi

- Konu verisi MEB-TTKB'nin 2026 YKS kazanım belgesi ve Maarif Modeli tema yapısından üretilir. Sınıf düzeyi ile TYT/AYT kapsamı ayrı alanlardır; okul müfredatı ile YKS kapsamı birbirine eşitlenmez.
- Müfredat güncellemeleri **eklemelidir**: mevcut konu kimlikleri, durumlar, notlar, soru/tekrar kayıtları ve tamamlanma tarihleri korunur.
- Resmî müfredatla eşleşmeyen eski konular, ilerleme kaydı yoksa arşivlenir; varsa korunur. Her iki durumda da **Dersler ve Konular** sayfasında bildirim gösterilir ve arşivden geri yükleme yapılabilir.
- `curriculum_meta` tablosu uygulanan sürümü ve kaynağı tutar.

## Veriler ve kalıcılık

- Tüm CRUD işlemleri doğrudan `server/data/yks.db` SQLite dosyasına yazılır; sayfa yenilemede veriler kaybolmaz.
- Kamp ↔ video, ders ↔ ünite ↔ konu, deneme ↔ net ve video ↔ konu ilişkileri korunur.
- `Ayarlar → Verileri Dışa Aktar` JSON yedeği indirir.
- `Ayarlar → Tüm Verileri Sil` kamp, video, görev, ders, konu, deneme, ders programı, performans kayıtları ve ayarları temizler; bir sonraki açılışta resmî müfredat yeniden oluşturulur.

## Test

Sunucu çalışırken API ve veritabanı akışlarını doğrulamak için:

```bash
npm run test:smoke
```

Test kendi geçici kayıtlarını oluşturur, doğrular ve sonunda siler; mevcut verilerinize dokunmaz. Ders/konu CRUD, kamp video ilerlemesi, gecikme tespiti, görev tamamlama ve sıralama, yarına aktarma, deneme netleri, ayarlar ve AI uçları kontrol edilir.

## Proje yapısı

```text
yks-command-center/
├── client/                 React arayüz
│   └── src/
│       ├── pages/          Tüm ekranlar (Timetable, Performance dahil)
│       ├── App.tsx         Sabit sidebar + router
│       ├── api.ts          API istemcisi + yerel tarih yardımcıları
│       └── ui.tsx          Ortak bileşenler
├── server/
│   ├── src/
│   │   ├── db.ts           SQLite şeması, geçişler ve kalıcılık
│   │   ├── curriculum.ts   Sürümlü müfredat yükseltme motoru
│   │   ├── curriculum-data.ts  MEB/ÖSYM kaynaklı müfredat verisi
│   │   ├── youtube.ts      YouTube bağlantı çözümleme ve içe aktarma
│   │   ├── topic-match.ts  Video başlığı → konu eşleştirme
│   │   ├── progress.ts     Video/soru/tekrar kriterli konu ilerlemesi
│   │   ├── auth.ts         Online hazırlık: kullanıcı/oturum soyutlaması (yerel mod)
│   │   ├── dates.ts        Yerel tarih yardımcıları
│   │   ├── routes.ts       REST API
│   │   ├── ai.ts           Günlük rehberlik, plan ve komut motoru
│   │   ├── seed.ts         İsteğe bağlı demo veri
│   │   └── index.ts        Sunucu girişi + statik dosyalar
│   └── data/yks.db         Yerel veritabanı (gitignore)
├── scripts/smoke.mjs       API smoke testi
└── package.json            Kök scriptler
```
