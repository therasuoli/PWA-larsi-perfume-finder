# Larsi Perfume Finder

وب‌اپلیکیشن فارسی (PWA) برای کشف، جستجو، مقایسه و کمد شخصی عطر — بدون فریمورک، بدون مرحله build اجباری و سازگار با GitHub Pages.

- **معماری:** وانیل JS با فضای نام `LPF` (ماژول‌های `config / lang-fa / algo / store / repo / app / ai-service`)، کاتالوگ از فایل‌های JSON باندل‌شده در `data/` (چانک‌شده + کش IndexedDB + تجزیه در Web Worker)، دستیار هوشمند و شناسایی تصویر از طریق **Puter.js** (لایهٔ مرکزی AI Service → `puter.ai.chat`).
- **امنیت:** هیچ کلید/توکن/رمزی در کد کلاینت، مخزن، یا متغیر محیطی نیست. موتور AI روی Puter.js است که کاربر نهایی را از طریق ورود خودش احراز هویت می‌کند (User-Pays) و مدل‌ها را از بک‌اند خودش فراخوانی می‌کند — بنابراین محدودیت منطقه‌ای Gemini دور می‌خورد (بدون VPN، بدون Worker). سقف استفادهٔ سمت‌کلاینت در `js/ai-service.js` از سوءاستفاده جلوگیری می‌کند. CSP با متاتگ محدود شده است. (راهنمای مالک: `docs/OWNER-SETUP.md`.)
- **داده شخصی:** علاقه‌مندی، کمد، امتیاز و تنظیمات فقط در همین مرورگر (`localStorage`) نگه داشته می‌شود و با مهاجرت کلیدهای نسخه‌های قبلی حفظ می‌شود.

## اجرا

```bash
npx http-server -p 8123 .   # http://127.0.0.1:8123/
```

## تست

```bash
npm install    # یک‌بار
npm test       # Vitest: FA.norm / similarLocal / bankNormalize
```

CI روی هر push اجرا می‌شود (`.github/workflows/ci.yml`).

## نقشه فایل‌ها

| مسیر | نقش |
|---|---|
| `js/boot.js` | اعمال تم و اندازه متن پیش از اولین رندر + پاک‌سازی خودکار کش روی تغییر dataVersion |
| `js/config.js` | نسخه، لینک‌ها، تنظیمات مدل AI (Puter)، فلگ فروشگاه |
| `js/lang-fa.js` | واژه‌نامه فارسی + نرمال‌سازی جستجو |
| `js/algo.js` | منطق خالص: prepare، شباهت، جایگزین اقتصادی، نرمال‌سازی ورودی بانک |
| `js/store.js` | داده شخصی و مهاجرت کلیدها |
| `js/repo.js` | بارگذاری کاتالوگ از JSON باندل‌شده + کش IndexedDB + Worker |
| `js/worker-catalog.js` | تجزیه/آماده‌سازی کاتالوگ در Web Worker |
| `js/agent.js` | دستیار هوشمند: NLU + امتیازدهی + `puterChat` (via `LPF.ai.chat`) |
| `js/identify.js` | شناسایی تصویر: Puter Vision (brand+name) + تطبیق نت‌ها از بانک + تطبیق رنگ محلی |
| `js/ai-service.js` | لایهٔ مرکزی AI Service: تنها ماژولی که `puter.*` را لمس می‌کند (init/auth/text/vision/error/usage) |
| `js/app.js` | رابط کاربری و وضعیت |
| `js/owner.js` + `owner.html` | کنسول مالک (لینک‌نشده) |
| `data/` | کاتالوگ باندل‌شده (`perfumes-NN.json` + `manifest.json`) |
| `tests/` | تست‌های Vitest و fixture |
| `scripts/` | پایپ‌لاین ساخت و همگام‌سازی داده (GitHub Actions) |
| `lib/xlsx/` | SheetJS ثابت (فقط صفحه مالک، lazy) |

## نسخه

نسخه در چهار جا هماهنگ نگه می‌شود: `js/config.js`، `manifest.webmanifest`، `sw.js` و متن «درباره». تاریخچه تغییرات فقط در `CHANGELOG.md` است.
