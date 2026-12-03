# Larsi Perfume Finder — راهنمای مالک و نگهداشت (v9.0)

این فایل فقط برای **مالک برنامه** است. کارهایی که در مرورگر یا کد کلاینت انجام نمی‌شوند و باید خودتان اجرا کنید.

> **v9.0:** Supabase و Puter حذف شدند. کاتالوگ حالا فایل‌های JSON باندل‌شده در `data/` هستند و دستیار/شناسایی تصویر از طریق **Cloudflare Worker** به Gemini می‌رسند. هیچ رازی در مرورگر یا مخزن نیست.

## ۱) استقرار Cloudflare Worker (پروکسی Gemini)

Worker روی لبهٔ Cloudflare اجرا می‌شود (IP غیرایرانی) تا Gemini بدون VPN کار کند. کلید Gemini فقط در Secretهای Worker است. کد: `worker/index.js`؛ پیکربندی: `worker/wrangler.toml`.

### پیش‌نیازها

- یک اکانت Cloudflare (پلن رایگان کافی است).
- کلید Gemini از Google AI Studio (`aistudio.google.com/apikey`).

### استقرار دستی (یک‌بار)

```bash
cd worker
npm install -g wrangler@latest   # اگر نداری

# ۱) ساخت KV namespace برای محدودیت نرخ (یک‌بار) — id برگردانده‌شده را در wrangler.toml بگذار
CLOUDFLARE_API_TOKEN=<token> CLOUDFLARE_ACCOUNT_ID=cf45a5506b23971a5fca97e3c13dde3e \
  npx wrangler@latest kv namespace create RATE_LIMIT

# ۲) استقرار Worker
CLOUDFLARE_API_TOKEN=<token> CLOUDFLARE_ACCOUNT_ID=cf45a5506b23971a5fca97e3c13dde3e \
  npx wrangler@latest deploy

# ۳) تنظیم کلید Gemini به‌عنوان Secret (یک‌بار، سپس idempotent)
echo "<کلید Gemini>" | CLOUDFLARE_API_TOKEN=<token> CLOUDFLARE_ACCOUNT_ID=cf45a5506b23971a5fca97e3c13dde3e \
  npx wrangler@latest secret put GEMINI_API_KEY
```

نشانی Worker در `js/config.js` → `gemini.workerUrl` قرار دارد (پیش‌فرض: `https://larsi-gemini.didav2ry.workers.dev`).

### استقرار خودکار (GitHub Actions)

workflow `.github/workflows/deploy-worker.yml` با هر push به `worker/` اجرا می‌شود. این Secretهای GitHub را لازم دارد (Settings → Secrets and variables → Actions):

| Secret | مقدار |
|---|---|
| `CLOUDFLARE_API_TOKEN` | توکن Cloudflare با دسترسی **Workers Scripts: Edit** + **Workers KV Storage: Edit** |
| `CLOUDFLARE_ACCOUNT_ID` | `cf45a5506b23971a5fca97e3c13dde3e` |
| `GEMINI_API_KEY` | کلید Gemini از Google AI Studio |

> **امنیت:** هرگز این مقادیر را در chat یا مخزن نگذارید. اگر توکن Cloudflare لو رفت (مثلاً در پیام عمومی فرستاده شد)، فوراً در داشبورد Cloudflare → My Profile → API Tokens آن را حذف و توکن جدید بسازید. Worker مستقرشده باقی می‌ماند — حذف توکن روی آن اثری ندارد.

## ۲) لایه‌های مقاومت در برابر سوءاستفاده (Worker)

Worker عمومی است (هر کاربری بدون ثبت‌نام می‌تواند صدا بزند). چون «CORS احراز هویت نیست»، این لایه‌ها در `worker/index.js` پیاده شده‌اند:

1. **اعتبارسنجی مبدا (Origin allowlist)** — فقط `https://therasuoli.github.io` (و localhost برای توسعه) مجاز است؛ هم در CORS و هم سمت سرور.
2. **محدودیت نرخ per-IP** — بیشینه ۲۰ درخواست در دقیقه از هر IP (با Cloudflare KV namespace `RATE_LIMIT`).
3. **سقف حجم بدنه** — ۴ مگابایت (برای تصاویر Vision).
4. **allowlist مدل** — فقط مدل‌های Gemini مجاز (`gemini-flash-latest`, `gemini-2.0-flash`, …).
5. **اعتبارسنجی payload + تایم‌اوت بالا‌دست (۴۵s)**.

> **حد باقی‌مانده (صادقانه):** یک مهاجم مصمم با IPهای چرخشی + Origin جعلی همچین می‌تواند بخشی از سهمیه را مصرف کند. این سقف طبیعی یک PWA عمومی بدون ثبت‌نام است. برای سخت‌تر کردن، **Cloudflare Turnstile** (تأیید انسانی) را اضافه کنید — کلید عمومی (site key) در مرورگر، کلید مخفی در Worker، و بررسی توکن Turnstile پیش از فراخوانی Gemini.

## ۳) مدیریت کاتالوگ (بدون سرور)

در v9.0 آپلود به Supabase حذف شد. کاتالوگ فایل‌های JSON باندل‌شده در `data/` هستند (`perfumes-01.json` تا `perfumes-10.json` + `manifest.json`). مسیر به‌روزرسانی:

- استخراج از Fragrantica → `data/fragrantica-extracted.json` (workflow `continuous-fragrantica-sync.yml`، ساعتی/روزانه/هفتگی).
- merge در کاتالوگ باندل‌شده → `scripts/merge-fragrantica-into-catalog.mjs` (در همان workflow اجرا می‌شود).
- ساخت چانک‌ها + manifest → `scripts/build-data.mjs` (`npm run build:data`).
- صفحهٔ مالک (`owner.html`) هنوز **پیش‌نمایش/اعتبارسنجی محلی** فایل (JSON/CSV/XLSX) را دارد (بدون شبکه)؛ دکمهٔ «ارسال» غیرفعال است و مسیر جدید را توضیح می‌دهد. برای ثبت، خروجی build-data را commit کنید.

## ۴) GitHub Pages

سایت از شاخهٔ `main` / مسیر ریشه روی GitHub Pages سرو می‌شود. با هر push به `main`، Pages به‌صورت خودکار build + deploy می‌کند. Service Worker (`sw.js`) نسخه‌بندی‌شده است و با تغییر `VERSION` کش قدیمی را پاک می‌کند؛ `boot.js` نیز با تغییر `dataVersion` کش IndexedDB + SW را خودکار پاک می‌کند.

## ۵) تست و اجرا

```bash
npm install       # یک‌بار
npm test          # Vitest — ۸۸ حالت
```

اجرای محلی رابط:
```bash
npx http-server -p 8123 .   # سپس http://127.0.0.1:8123/
```

## ۶) بازگرداندن لینک فروشگاه در آینده

`js/config.js`:
```js
store: { enabled: false, url: '' },
```
اگر روزی خواستید دکمه خرید برگردد، `enabled:true` و آدرس را بگذارید؛ هیچ کدی در حالت false لینک نمی‌سازد.
