# Gökada

Tarayıcıda çalışan 3B deniz uçağı oyunu. Kırmızı uçan tekne "Martı" ile bir takımadada posta taşırsın, keşfe çıkarsın, halka parkurlarında uçarsın. Süre sınırı ve kaybetme yok.

## Açmak

`index.html` dosyasına çift tıklamak yeter. Kurulum, derleme ya da sunucu gerekmez. WebGL 2 destekleyen güncel bir tarayıcı ister (Chrome, Edge, Firefox, Safari).

Kalite ilk açılışta ekran kartına göre seçilir; **Ayarlar > Görüntü** bölümünden değiştirilebilir. İlk açılış, gölgelendiriciler derlendiği için sonrakilerden uzun sürer.

## Kontroller

| İş | Klavye | Dokunmatik |
| --- | --- | --- |
| Yüksel, alçal, dön | `W` `S` `A` `D` | Soldaki kol |
| Gaz | `E` artırır, `Q` azaltır | Gaz +, Gaz − |
| Hamle, fren | `Boşluk`, `X` | Hamle, Fren |
| Paketi bırak | `G` | Çıkan düğme |
| İskeleye çık | `Enter` | Çıkan düğme |
| Kamera, harita, defter | `C`, `M`, `J` | Üstteki simgeler |
| Fotoğraf modu | `P` | Kamera simgesi |
| Renkli duman, iniş farı | `F`, `L` | Duman, Far |
| Saat, hava | `T`, `N` | Mola ekranı |

Oyun kolu da çalışır. Tam liste oyundaki "Nasıl oynanır" ekranında.

## İçinde ne var

- 13 mektup, 23 keşif yeri, 6 halka parkuru, 40 nazar boncuğu, 6 uçak boyası
- 12 × 12 km'lik takımada: köyler, kanyon, yanardağ, peri bacaları, kale, lagün
- Gün döngüsü ve beş hava durumu; gece ay ışığı, yıldızlar, deniz feneri
- Fotoğraf modu: serbest kamera, saat, alan derinliği, filtreler, kartpostal

## Dosyalar

Üç boyutlu motor sıfırdan yazıldı, hazır kütüphane ya da dış görsel, model, ses dosyası kullanılmadı. Dokular, modeller, sesler ve müzik açılışta kodla üretilir.

| Dosya | İş |
| --- | --- |
| `js/core.js` | WebGL 2 sarmalayıcı, matematik, ortak gölgelendirici parçaları |
| `js/atmosphere.js`, `js/clouds.js` | Gökyüzü, güneş, ay, yıldızlar, hacimli bulutlar |
| `js/terrain.js`, `js/ocean.js` | Arazi ve FFT tabanlı deniz |
| `js/render.js` | Işıklandırma, yansımalar, zamansal yumuşatma, son renk |
| `js/objects.js`, `js/build.js`, `js/places.js`, `js/plane.js` | Yapılar, köyler, uçak |
| `js/flora.js`, `js/life.js`, `js/fx.js` | Bitkiler, canlılar, parçacıklar, yağmur, şimşek |
| `js/flight.js`, `js/input.js`, `js/game.js` | Uçuş, girdi, görevler |
| `js/audio.js` | Motor sesi, ortam sesleri, müzik |
| `js/cizim.js`, `js/ui.js`, `js/foto.js` | Pullar, harita, arayüz, fotoğraf modu |
| `js/main.js` | Açılış, kalite ayarları, kare döngüsü |
| `data/dunya.js` | Sıkıştırılmış arazi verisi |

Araziyi yeniden üretmek için `tools/terrain.cpp` (erozyon benzetimi) derlenip çalıştırılır, çıktısı `tools/encode.py` ile `data/dunya.js` dosyasına çevrilir.
