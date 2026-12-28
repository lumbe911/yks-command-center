// MEB-TTKB 2026 YKS kazanım belgesinden üretilmiştir. Elle düzenlenmez; extract/build betikleriyle üretilir.
// Kaynak: https://ttkb.meb.gov.tr/meb_iys_dosyalar/2025_11/26164023_2026_yks.pdf
export interface CurriculumTopicDef { name: string; grade?: string | null; examType?: "TYT" | "AYT" | "BOTH" | null; subtopics?: string[] }
export interface CurriculumUnitDef { name: string; grade?: string | null; examType?: "TYT" | "AYT" | null; topics: CurriculumTopicDef[] }
export interface CurriculumSubjectDef { examType: "TYT" | "AYT"; name: string; color: string; gradeLevel?: string | null; units: CurriculumUnitDef[] }
export const CURRICULUM_VERSION = "tr-yks-2026.1";
export const CURRICULUM_SOURCE = "MEB-TTKB 2026 YKS kazanım ve açıklamaları (resmî) + Türkiye Yüzyılı Maarif Modeli tema yapısı";
export const CURRICULUM: CurriculumSubjectDef[] = [
  {
    examType: "TYT", name: "Matematik", color: "#a78bfa", gradeLevel: "9-10",
    units: [
      { name: "9. Sınıf – Mantık", grade: "9", examType: "TYT", topics: [
        { name: "Önermeler ve Bileşik Önermeler" },
      ] },
      { name: "9. Sınıf – Kümeler", grade: "9", examType: "TYT", topics: [
        { name: "Kümelerde Temel Kavramlar" },
        { name: "Kümelerde İşlemler" },
      ] },
      { name: "9. Sınıf – Denklemler ve Eşitsizlikler", grade: "9", examType: "TYT", topics: [
        { name: "Sayı Kümeleri" },
        { name: "Bölünebilme Kuralları" },
        { name: "Birinci Dereceden Denklemler ve Eşitsizlikler" },
        { name: "Üslü İfadeler ve Denklemler" },
        { name: "Denklemler ve Eşitsizliklerle İlgili Uygulamalar" },
      ] },
      { name: "9. Sınıf – Veri", grade: "9", examType: "TYT", topics: [
        { name: "Merkezî Eğilim ve Yayılım Ölçüleri" },
        { name: "Verilerin Grafikle Gösterilmesi" },
      ] },
      { name: "10. Sınıf – Sayma ve Olasılık", grade: "10", examType: "TYT", topics: [
        { name: "Sıralama ve Seçme" },
        { name: "Basit Olayların Olasılıkları" },
      ] },
      { name: "10. Sınıf – Fonksiyonlar", grade: "10", examType: "TYT", topics: [
        { name: "Fonksiyon Kavramı ve Gösterimi" },
        { name: "İki Fonksiyonun Bileşkesi ve Bir Fonksiyonun Tersi" },
      ] },
      { name: "10. Sınıf – Polinomlar", grade: "10", examType: "TYT", topics: [
        { name: "Polinom Kavramı ve Polinomlarla İşlemler" },
        { name: "Polinomların Çarpanlara Ayrılması" },
      ] },
      { name: "10. Sınıf – İkinci Dereceden Denklemler", grade: "10", examType: "TYT", topics: [
        { name: "İkinci Dereceden Bir Bilinmeyenli Denklemler" },
      ] },
    ],
  },
  {
    examType: "TYT", name: "Geometri", color: "#34d399", gradeLevel: "9-10",
    units: [
      { name: "9. Sınıf – Üçgenler", grade: "9", examType: "TYT", topics: [
        { name: "Üçgenlerde Temel Kavramlar" },
        { name: "Üçgenlerde Eşlik ve Benzerlik" },
        { name: "Üçgenin Yardımcı Elemanları" },
        { name: "Dik Üçgen ve Trigonometri" },
        { name: "Üçgenin Alanı" },
      ] },
      { name: "10. Sınıf – Dörtgenler ve Çokgenler", grade: "10", examType: "TYT", topics: [
        { name: "Çokgenler" },
        { name: "Dörtgenler ve Özellikleri" },
        { name: "Özel Dörtgenler" },
      ] },
      { name: "10. Sınıf – Uzay Geometri", grade: "10", examType: "TYT", topics: [
        { name: "Katı Cisimler" },
      ] },
    ],
  },
  {
    examType: "AYT", name: "AYT Matematik", color: "#818cf8", gradeLevel: "11-12",
    units: [
      { name: "11. Sınıf – Trigonometri", grade: "11", examType: "AYT", topics: [
        { name: "Yönlü Açılar" },
        { name: "Trigonometrik Fonksiyonlar" },
      ] },
      { name: "11. Sınıf – Fonksiyonlarda Uygulamalar", grade: "11", examType: "AYT", topics: [
        { name: "Fonksiyonlarla İlgili Uygulamalar" },
        { name: "İkinci Dereceden Fonksiyonlar ve Grafikleri" },
        { name: "Fonksiyonların Dönüşümleri" },
      ] },
      { name: "11. Sınıf – Denklem ve Eşitsizlik Sistemleri", grade: "11", examType: "AYT", topics: [
        { name: "İkinci Dereceden İki Bilinmeyenli Denklem Sistemleri" },
        { name: "İkinci Dereceden Bir Bilinmeyenli Eşitsizlikler ve Eşitsizlik Sistemleri" },
      ] },
      { name: "11. Sınıf – Olasılık", grade: "11", examType: "AYT", topics: [
        { name: "Koşullu Olasılık" },
        { name: "Deneysel ve Teorik Olasılık" },
      ] },
      { name: "12. Sınıf – Üstel ve Logaritmik Fonksiyonlar", grade: "12", examType: "AYT", topics: [
        { name: "Üstel Fonksiyon" },
        { name: "Logaritma Fonksiyonu" },
        { name: "Üstel, Logaritmik Denklemler ve Eşitsizlikler" },
      ] },
      { name: "12. Sınıf – Diziler", grade: "12", examType: "AYT", topics: [
        { name: "Gerçek Sayı Dizileri" },
      ] },
      { name: "12. Sınıf – Trigonometri", grade: "12", examType: "AYT", topics: [
        { name: "Toplam-Fark ve İki kat Açı Formülleri" },
        { name: "Trigonometrik Denklemler" },
      ] },
      { name: "12. Sınıf – Türev", grade: "12", examType: "AYT", topics: [
        { name: "Limit ve Süreklilik" },
        { name: "Anlık Değişim Oranı ve Türev" },
        { name: "Türevin Uygulamaları" },
      ] },
      { name: "12. Sınıf – İntegral", grade: "12", examType: "AYT", topics: [
        { name: "Belirsiz İntegral" },
        { name: "Belirli İntegral ve Uygulamaları" },
      ] },
    ],
  },
  {
    examType: "AYT", name: "AYT Geometri", color: "#6ee7b7", gradeLevel: "11-12",
    units: [
      { name: "11. Sınıf – Analitik Geometri", grade: "11", examType: "AYT", topics: [
        { name: "Doğrunun Analitik İncelenmesi" },
      ] },
      { name: "11. Sınıf – Çember ve Daire", grade: "11", examType: "AYT", topics: [
        { name: "Çemberin Temel Elemanları" },
        { name: "Çemberde Açılar" },
        { name: "Çemberde Teğet" },
        { name: "Dairenin Çevresi ve Alanı" },
      ] },
      { name: "11. Sınıf – Uzay Geometri", grade: "11", examType: "AYT", topics: [
        { name: "Katı Cisimler" },
      ] },
      { name: "12. Sınıf – Dönüşümler", grade: "12", examType: "AYT", topics: [
        { name: "Analitik Düzlemde Temel Dönüşümler" },
      ] },
      { name: "12. Sınıf – Analitik Geometri", grade: "12", examType: "AYT", topics: [
        { name: "Çemberin Analitik İncelenmesi" },
      ] },
    ],
  },
  {
    examType: "TYT", name: "Fizik", color: "#f472b6", gradeLevel: "9-10",
    units: [
      { name: "9. Sınıf – FİZİK BİLİMİNE GİRİŞ", grade: "9", examType: "TYT", topics: [
        { name: "FİZİK BİLİMİNİN ÖNEMİ" },
        { name: "FİZİĞİN UYGULAMA ALANLARI" },
        { name: "FİZİKSEL NİCELİKLERİN SINIFLANDIRILMASI" },
        { name: "BİLİM ARAŞTIRMA MERKEZLERİ" },
      ] },
      { name: "9. Sınıf – MADDE VE ÖZELLİKLERİ", grade: "9", examType: "TYT", topics: [
        { name: "MADDE VE ÖZKÜTLE" },
        { name: "DAYANIKLILIK" },
        { name: "YAPIŞMA VE BİRBİRİNİ TUTMA" },
      ] },
      { name: "9. Sınıf – HAREKET VE KUVVET", grade: "9", examType: "TYT", topics: [
        { name: "HAREKET" },
        { name: "KUVVET" },
        { name: "NEWTON’IN HAREKET YASALARI" },
        { name: "SÜRTÜNME KUVVETİ" },
      ] },
      { name: "9. Sınıf – ENERJİ", grade: "9", examType: "TYT", topics: [
        { name: "İŞ, ENERJİ VE GÜÇ" },
        { name: "MEKANİK ENERJİ" },
        { name: "ENERJİNİN KORUNUMU VE ENERJİ DÖNÜŞÜMLERİ" },
        { name: "VERİM" },
        { name: "ENERJİ KAYNAKLARI" },
      ] },
      { name: "9. Sınıf – ISI VE SICAKLIK", grade: "9", examType: "TYT", topics: [
        { name: "ISI VE SICAKLIK" },
        { name: "HÂL DEĞİŞİMİ" },
        { name: "ISIL DENGE" },
        { name: "ENERJİ İLETİM YOLLARI VE ENERJİ İLETİM HIZI" },
        { name: "GENLEŞME" },
      ] },
      { name: "9. Sınıf – ELEKTROSTATİK", grade: "9", examType: "TYT", topics: [
        { name: "ELEKTRİK YÜKLERİ" },
      ] },
      { name: "10. Sınıf – ELEKTRİK VE MANYETİZMA", grade: "10", examType: "TYT", topics: [
        { name: "ELEKTRİK AKIMI, POTANSİYEL FARKI VE DİRENÇ" },
        { name: "ELEKTRİK DEVRELERİ" },
        { name: "MIKNATIS VE MANYETİK ALAN" },
        { name: "AKIM VE MANYETİK ALAN" },
      ] },
      { name: "10. Sınıf – BASINÇ VE KALDIRMA KUVVETİ", grade: "10", examType: "TYT", topics: [
        { name: "BASINÇ" },
        { name: "KALDIRMA KUVVETİ" },
      ] },
      { name: "10. Sınıf – DALGALAR", grade: "10", examType: "TYT", topics: [
        { name: "DALGALAR" },
        { name: "YAY DALGASI" },
        { name: "SES DALGASI" },
        { name: "DEPREM DALGASI" },
        { name: "SU DALGASI" },
      ] },
      { name: "10. Sınıf – OPTİK", grade: "10", examType: "TYT", topics: [
        { name: "AYDINLANMA" },
        { name: "GÖLGE" },
        { name: "YANSIMA" },
        { name: "DÜZLEM AYNA" },
        { name: "KÜRESEL AYNALAR" },
        { name: "KIRILMA" },
        { name: "MERCEKLER" },
        { name: "PRİZMALAR" },
        { name: "RENK" },
      ] },
    ],
  },
  {
    examType: "AYT", name: "AYT Fizik", color: "#ec4899", gradeLevel: "11-12",
    units: [
      { name: "11. Sınıf – KUVVET VE HAREKET", grade: "11", examType: "AYT", topics: [
        { name: "VEKTÖRLER" },
        { name: "BAĞIL HAREKET" },
        { name: "NEWTON’IN HAREKET YASALARI" },
        { name: "BİR BOYUTTA SABİT İVMELİ HAREKET" },
        { name: "İKİ BOYUTTA HAREKET" },
        { name: "ENERJİ VE HAREKET" },
        { name: "İTME VE ÇİZGİSEL MOMENTUM" },
        { name: "TORK" },
        { name: "DENGE VE DENGE ŞARTLARI" },
        { name: "BASİT MAKİNELER" },
      ] },
      { name: "11. Sınıf – ELEKTRİK VE MANYETİZMA", grade: "11", examType: "AYT", topics: [
        { name: "ELEKTRİKSEL KUVVET VE ELEKTRİK ALAN" },
        { name: "ELEKTRİKSEL POTANSİYEL" },
        { name: "DÜZGÜN ELEKTRİK ALAN VE SIĞA" },
        { name: "MANYETİZMA VE ELEKTROMANYETİK İNDÜKLENME" },
        { name: "TRANSFORMATÖRLER" },
      ] },
      { name: "12. Sınıf – ÇEMBERSEL HAREKET", grade: "12", examType: "AYT", topics: [
        { name: "DÜZGÜN ÇEMBERSEL HAREKET" },
        { name: "DÖNEREK ÖTELEME HAREKETİ" },
        { name: "AÇISAL MOMENTUM" },
        { name: "KÜTLE ÇEKİM KUVVETİ" },
        { name: "KEPLER KANUNLARI" },
      ] },
      { name: "12. Sınıf – BASİT HARMONİK HAREKET", grade: "12", examType: "AYT", topics: [
        { name: "BASİT HARMONİK HAREKET" },
      ] },
      { name: "12. Sınıf – DALGA MEKANİĞİ", grade: "12", examType: "AYT", topics: [
        { name: "DALGALARDA KIRINIM, GİRİŞİM VE DOPPLER OLAYI" },
        { name: "ELEKTROMANYETİK DALGALAR" },
      ] },
      { name: "12. Sınıf – ATOM FİZİĞİNE GİRİŞ VE RADYOAKTİVİTE", grade: "12", examType: "AYT", topics: [
        { name: "ATOM KAVRAMININ TARİHSEL GELİŞİMİ" },
        { name: "BÜYÜK PATLAMA VE EVRENİN OLUŞUMU" },
        { name: "RADYOAKTİVİTE" },
      ] },
      { name: "12. Sınıf – MODERN FİZİK", grade: "12", examType: "AYT", topics: [
        { name: "ÖZEL GÖRELİLİK" },
        { name: "KUANTUM FİZİĞİNE GİRİŞ" },
        { name: "FOTOELEKTRİK OLAYI" },
        { name: "COMPTON SAÇILMASI VE DE BROGLİE DALGA BOYU" },
      ] },
      { name: "12. Sınıf – MODERN FİZİĞİN TEKNOLOJİDEKİ UYGULAMALARI", grade: "12", examType: "AYT", topics: [
        { name: "GÖRÜNTÜLEME TEKNOLOJİLERİ" },
        { name: "YARI İLETKEN TEKNOLOJİSİ" },
        { name: "SÜPER İLETKENLER" },
        { name: "NANOTEKNOLOJİ" },
        { name: "LASER IŞINLARI" },
      ] },
    ],
  },
  {
    examType: "TYT", name: "Kimya", color: "#fbbf24", gradeLevel: "9-10",
    units: [
      { name: "9. Sınıf – KİMYA BİLİMİ", grade: "9", examType: "TYT", topics: [
        { name: "Simyadan Kimyaya" },
        { name: "Kimya Disiplinleri ve Kimyacıların Çalışma Alanları" },
        { name: "Kimyanın Sembolik Dili" },
        { name: "Kimya Uygulamalarında İş Sağlığı ve Güvenliği" },
      ] },
      { name: "9. Sınıf – ATOM VE PERİYODİK SİSTEM", grade: "9", examType: "TYT", topics: [
        { name: "Atom Modelleri" },
        { name: "Atomun Yapısı" },
        { name: "Periyodik Sistem" },
      ] },
      { name: "9. Sınıf – KİMYASAL TÜRLER ARASI ETKİLEŞİMLER", grade: "9", examType: "TYT", topics: [
        { name: "Kimyasal Tür" },
        { name: "Kimyasal Türler Arası Etkileşimlerin Sınıflandırılması" },
        { name: "Güçlü Etkileşimler" },
        { name: "Zayıf Etkileşimler" },
        { name: "Fiziksel ve Kimyasal Değişimler" },
      ] },
      { name: "9. Sınıf – MADDENİN HÂLLERİ", grade: "9", examType: "TYT", topics: [
        { name: "Maddenin Fiziksel Hâlleri" },
        { name: "Katılar" },
        { name: "Sıvılar" },
        { name: "Gazlar" },
        { name: "Plazma" },
      ] },
      { name: "9. Sınıf – DOĞA VE KİMYA", grade: "9", examType: "TYT", topics: [
        { name: "Su ve Hayat" },
        { name: "Çevre Kimyası" },
      ] },
      { name: "10. Sınıf – KİMYANIN TEMEL KANUNLARI VE KİMYASAL HESAPLAMALAR", grade: "10", examType: "TYT", topics: [
        { name: "Kimyanın Temel Kanunları" },
        { name: "Mol Kavramı" },
        { name: "Kimyasal Tepkimeler ve Denklemler" },
        { name: "Kimyasal Tepkimelerde Hesaplamalar" },
      ] },
      { name: "10. Sınıf – KARIŞIMLAR", grade: "10", examType: "TYT", topics: [
        { name: "Homojen ve Heterojen Karışımlar" },
        { name: "Ayırma ve Saflaştırma Teknikleri" },
      ] },
      { name: "10. Sınıf – ASİTLER, BAZLAR VE TUZLAR", grade: "10", examType: "TYT", topics: [
        { name: "Asitler ve Bazlar" },
        { name: "Asitlerin ve Bazların Tepkimeleri" },
        { name: "Hayatımızda Asitler ve Bazlar" },
        { name: "Tuzlar" },
      ] },
      { name: "10. Sınıf – KİMYA HER YERDE", grade: "10", examType: "TYT", topics: [
        { name: "Yaygın Günlük Hayat Kimyasalları" },
        { name: "Gıdalar" },
      ] },
    ],
  },
  {
    examType: "AYT", name: "AYT Kimya", color: "#f59e0b", gradeLevel: "11-12",
    units: [
      { name: "11. Sınıf – MODERN ATOM TEORİSİ", grade: "11", examType: "AYT", topics: [
        { name: "Atomun Kuantum Modeli" },
        { name: "Periyodik Sistem ve Elektron Dizilimleri" },
        { name: "Periyodik Özellikler" },
        { name: "Elementleri Tanıyalım" },
        { name: "Yükseltgenme Basamakları" },
      ] },
      { name: "11. Sınıf – GAZLAR", grade: "11", examType: "AYT", topics: [
        { name: "Gazların Özellikleri ve Gaz Yasaları" },
        { name: "İdeal Gaz Yasası" },
        { name: "Gazlarda Kinetik Teori" },
        { name: "Gaz Karışımları" },
        { name: "Gerçek Gazlar" },
      ] },
      { name: "11. Sınıf – SIVI ÇÖZELTİLER VE ÇÖZÜNÜRLÜK", grade: "11", examType: "AYT", topics: [
        { name: "Çözücü Çözünen Etkileşimleri" },
        { name: "Derişim Birimleri" },
        { name: "Koligatif Özellikler" },
        { name: "Çözünürlük" },
        { name: "Çözünürlüğe Etki Eden Faktörler" },
      ] },
      { name: "11. Sınıf – KİMYASAL TEPKİMELERDE ENERJİ", grade: "11", examType: "AYT", topics: [
        { name: "Tepkimelerde Isı Değişimi" },
        { name: "Oluşum Entalpisi" },
        { name: "Bağ Enerjileri" },
        { name: "Tepkime Isılarının Toplanabilirliği" },
      ] },
      { name: "11. Sınıf – KİMYASAL TEPKİMELERDE HIZ", grade: "11", examType: "AYT", topics: [
        { name: "Tepkime Hızları" },
        { name: "Tepkime Hızını Etkileyen Faktörler" },
      ] },
      { name: "11. Sınıf – KİMYASAL TEPKİMELERDE DENGE", grade: "11", examType: "AYT", topics: [
        { name: "Kimyasal Denge" },
        { name: "Sulu Çözelti Dengeleri" },
        { name: "Dengeyi Etkileyen Faktörler" },
      ] },
      { name: "12. Sınıf – KİMYA VE ELEKTRİK", grade: "12", examType: "AYT", topics: [
        { name: "İndirgenme-Yükseltgenme Tepkimelerinde Elektrik Akımı" },
        { name: "Elektrotlar ve Elektrokimyasal Hücreler" },
        { name: "Elektrot Potansiyelleri" },
        { name: "Kimyasallardan Elektrik Üretimi" },
        { name: "Elektroliz" },
        { name: "Korozyon" },
      ] },
      { name: "12. Sınıf – KARBON KİMYASINA GİRİŞ", grade: "12", examType: "AYT", topics: [
        { name: "Anorganik ve Organik Bileşikler" },
        { name: "Basit Formül ve Molekül Formülü" },
        { name: "Doğada Karbon" },
        { name: "Lewis Formülleri" },
        { name: "Hibritleşme-Molekül Geometrileri" },
      ] },
      { name: "12. Sınıf – ORGANİK BİLEŞİKLER", grade: "12", examType: "AYT", topics: [
        { name: "Hidrokarbonlar" },
        { name: "Fonksiyonel Gruplar" },
        { name: "Alkoller" },
        { name: "Eterler" },
        { name: "Karbonil Bileşikleri" },
        { name: "Karboksilik Asitler" },
        { name: "Esterler" },
      ] },
      { name: "12. Sınıf – ENERJİ KAYNAKLARI VE BİLİMSEL GELİŞMELER", grade: "12", examType: "AYT", topics: [
        { name: "Fosil Yakıtlar" },
        { name: "Alternatif Enerji Kaynakları" },
        { name: "Sürdürülebilirlik" },
        { name: "Nanoteknoloji" },
      ] },
    ],
  },
  {
    examType: "TYT", name: "Biyoloji", color: "#4ade80", gradeLevel: "9-10",
    units: [
      { name: "9. Sınıf – Yaşam Bilimi Biyoloji", grade: "9", examType: "TYT", topics: [
        { name: "Biyoloji ve Canlıların Ortak Özellikleri" },
        { name: "Canlıların Yapısında Bulunan Temel Bileşikler" },
      ] },
      { name: "9. Sınıf – Hücre", grade: "9", examType: "TYT", topics: [
        { name: "Hücre" },
      ] },
      { name: "9. Sınıf – Canlılar Dünyası", grade: "9", examType: "TYT", topics: [
        { name: "Canlıların Çeşitliliği ve Sınıflandırılması" },
        { name: "Canlı Âlemleri ve Özellikleri" },
      ] },
      { name: "10. Sınıf – Hücre Bölünmeleri", grade: "10", examType: "TYT", topics: [
        { name: "Mitoz ve Eşeysiz Üreme" },
        { name: "Mayoz ve Eşeyli Üreme" },
      ] },
      { name: "10. Sınıf – Kalıtımın Genel İlkeleri", grade: "10", examType: "TYT", topics: [
        { name: "Kalıtım ve Biyolojik Çeşitlilik" },
      ] },
      { name: "10. Sınıf – Ekosistem Ekolojisi ve Güncel Çevre Sorunları", grade: "10", examType: "TYT", topics: [
        { name: "Ekosistem Ekolojisi" },
        { name: "Güncel Çevre Sorunları ve İnsan" },
        { name: "Doğal Kaynaklar ve Biyolojik Çeşitliliğin Korunması" },
      ] },
    ],
  },
  {
    examType: "AYT", name: "AYT Biyoloji", color: "#22c55e", gradeLevel: "11-12",
    units: [
      { name: "11. Sınıf – İnsan Fizyolojisi", grade: "11", examType: "AYT", topics: [
        { name: "Denetleyici ve Düzeleyici Sistem, Duyu Organları" },
        { name: "Destek ve Hareket Sistemi" },
        { name: "Sindirim Sistemi" },
        { name: "Dolaşım Sistemleri" },
        { name: "Solunum Sistemi" },
        { name: "Üriner Sistem" },
        { name: "Üreme Sistemi ve Embriyonik Gelişim" },
      ] },
      { name: "11. Sınıf – Komünite ve Popülasyon Ekolojisi", grade: "11", examType: "AYT", topics: [
        { name: "Komünite Ekolojisi" },
        { name: "Popülasyon Ekolojisi" },
      ] },
      { name: "12. Sınıf – Genden Proteine", grade: "12", examType: "AYT", topics: [
        { name: "Nükleik Asitlerin Keşfi ve Önemi" },
        { name: "Genetik Şifre ve Protein Sentezi" },
      ] },
      { name: "12. Sınıf – Canlılarda Enerji Dönüşümleri", grade: "12", examType: "AYT", topics: [
        { name: "Canlılık ve Enerji" },
        { name: "Fotosentez" },
        { name: "Kemosentez" },
        { name: "Hücresel Solunum" },
      ] },
      { name: "12. Sınıf – Bitki Biyolojisi", grade: "12", examType: "AYT", topics: [
        { name: "Bitkilerin Yapısı" },
        { name: "Bitkilerde Madde Taşınması" },
        { name: "Bitkilerde Eşeyli Üreme" },
      ] },
      { name: "12. Sınıf – Canlılar ve Çevre", grade: "12", examType: "AYT", topics: [
        { name: "Canlılar ve Çevre" },
      ] },
    ],
  },
  {
    examType: "TYT", name: "Din Kültürü", color: "#22d3ee", gradeLevel: "9-10",
    units: [
      { name: "9. Sınıf", grade: "9", examType: "TYT", topics: [
        { name: "BİLGİ VE İNANÇ", subtopics: ["İslam’da bilginin kaynaklarını açıklar", "İslam inancında imanın mahiyetini araştırır", "İsrâ suresi 36. ayet ile Mülk suresi 23. ayetlerinde verilen mesajları değerlendirir"] },
        { name: "DİN VE İSLAM", subtopics: ["Kaynağı ve unsurları bakımından din tanımlarını karşılaştırır", "İnsanın doğası ile din arasında ilişki kurar", "İman ve İslam kavramları arasındaki ilişkiyi fark eder", "İslam’ın inanç esaslarının özelliklerini ayet ve hadisler ışığında analiz eder", "Nisâ suresi 136. ayette verilen mesajları değerlendirir"] },
        { name: "İSLAM VE İBADET", subtopics: ["İslam’da ibadet kavramını ve ibadetin kapsamını açıklar", "İslam’da ibadetlerin yapılış amacını ve önemini fark eder", "İbadet yükümlülüğü ile ilgili bazı kavramları sınıflandırır", "İslam’da ibadetlerin temel ilkelerini değerlendirir", "İbadetlerin, bireyin ahlaki gelişimi üzerindeki etkisini yorumlar", "Bakara suresi 177. ayette verilen mesajları değerlendirir"] },
        { name: "GENÇLİK VE DEĞERLER", subtopics: ["Değerlerin oluşumuna etki eden unsurları analiz eder", "Gençlerin kişilik gelişiminde dinî ve ahlaki değerler ile örf ve âdetlerin yerini tartışır", "Temel değerleri ayet ve hadislerle ilişkilendirir", "İsrâ suresi 23-29. ayetlerde verilen mesajları değerlendirir"] },
        { name: "GÖNÜL COĞRAFYAMIZ", subtopics: ["İslam medeniyeti kavramını izah eder", "İslam medeniyetinin, dünyanın farklı bölgelerindeki etkilerini fark eder", "Hucurât suresi 13. ayette verilen mesajları değerlendirir"] },
      ] },
      { name: "10. Sınıf", grade: "10", examType: "TYT", topics: [
        { name: "ALLAH İNSAN İLİŞKİSİ", subtopics: ["Allah inancının insan hayatındaki yeri ve önemini yorumlar", "Allah’ın varlığı ve birliği konusunda akli ve naklî delilleri analiz eder", "İsim ve sıfatlarının yansımalarıyla Allah'ı tanır", "İnsanın özelliklerini ayetlerle açıklar", "İnsanın Allah ile irtibat yollarını fark eder", "Rûm suresi 18-27. ayetlerde verilen mesajları değerlendirir"] },
        { name: "HZ. MUHAMMED VE GENÇLİK", subtopics: ["Kur’an-ı Kerim’den gençlerle ilgili ayetlere örnekler verir", "Hz. Muhammed'in gençlik yıllarındaki erdemli davranışlarını kendi hayatıyla", "Hz. Muhammed ile genç sahabiler arasındaki iletişimi değerlendirir", "Bazı genç sahabilerin öne çıkan özelliklerini örnek alır", "Âl-i İmrân suresi 159. ayette verilen mesajları değerlendirir"] },
        { name: "DİN VE HAYAT", subtopics: ["İslam dininin aile kurumuna verdiği önemi fark eder", "İslam dininin kültür, sanat ve düşünce üzerindeki etkilerini analiz eder", "İslam dininin çevre sorunlarına yaklaşımını ve çözüm önerilerini değerlendirir", "İslam dini ve sosyal değişim arasında ilişki kurar", "İslam dininin ekonomik hayatla ilgili ilkelerini yorumlar", "İslam dininin sosyal adaletle ilgili ilkelerini açıklar", "Âl-i İmrân suresi 103-105. ayetlerdeki mesajları değerlendirir"] },
        { name: "AHLAKİ TUTUM VE DAVRANIŞLAR", subtopics: ["İslam ahlakının konusu ve gayesini açıklar", "Ahlak ile terbiye arasındaki ilişki kurar", "İslam ahlakında yerilen bazı davranışları ayet ve hadislerle açıklar", "Tutum ve davranışlarında ölçülü olmaya özen gösterir", "Hucurât suresi 11-12. ayetlerde verilen mesajları değerlendirir"] },
        { name: "İSLAM DÜŞÜNCESİNDE İTİKADİ, SİYASİ VE FIKHİ YORUMLAR", subtopics: ["Din ve dinin yorumu arasındaki farkı ayırt eder", "İslam düşüncesindeki yorum farklılıklarının sebeplerini tartışır", "Dinî yorumlarla ilgili bazı kavramları değerlendirir", "İslam düşüncesinde itikadi ve siyasi yorumları genel özelliklerine göre sınıflandırır", "İslam düşüncesindeki amelî fıkhi yorumları tanır", "Nisâ suresi 59. ayette verilen mesajları değerlendirir"] },
      ] },
    ],
  },
  {
    examType: "AYT", name: "AYT Din Kültürü", color: "#67e8f9", gradeLevel: "11-12",
    units: [
      { name: "11. Sınıf", grade: "11", examType: "AYT", topics: [
        { name: "DÜNYA VE AHİRET", subtopics: ["Hayatı anlamlandırmada ahiret inancının önemini fark eder", "Dünya hayatı ile ahiret hayatı arasında ilişki kurar", "Ahiret hayatının aşamalarını ayet ve hadislerle temellendirir", "Cenaze uğurlama ile ilgili dinî uygulamaları örneklerle açıklar", "Bakara suresi 153-157. ayetlerde verilen mesajları değerlendirir"] },
        { name: "KUR’AN’A GÖRE HZ. MUHAMMED", subtopics: ["Hz. Muhammed’in örnek şahsiyetini tanır", "Hz. Muhammed’in peygamberlikle ilgili görevlerini açıklar", "Hz. Peygamber’e bağlılık ve itaati ayet ve hadislerden hareketle yorumlar", "Ahzâb suresi 45-46. ayetlerde verilen mesajları değerlendirir"] },
        { name: "KUR’AN’DA BAZI KAVRAMLAR", subtopics: ["Kur’an’ı Kerim’de geçen bazı kavramları yorumlar", "Kur’an’ı Kerim’de geçen kavramları tanımanın İslam’ı doğru anlamadaki önemini fark", "Kehf suresi 107-110. ayetlerde verilen mesajları değerlendirir"] },
        { name: "İNANÇLA İLGİLİ MESELELER", subtopics: ["İnançla ilgili yaklaşımları tartışır", "Yeni dinî akımların özelliklerini değerlendirir", "En’âm suresi 59 ve Lokmân suresi 27. ayetlerde verilen mesajları değerlendirir"] },
        { name: "YAHUDİLİK VE HIRİSTİYANLIK", subtopics: ["Yahudiliğin doğuşunu ve gelişim sürecini özetler", "Hıristiyanlığın doğuşunu ve gelişim sürecini özetler"] },
      ] },
      { name: "12. Sınıf", grade: "12", examType: "AYT", topics: [
        { name: "İSLAM VE BİLİM", subtopics: ["Din-bilim ilişkisini tartışır", "İslam medeniyetinde bilim ve düşüncenin gelişim sürecini değerlendirir", "İslam medeniyetinde öne çıkan eğitim ve bilim kurumlarını tanır", "Müslümanların bilim alanında yaptığı özgün çalışmaları sınıflandırır", "Fâtır suresi 27-28. ayette verilen mesajları değerlendirir"] },
        { name: "ANADOLU’DA İSLAM", subtopics: ["Dinî anlayış ve kültürümüzün oluşmasında etkili olan bazı şahsiyetleri tanır", "Nisâ suresi 69. ayette verilen mesajları değerlendirir"] },
        { name: "İSLAM DÜŞÜNCESİNDE TASAVVUFİ YORUMLAR", subtopics: ["İslam düşüncesinde tasavvufi düşüncenin oluşum sürecini değerlendirir", "Tasavvufi düşüncede ahlaki boyutun önemini fark eder", "Kültürümüzde etkin olan bazı tasavvufi yorumları tanır", "Alevilik-Bektaşilikteki temel kavram ve erkânları tanır", "Hucurât Suresi 10. ayette verilen mesajları değerlendirir"] },
        { name: "GÜNCEL DİNÎ MESELELER", subtopics: ["Dinî meselelerin çözümüyle ilgili temel ilke ve yöntemleri analiz eder", "İslam’ın ekonomik hayatla ilgili ahlaki ölçülerini yorumlar", "Gıda maddeleri ve bağımlılık konusundaki dinî ve ahlaki ilkeleri açıklar", "Sağlık ve tıpla ilgili bazı meseleleri dinî ve ahlaki ölçüler çerçevesinde yorumlar", "En’âm suresi 151-152. ayetlerde verilen mesajları değerlendirir"] },
        { name: "HİNT VE ÇİN DİNLERİ", subtopics: ["Hinduizm’in doğuşunu ve gelişim sürecini özetler", "Budizm’in doğuşunu ve gelişim sürecini özetler", "Konfüçyanizm’in doğuşunu ve gelişim sürecini özetler", "Taoizm’in doğuşunu ve gelişim sürecini özetler"] },
      ] },
    ],
  },
  {
    examType: "TYT", name: "Coğrafya", color: "#2dd4bf", gradeLevel: "9-10",
    units: [
      { name: "9. Sınıf", grade: "9", examType: "TYT", topics: [
        { name: "Doğal Sistemler" },
        { name: "Beşerî Sistemler" },
        { name: "Küresel Ortam: Bölgeler ve Ülkeler" },
        { name: "Çevre ve Toplum" },
      ] },
      { name: "10. Sınıf", grade: "10", examType: "TYT", topics: [
        { name: "Doğal Sistemler" },
        { name: "Beşerî Sistemler" },
        { name: "Küresel Ortam: Bölgeler ve Ülkeler" },
        { name: "Çevre ve Toplum" },
      ] },
    ],
  },
  {
    examType: "AYT", name: "AYT Coğrafya", color: "#14b8a6", gradeLevel: "11-12",
    units: [
      { name: "11. Sınıf", grade: "11", examType: "AYT", topics: [
        { name: "Doğal Sistemler" },
        { name: "Beşerî Sistemler" },
        { name: "Küresel Ortam: Bölgeler ve Ülkeler" },
        { name: "Çevre ve Toplum" },
      ] },
      { name: "12. Sınıf", grade: "12", examType: "AYT", topics: [
        { name: "Doğal Sistemler" },
        { name: "Beşerî Sistemler" },
        { name: "Küresel Ortam: Bölgeler ve Ülkeler" },
        { name: "Çevre ve Toplum" },
      ] },
    ],
  },
  {
    examType: "TYT", name: "Tarih", color: "#fb923c", gradeLevel: "9-10",
    units: [
      { name: "9. Sınıf", grade: "9", examType: "TYT", topics: [
        { name: "TARİH VE ZAMAN" },
        { name: "İNSANLIĞIN İLK DÖNEMLERİ" },
        { name: "ORTA ÇAĞ’DA DÜNYA" },
        { name: "İLK VE ORTA ÇAĞLARDA TÜRK DÜNYASI" },
        { name: "İSLAM MEDENİYETİNİN DOĞUŞU" },
        { name: "TÜRKLERİN İSLAMİYET’İ KABULÜ VE İLK TÜRK İSLAM DEVLETLERİ" },
      ] },
      { name: "10. Sınıf", grade: "10", examType: "TYT", topics: [
        { name: "YERLEŞME VE DEVLETLEŞME SÜRECİNDE SELÇUKLU TÜRKİYESİ" },
        { name: "BEYLİKTEN DEVLETE OSMANLI SİYASETİ (1302-1453)" },
        { name: "DEVLETLEŞME SÜRECİNDE SAVAŞÇILAR VE ASKERLER" },
        { name: "BEYLİKTEN DEVLETE OSMANLI MEDENİYETİ" },
        { name: "DÜNYA GÜCÜ OSMANLI (1453-1595)" },
        { name: "SULTAN VE OSMANLI MERKEZ TEŞKİLATI" },
        { name: "KLASİK ÇAĞDA OSMANLI TOPLUM DÜZENİ" },
      ] },
      { name: "11-12. Sınıf – İnkılap Tarihi", grade: "11-12", examType: "TYT", topics: [
        { name: "20. YÜZYIL BAŞLARINDA OSMANLI DEVLETİ VE DÜNYA" },
        { name: "MİLLÎ MÜCADELE" },
        { name: "ATATÜRKÇÜLÜK VE TÜRK İNKILABI" },
        { name: "İKİ SAVAŞ ARASINDAKİ DÖNEMDE TÜRKİYE VE DÜNYA" },
        { name: "II. DÜNYA SAVAŞI SÜRECİNDE TÜRKİYE VE DÜNYA" },
        { name: "II. DÜNYA SAVAŞI SONRASINDA TÜRKİYE VE DÜNYA" },
        { name: "TOPLUMSAL DEVRİM ÇAĞINDA DÜNYA VE TÜRKİYE" },
        { name: "21. YÜZYILIN EŞİĞİNDE TÜRKİYE VE DÜNYA" },
      ] },
    ],
  },
  {
    examType: "AYT", name: "AYT Tarih", color: "#f97316", gradeLevel: "11",
    units: [
      { name: "11. Sınıf", grade: "11", examType: "AYT", topics: [
        { name: "DEĞİŞEN DÜNYA DENGELERİ KARŞISINDA OSMANLI SİYASETİ (1595-1774)" },
        { name: "DEĞİŞİM ÇAĞINDA AVRUPA VE OSMANLI" },
        { name: "DEVRİMLER ÇAĞINDA DEĞİŞEN DEVLET-TOPLUM İLİŞKİLERİ" },
        { name: "ULUSLARARASI İLİŞKİLERDE DENGE STRATEJİSİ (1774-1914)" },
        { name: "XIX VE XX. YÜZYILDA DEĞİŞEN SOSYO-EKONOMİK HAYAT" },
      ] },
    ],
  },
  {
    examType: "TYT", name: "Felsefe", color: "#c084fc", gradeLevel: "10",
    units: [
      { name: "3. Sınıf", grade: "3", examType: "TYT", topics: [
        { name: "FELSEFEYİ TANIMA" },
        { name: "MÖ 6. YÜZYIL-MS 2. YÜZYIL FELSEFESİ" },
      ] },
      { name: "10. Sınıf", grade: "10", examType: "TYT", topics: [
        { name: "FELSEFE İLE DÜŞÜNME" },
        { name: "FELSEFENİN TEMEL KONULARI VE PROBLEMLERİ" },
        { name: "FELSEFİ OKUMA VE YAZMA" },
      ] },
    ],
  },
  {
    examType: "AYT", name: "AYT Felsefe", color: "#a78bfa", gradeLevel: "11-12",
    units: [
      { name: "11. Sınıf", grade: "11", examType: "AYT", topics: [
        { name: "MS 2. YÜZYIL-MS 15. YÜZYIL FELSEFESİ" },
        { name: "15. YÜZYIL-17. YÜZYIL FELSEFESİ" },
        { name: "18. YÜZYIL-19. YÜZYIL FELSEFESİ" },
        { name: "20. YÜZYIL FELSEFESİ" },
      ] },
    ],
  },
  {
    examType: "TYT", name: "Türkçe", color: "#60a5fa", gradeLevel: "9-12",
    units: [
      { name: "OKUMA (METNİ ANLAMA VE ÇÖZÜMLEME)", grade: null, examType: "TYT", topics: [
        { name: "ŞİİR" },
        { name: "ÖYKÜLEYİCİ (ANLATMAYA BAĞLI) EDEBÎ METİNLER" },
        { name: "TİYATRO" },
        { name: "BİLGİLENDİRİCİ (ÖĞRETİCİ) METİNLER" },
      ] },
      { name: "SÖZLÜ İLETİŞİM", grade: null, examType: "TYT", topics: [
        { name: "KONUŞMA" },
        { name: "DİNLEME" },
      ] },
    ],
  },
  {
    examType: "AYT", name: "AYT Edebiyat", color: "#f472b6", gradeLevel: "9-12",
    units: [
      { name: "9. Sınıf Edebiyat", grade: "9", examType: "AYT", topics: [
        { name: "GİRİŞ I. DÖNEM" },
        { name: "HİKÂYE" },
        { name: "ŞİİR" },
        { name: "MASAL/FABL" },
        { name: "ROMAN II. DÖNEM" },
        { name: "TİYATRO" },
        { name: "BİYOGRAFİ/OTOBİYOGRAFİ" },
        { name: "MEKTUP/E -POSTA" },
        { name: "GÜNLÜK/BLOG" },
      ] },
      { name: "10. Sınıf Edebiyat", grade: "10", examType: "AYT", topics: [
        { name: "GİRİŞ I. DÖNEM" },
        { name: "HİKÂYE" },
        { name: "ŞİİR" },
        { name: "DESTAN/EFSANE" },
        { name: "ROMAN" },
        { name: "TİYATRO" },
        { name: "ANI (HATIRA)" },
        { name: "HABER METNİ" },
        { name: "GEZİ YAZISI" },
      ] },
      { name: "11. Sınıf Edebiyat", grade: "11", examType: "AYT", topics: [
        { name: "GİRİŞ I. DÖNEM" },
        { name: "HİKÂYE" },
        { name: "ŞİİR" },
        { name: "MAKALE" },
        { name: "SOHBET VE FIKRA" },
        { name: "ROMAN II. DÖNEM" },
        { name: "TİYATRO" },
        { name: "ELEŞTİRİ" },
        { name: "MÜLAKAT/RÖPORTAJ" },
      ] },
      { name: "12. Sınıf Edebiyat", grade: "12", examType: "AYT", topics: [
        { name: "GİRİŞ I. DÖNEM" },
        { name: "HİKÂYE" },
        { name: "ŞİİR" },
        { name: "ROMAN" },
        { name: "TİYATRO" },
        { name: "DENEME" },
        { name: "SÖYLEV (NUTUK)" },
      ] },
    ],
  },
];
