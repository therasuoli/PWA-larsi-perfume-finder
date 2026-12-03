# Larsi Perfume Finder

وب‌اپلیکیشن فارسی (PWA) برای کشف، جستجو، مقایسه و کمد شخصی عطر — بدون فریمورک، بدون مرحله build اجباری و سازگار با GitHub Pages.

- **معماری:** وانیل JS با فضای نام `LPF` (ماژول‌های `config / lang-fa / algo / store / repo / app`)، کاتالوگ از فایل‌های JSON باندل‌شده در `data/` (چانک‌شده + کش IndexedDB + تجزیه در Web Worker)، دستیار هوشمند و شناسایی تصویر از طریق Cloudflare Worker → Gemini.
- **امنیت:** هیچ کلید/توکن/رمزی در کد کلاینت نیست. کلید Gemini فقط در Secretهای Cloudflare Worker (`GEMINI_API_KEY`) است؛ مرورگر هیچ رازی نگه نمی‌دارد. Worker با اعتبارسنجی مبدا + محدودیت نرخ per-IP + اعتبارسنجی payload در برابر سوءاستفاده مقاوم شده است. CSP با متاتگ محدود شده است. (راهنمای استقرار: `docs/OWNER-SETUP.md` و `worker/wrangler.toml`.)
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
| `js/config.js` | نسخه، لینک‌ها، نشانی Worker Gemini، فلگ فروشگاه |
| `js/lang-fa.js` | واژه‌نامه فارسی + نرمال‌سازی جستجو |
| `js/algo.js` | منطق خالص: prepare، شباهت، جایگزین اقتصادی، نرمال‌سازی ورودی بانک |
| `js/store.js` | داده شخصی و مهاجرت کلیدها |
| `js/repo.js` | بارگذاری کاتالوگ از JSON باندل‌شده + کش IndexedDB + Worker |
| `js/worker-catalog.js` | تجزیه/آماده‌سازی کاتالوگ در Web Worker |
| `js/agent.js` | دستیار هوشمند: NLU + امتیازدهی + `aiRequest` (پروکسی Worker) |
| `js/identify.js` | شناسایی تصویر: Gemini Vision (via Worker) + تطبیق رنگ محلی |
| `js/app.js` | رابط کاربری و وضعیت |
| `js/owner.js` + `owner.html` | کنسول مالک (لینک‌نشده) |
| `worker/` | کد Cloudflare Worker پروکسی Gemini (`worker/index.js` + `wrangler.toml`) |
| `data/` | کاتالوگ باندل‌شده (`perfumes-NN.json` + `manifest.json`) |
| `tests/` | تست‌های Vitest و fixture |
| `scripts/` | پایپ‌لاین ساخت و همگام‌سازی داده (GitHub Actions) |
| `lib/xlsx/` | SheetJS ثابت (فقط صفحه مالک، lazy) |

## نسخه

نسخه در چهار جا هماهنگ نگه می‌شود: `js/config.js`، `manifest.webmanifest`، `sw.js` و متن «درباره». تاریخچه تغییرات فقط در `CHANGELOG.md` است.
