# Kochan NetPulse — Akıllı Ağ Teşhis, Bölge Radarı & Modem Kontrol Merkezi

Windows için tamamen yerel çalışan (`127.0.0.1:3845`), gerçek zamanlı ağ teşhis, **Bölge/ISS/Oyun Ping Radarı**, Wi-Fi spektrum analizi, Bufferbloat testi, LAN cihaz tarayıcı, doğrudan modem arayüz bağlantısı ve tek tık optimizasyon platformu.

## Özellikler

- **Bölge, Altyapı & Oyun Ping Radarı:** Gerçek dış IP, ISS / ASN, şehir, CGNAT tespiti, Türkiye & Avrupa oyun/bulut sunucularına canlı ping dağılımı (Valorant/LoL TR, Riot EUW, Steam/CS2, Cloudflare, Google, Quad9, Hetzner, OVH), **"Neden Paket Hızımı Alamıyorum?"** verimlilik analizi ve **Saatlik Mahalle Yoğunluk Grafiği**.
- **Canlı Trafik + Canlı Ping & Lag Spike Monitörü:** Anlık indirme/yükleme hızı ile eşzamanlı Modem (`192.168.1.1`) vs İnternet (`1.1.1.1`) canlı ping ve kopma/spike izleyici.
- **Modem Otomatik Algılama & Doğrudan Arayüz Bağlantısı:** ZTE (ZXHN H168A / H298A / H3600), TP-Link, Keenetic, Zyxel, Huawei, ASUS, OpenWrt ve MikroTik modemleri otomatik tanır; kullanıcı adı ve şifrenizle doğrudan giriş yapıp VDSL/Fiber SNR Margin, hat zayıflaması, maksimum ulaşılabilir hız, aktif Wi-Fi kanalları ve canlı panel görüntüsünü çeker.
- **Tek Tık UPnP Port Yönetimi:** Oyunlar (Minecraft, CS2 vb.) ve servisler için tek tıkla port açıp kapatma + CGNAT kontrolü.
- **Wi-Fi Spektrum & Kanal Analizi:** Çevredeki tüm 2.4 GHz / 5 GHz komşu ağları tarar, kanal çakışmalarını ve mahalle modem dağılımını çıkarır.
- **Hız Testi, Bufferbloat & Darboğaz Haritası:** Multi-stream indirme/yükleme hızı, yük altında ping (`A+`–`F` Bufferbloat derecesi) ve `PC → Modem → ISS → İnternet` atlama analizi.
- **Ağdaki Cihazlar & Canlı Uygulamalar:** Aktif alt ağ taraması, marka/IP/MAC/ping, yabancı cihaz uyarısı, port tarama ve PC'deki aktif ağ bağlantıları.
- **Tek Tık Windows Optimizasyonu & Akıllı Ağ Doktoru:** DNS hız testi & tek tık geçiş (DHCP geri alma destekli), Optimal MTU bulucu, TCP denetimi ve Türkçe soru-cevap asistanı.

## Hızlı Başlatma

1. **`start.bat`** dosyasına çift tıklayın *(veya DNS/MTU ayarlarını UAC sormadan uygulamak için **`start-admin.bat`**)*.
2. Tarayıcıda **http://127.0.0.1:3845** adresini açın.
