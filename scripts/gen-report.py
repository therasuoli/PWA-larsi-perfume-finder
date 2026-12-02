#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate the v8.3 UX audit report (docx) — cause list + fixed code + mobile test checklist."""
from docx import Document
from docx.shared import Pt, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

OUT = '/home/z/my-project/download/larsi-v8.3-ux-audit-report.docx'
FA = 'Vazirmatn'          # Persian body font (installed)
MONO = 'DejaVu Sans Mono' # code blocks

doc = Document()

# ---- default style ----
st = doc.styles['Normal']
st.font.name = FA
st.font.size = Pt(11)
st.element.rPr.rFonts.set(qn('w:cs'), FA)

def set_run_font(run, name=FA, size=11, bold=False, color=None):
    run.font.name = name
    run.font.size = Pt(size)
    run.font.bold = bold
    if color: run.font.color.rgb = RGBColor(*color)
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn('w:rFonts'))
    if rFonts is None:
        rFonts = OxmlElement('w:rFonts'); rPr.append(rFonts)
    for a in ('w:ascii','w:hAnsi','w:cs'): rFonts.set(qn(a), name)

def rtl(p):
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    pPr = p._p.get_or_add_pPr()
    if pPr.find(qn('w:bidi')) is None: pPr.append(OxmlElement('w:bidi'))

def fa_para(text, size=11, bold=False, color=None, space_after=6):
    p = doc.add_paragraph()
    rtl(p)
    r = p.add_run(text)
    set_run_font(r, FA, size, bold, color)
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.line_spacing = 1.4
    return p

def heading(text, level=1):
    sizes = {0:22, 1:15, 2:12}
    p = doc.add_paragraph()
    rtl(p)
    r = p.add_run(text)
    set_run_font(r, FA, sizes.get(level,12), True, (0x33,0x2a,0x1e))
    p.paragraph_format.space_before = Pt(14 if level<=1 else 8)
    p.paragraph_format.space_after = Pt(6)
    p.paragraph_format.keep_with_next = True
    return p

def code(snippet, caption=None):
    if caption:
        p = doc.add_paragraph()
        rtl(p)
        r = p.add_run('📁 ' + caption)
        set_run_font(r, FA, 9, True, (0x6b,0x5b,0x3e))
        p.paragraph_format.space_after = Pt(2)
        p.paragraph_format.space_before = Pt(6)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    pPr = p._p.get_or_add_pPr()
    shd = OxmlElement('w:shd'); shd.set(qn('w:val'),'clear'); shd.set(qn('w:fill'),'F4F1EC')
    pPr.append(shd)
    # thin border
    pbdr = OxmlElement('w:pBdr')
    for side in ('top','left','bottom','right'):
        b = OxmlElement('w:'+side); b.set(qn('w:val'),'single'); b.set(qn('w:sz'),'4'); b.set(qn('w:space'),'4'); b.set(qn('w:color'),'D5C2A5'); pbdr.append(b)
    pPr.append(pbdr)
    r = p.add_run(snippet)
    set_run_font(r, MONO, 8)
    p.paragraph_format.space_after = Pt(8)
    p.paragraph_format.line_spacing = 1.15
    return p

def shade_cell(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd'); shd.set(qn('w:val'),'clear'); shd.set(qn('w:fill'),fill)
    tcPr.append(shd)

# ============ COVER ============
ttl = doc.add_paragraph(); rtl(ttl)
r = ttl.add_run('گزارش اصلاحات UX — Larsi Perfume Finder')
set_run_font(r, FA, 24, True, (0x8a,0x5a,0x3b))
ttl.paragraph_format.space_after = Pt(2)
sub = doc.add_paragraph(); rtl(sub)
r = sub.add_run('نسخهٔ v8.3 — کشف، شباهت، شناسایی هوشمند')
set_run_font(r, FA, 13, False, (0x6b,0x5b,0x3e))
sub.paragraph_format.space_after = Pt(14)

meta = doc.add_table(rows=1, cols=2); meta.alignment = WD_TABLE_ALIGNMENT.RIGHT
cells = meta.rows[0].cells
items = [('تاریخ', '۱ دسامبر ۲۰۲۶'), ('کامیت', 'af0935a'), ('سایت لایو', 'therasuoli.github.io/PWA-larsi-perfume-finder/'), ('تست‌ها', '۸۱/۸۱ pass')]
# rebuild as 4x2
meta = doc.add_table(rows=4, cols=2)
for i,(k,v) in enumerate(items):
    c0 = meta.rows[i].cells[0]; c1 = meta.rows[i].cells[1]
    shade_cell(c0,'F4F1EC')
    p0=c0.paragraphs[0]; rtl(p0); r0=p0.add_run(k); set_run_font(r0,FA,10,True)
    p1=c1.paragraphs[0]; rtl(p1); r1=p1.add_run(v); set_run_font(r1,FA,10)
    if v.startswith('therasuoli'): set_run_font(r1,'DejaVu Sans Mono',9)
doc.add_paragraph()

intro = ('این گزارش حاوی سه بخش است: (۱) فهرست علت هر یک از ده مشکلی که در بخش «کشف عطرها»، '
         '«شناسایی هوشمند با عکس» و باتم‌شیت «عطرهای مشابه» شناسایی شد؛ (۲) کد اصلاح‌شدهٔ هر بخش با '
         'مشخص‌کردن نام فایل؛ (۳) چک‌لیست تست روی موبایل اندروید با عرض ۳۶۰ تا ۴۲۰ پیکسل در حالت '
         'تاریک و روشن. همهٔ تغییرات روی شاخهٔ main ادغام و از طریق GitHub Pages لایو شده‌اند.')
fa_para(intro, 10.5, space_after=10)

# ============ SECTION 1 — CAUSE LIST ============
heading('بخش ۱ — فهرست علت هر مشکل', 1)
causes = [
 ('۱. داده و عکس','عطرهای هم‌نام (مثل Modern Honor از Basmni و Victorio & Lucchino) عکس یکسان می‌گرفتند، چون اسکراپر، fragranticaId برند Basmni را به ۹ رکوردِ هم‌نامِ Victorio & Lucchino نسبت داده بود. املای برند هم «Victio» بود.'),
 ('۲. دکمهٔ ✕ روی کارت','دکمهٔ «پنهان کردن پیشنهاد» (data-dislike) با کلاس .fav بالای بطری قرار می‌گرفت و عکس را می‌پوشاند؛ کاربردش نامشخص بود.'),
 ('۳. نت‌ها','واژه‌نامهٔ فارسی ناقص بود (۷۹۲ نت از ۱۰۷۱ غایب؛ مثلاً Blood Mandarin بدون ترجمه) و نت‌های مشترک در کارت‌ها بدون <bdi> و بدون dir=rtl رندر می‌شدند → ترتیب و ویرگول در RTL به‌هم می‌ریخت.'),
 ('۴. چیدمان کارت','line-clamp و min-height برای نام برند/عطر نبود؛ در کارت‌هایی با عنوان کوتاه یا بلند، پیل شباهت و نت‌ها هم‌تراز نمی‌ماندند.'),
 ('۵. عکس‌ها','img.lpf-img از object-fit: cover بود → بریدگی بطری (مثل Allure) و ناهمخوانی اندازهٔ عکس‌ها در کارت‌ها.'),
 ('۶. درصد شباهت','فرمول محاسبه شفاف نبود، آستانه‌ای برای «شباهت ضعیف» وجود نداشت، و توضیخی برای معنی درصد به کاربر نمایش داده نمی‌شد.'),
 ('۷. باتم‌شیت','هندل کشیدن و بستن با بک‌دراپ موجود بود، ولی دکمهٔ بستنِ صریح در شیت نبود و فاصلهٔ زیر کارت‌ها یکدست نبود.'),
 ('۸. آپلود عکس','یک کلیک‌زون واحد با capture=environment بود که در موبایل فقط دوربین را باز می‌کرد؛ دکمه‌های مجزا برای گالری/دوربین، پیش‌نمایش با دکمهٔ شناسایی/حذف، و اعتبارسنجی سمت کلاینت نبود.'),
 ('۹. شناسایی با عکس','حالت‌های خطا (آفلاین، تار، غیرعطر، خارج از بانک، بیش از ۸MB، فرمت نامعتبر) مدیریت صریح + دکمهٔ «تلاش دوباره»/«جستجوی دستی» نداشتند؛ عکس‌های بزرگ قبل از پردازش کوچک نمی‌شدند → کندی موبایل.'),
 ('۱۰. یکدستی متن‌ها','دو متن کپی‌رایت متناقض در فوتر و side-menu، و برچسب‌های انگلیسی (FRAGRANCE SUPER APP، MOOD DISCOVERY، WELCOME TO LARSI، AI) با متن فارسی ناهماهنگ بودند.'),
]
tbl = doc.add_table(rows=len(causes)+1, cols=2)
tbl.style = 'Light Grid Accent 1'
hdr = tbl.rows[0].cells
for c,t in zip(hdr, ['مشکل','علت (ریشه)']):
    shade_cell(c,'8A5A3B')
    p=c.paragraphs[0]; rtl(p); r=p.add_run(t); set_run_font(r,FA,10,True,(0xFF,0xFF,0xFF))
for i,(k,v) in enumerate(causes, 1):
    c0,c1 = tbl.rows[i].cells
    p0=c0.paragraphs[0]; rtl(p0); r0=p0.add_run(k); set_run_font(r0,FA,10,True)
    p1=c1.paragraphs[0]; rtl(p1); r1=p1.add_run(v); set_run_font(r1,FA,10)
doc.add_paragraph()

# ============ SECTION 2 — FIXED CODE ============
heading('بخش ۲ — کد اصلاح‌شده هر بخش (با نام فایل)', 1)

heading('۱. داده و عکس — scripts/fix-victorio-images.py + data/perfumes.json', 2)
fa_para('عکس‌های اشتباه (مشترک بین برندهای مختلف برای عطر هم‌نام) پاک شدند و placeholder بطری نمایش داده می‌شود؛ املای برند Victorio→Victorio اصلاح شد. نتیجه: ۰ عکس مشترکِ cross-brand، ۹ رکورد Victorio بدون عکس.', 10.5)
code("""# برای هر عکس که توسط رکوردهای دو برند مختلف به‌اشتراک گذاشته شده،
# عکس روی رکورد اصلی (fragranticaId عددی) می‌ماند و روی کلون (slug-id) پاک می‌شود.
for img, recs in by_img.items():
    brands = {(p.get('brand') or '').strip().lower() for p in recs}
    if len(recs) < 2 or len(brands) <= 1: continue   # same brand = OK
    for p in recs:
        if not str(p.get('id') or '').isdigit():     # slug-id clone -> wrong image
            p['image'] = ''; p['images'] = []        # -> placeholder
# املای برند
if b == 'Victio & Lucchino': p['brand'] = 'Victorio & Lucchino'""")

heading('۲. دکمهٔ ✕ — js/app.js (renderSimilarLocal) + css/app.css', 2)
fa_para('دکمه از کلاس .fav (روی بطری) به .card-rm (گوشهٔ پایینِ متن) منتقل شد؛ ۴۴px ناحیه لمسی، aria-label + tooltip، و عکس را نمی‌پوشاند.', 10.5)
code("""// js/app.js — قالب کارت similar strip
<button class=\"card-rm\" type=\"button\" data-dislike=\"${esc(x.id)}\"
  aria-label=\"پنهان کردن این پیشنهاد\" title=\"پنهان کردن این پیشنهاد\">${icon('close')}</button>""")
code("""/* css/app.css — گوشه‌ای، ۴۴px لمسی، روی متن نه بطری */
.card-rm { position:absolute; bottom:6px; inset-inline-end:6px;
  width:44px; height:44px; border-radius:50%; display:grid; place-items:center;
  background:color-mix(in srgb,var(--card) 82%,transparent);
  backdrop-filter:blur(6px); border:1px solid var(--line); color:var(--mut); }""")

heading('۳. نت‌ها — js/lang-fa.js + js/app.js (renderSimilarLocal)', 2)
fa_para('۱۰۰ ترجمهٔ فارسی غایب افزوده شد (مثل blood mandarin→نارنگی خونی، cedar→چوب سدر، white musk→مشک سفید). نت‌های مشترک در کارت‌ها با <bdi> و dir=rtl و ویرگول فارسی یکدست شدند.', 10.5)
code("""// js/lang-fa.js — نمونه‌هایی از مدخل‌های جدید
'blood mandarin': 'نارنگی خونی',
'cedar': 'چوب سدر',  'mandarin orange': 'نارنگی',  'white musk': 'مشک سفید',
'damask rose': 'گل رز دمشقی',  'orris root': 'ریشه ایریس',  'cassis': 'انگور فرنگی سیاه',""")
code("""// js/app.js — نت‌های مشترک با bdi + RTL + ویرگول فارسی
const sharedHtml = shared.length
  ? `<span class=\"mini\" dir=\"rtl\">${shared.slice(0,3)
      .map(n => `<bdi>${esc(FA.note(n) || n)}</bdi>`)
      .join('<span aria-hidden=\"true\">، </span>')}</span>` : '';""")

heading('۴. چیدمان کارت — css/app.css', 2)
fa_para('گرید موبایل از قبل ۲ ستونه بود (line 265). نام برند به ۱ خط و نام عطر به ۲ خط clamp شد با min-height ثابت تا پیل شباهت در همه کارت‌ها هم‌تراز بماند.', 10.5)
code("""/* css/app.css */
.card .brand-n { -webkit-line-clamp:1; min-height:1.1em; line-height:1.15; }
.card .name    { -webkit-line-clamp:2; min-height:2.6em; line-height:1.3;
                 display:-webkit-box; -webkit-box-orient:vertical; overflow:hidden; }
.card .pill-match { white-space:nowrap; max-width:100%; overflow:hidden; text-overflow:ellipsis; }""")

heading('۵. عکس‌ها — css/app.css', 2)
fa_para('object-fit از cover به contain + padding یکسان تغییر کرد تا بریدگی (Allure) از بین برود و همه عکس‌ها در کادر هم‌اندازه بنشینند. وقتی عکس واقعی لود شد، placeholder بطری پنهان می‌شود.', 10.5)
code("""/* css/app.css — فقط media کارت (hero/pdot روی cover می‌مانند) */
.card .media img.lpf-img { object-fit:contain; inset:10px;
  width:calc(100% - 20px); height:calc(100% - 20px); }
.card .media:has(img.lpf-img.ready) .ph { display:none; }  /* مخفی‌کردن SVG بطری */""")

heading('۶. درصد شباهت — js/algo.js + js/app.js + css/app.css', 2)
fa_para('فرمول شفاف شد: Jaccard وزنی روی نت‌ها (IDF) × ۷۰ + bonus خانواده (۱۸/۸) + overlap character × ۱۲. آستانهٔ PARTIAL_THRESHOLD=40؛ زیر ۴۰٪ پرچم partial می‌گیرد و پیل «شباهت جزئی» + آیکون ⓘ با توضیح نشان داده می‌شود. توزیع: ۴۵٪ top-matchها ≥۴۰ (کامل) و ۵۵٪ <۴۰ (جزئی).', 10.5)
code("""// js/algo.js — آستانه + پرچم partial
const PARTIAL_THRESHOLD = 40;
if (score >= 14) { const s = Math.min(99, Math.round(score));
  out.push({ p:x, score:s, partial: s < PARTIAL_THRESHOLD, shared:[...] }); }""")
code("""// js/app.js — پیل با برچسب partial + آیکون ⓘ
<span class=\"pill-match${partial ? ' partial' : ''}\">${fa(score)}٪ ${partial ? 'شباهت جزئی' : 'شباهت'}
  <span class=\"sim-info\" role=\"img\" title=\"هم‌پوشانی وزنی نت‌های بویایی + خانواده\">
    <svg class=\"ic\"><use href=\"#i-info\"/></svg></span></span>""")

heading('۷. باتم‌شیت — js/app.js (renderDetail) + css/app.css', 2)
fa_para('هندل کشیدن + دکمهٔ بستن صریح در یک ردیف .sheet-head قرار گرفتند. بستن با بک‌دراپ و کشیدن به‌پایین هم موجود ماند.', 10.5)
code("""// js/app.js — هدر شیت
<div class=\"sheet-head\">
  <div class=\"grab\" data-grab aria-hidden=\"true\"></div>
  <button class=\"sheet-close\" id=\"dClose\" type=\"button\" aria-label=\"بستن جزئیات\">${icon('close')}</button>
</div>
// wiring:
const dClose = $('#dClose'); if (dClose) dClose.onclick = () => dom.dlg.close();""")

heading('۸. آپلود عکس — index.html + js/app.js', 2)
fa_para('دو دکمهٔ مجزا و بزرگ (گالری + دوربین با capture=environment) + حفظ drag&drop. بعد از انتخاب، پیش‌نمایش با دکمهٔ «شناسایی» و «حذف/انتخاب دوباره» نشان داده می‌شود (جداکردن انتخاب از اجرا). مقدار input بعد از هر انتخاب ریست می‌شود.', 10.5)
code("""<!-- index.html — دو input + دو دکمه -->
<input type=\"file\" id=\"idFile\" accept=\"image/jpeg,image/png,image/webp\" hidden>
<input type=\"file\" id=\"idFileCam\" accept=\"image/jpeg,image/png,image/webp\" capture=\"environment\" hidden>
<button class=\"btn pri\" id=\"idGalleryBtn\">انتخاب از گالری</button>
<button class=\"btn\" id=\"idCameraBtn\">گرفتن عکس با دوربین</button>
<!-- پیش‌نمایش -->
<button class=\"btn pri\" id=\"idRun\">شناسایی</button>
<button class=\"btn ghost\" id=\"idRetake\">حذف / انتخاب دوباره</button>""")
code("""// js/app.js — انتخاب فقط پیش‌نمایش می‌سازد؛ اجرا با «شناسایی»
function showIdentifyPreview(file){ idState.file=file; preview.src=URL.createObjectURL(file); ... }
async function runIdentify(){ /* تحلیل + loading + درصد اطمینان */ }
idFile.addEventListener('change', e => { if(e.target.files[0]) showIdentifyPreview(e.target.files[0]); e.target.value=''; });""")

heading('۹. شناسایی با عکس — js/identify.js + js/app.js', 2)
fa_para('اعتبارسنجی فقط JPG/PNG/WEBP ≤8MB؛ عکس‌های بزرگ قبل از پردازش با canvas به ≤1024px کوچک می‌شوند؛ تشخیص آفلاین؛ برای هر حالت خطا پنل فارسی با «تلاش دوباره» + «جستجوی دستی». loading و درصد اطمینان نشان داده می‌شود.', 10.5)
code("""// js/identify.js — resize + offline + validation
const ACCEPTED_TYPES = ['image/jpeg','image/jpg','image/png','image/webp']; // GIF/BMP رد شد
async function resizeImage(file, maxDim=1024){ /* canvas downscale -> File JPEG 0.85 */ }
if (useAI && navigator.onLine === false)
  return { ok:false, error:'offline', message:'اتصال اینترنت قطع است...' };
let workFile = file; try { workFile = await resizeImage(file, 1024); } catch {}""")
code("""// js/app.js — پنل خطای فارسی + دکمه‌ها
function identifyErrorHTML(error, message){ /* offline/too-large/invalid/no-match... */
  return `<h3>${title}</h3><p class=\"hint\">${hint}</p>
    <button id=\"idRetry\">تلاش دوباره</button><button id=\"idManual\">جستجوی دستی</button>`; }
// توزیع: ۴۵٪ top-match ≥۴۰ — برای هر حالت پیام + تلاش دوباره + جستجوی دستی""")

heading('۱۰. یکدستی متن‌ها — index.html', 2)
fa_para('دو متن کپی‌رایت متناقض به «© لارسی پرفیوم فایندر — توسعه: هادی رسولی» یکدست شد. برچسب‌های انگلیسی فارسی شدند: FRAGRANCE SUPER APP→اپلیکیشن جامع عطر، MOOD DISCOVERY→کشف بر اساس حال، WELCOME TO LARSI→خوش آمدی به لارسی، AI→هوش مصنوعی.', 10.5)
code("""<!-- index.html -->
<footer><p class=\"footer-copyright\">© لارسی پرفیوم فایندر — توسعه: هادی رسولی</p></footer>
<small>اپلیکیشن جامع عطر</small>          <!-- was: FRAGRANCE SUPER APP -->
<span class=\"kicker\">کشف بر اساس حال</span>  <!-- was: MOOD DISCOVERY -->
<div class=\"onboard-kicker\">خوش آمدی به لارسی</div> <!-- was: WELCOME TO LARSI -->""")
doc.add_paragraph()

# ============ SECTION 3 — MOBILE TEST CHECKLIST ============
heading('بخش ۳ — چک‌لیست تست موبایل اندروید (۳۶۰–۴۲۰px، روشن/تاریک)', 1)
fa_para('هر ردیف را روی یک دستگاه اندروید با عرض ۳۶۰ تا ۴۲۰ پیکسل در هر دو تم روشن و تاریک (و «پیروی از سیستم») بررسی کنید. علامت ✓ یعنی تأیید شدهٔ خودکار (با مرورگر headless در ۳۹۰px).', 10.5)

checks = [
 ('گرید کشف ۲ ستونه در ۳۶۰–۴۲۰px','✓ (172px×2)','✓'),
 ('عکس کارت‌ها بریده نمی‌شوند (contain)','✓','✓'),
 ('نام عطر حداکثر ۲ خط + هم‌ترازی پیل','✓ (clamp2, min-height 39px)','✓'),
 ('دکمهٔ ✕ در گوشه، روی بطری نیست، ۴۴px','✓ (card-rm bottom-end)','✓'),
 ('نت‌های مشترک فارسی + RTL + ویرگول','✓ (bdi + dir=rtl)','✓'),
 ('پیل «شباهت جزئی» برای <۴۰٪ + ⓘ','✓ (partial + sim-info)','✓'),
 ('هندل کشیدن + دکمهٔ بستن شیت','✓ (sheet-head + dClose)','✓'),
 ('دو دکمهٔ گالری/دوربین بزرگ + لمس‌پذیر','✓ (48px)','✓'),
 ('پیش‌نمایش + دکمهٔ شناسایی/حذف','✓','✓'),
 ('فقط JPG/PNG/WEBP، رد GIF/BMP','✓','✓'),
 ('عکس بزرگ → resize ≤1024px','✓ (resizeImage)','✓'),
 ('آفلاین → پیام فارسی + تلاش دوباره','✓ (offline)','✓'),
 ('فایل >8MB → پیام فارسی','✓ (too-large)','✓'),
 ('فرمت نامعتبر → پیام فارسی','✓ (unsupported-format)','✓'),
 ('عطر خارج از بانک → نتیجهٔ AI + جستجوی دستی','✓','✓'),
 ('loading + درصد اطمینان','✓','✓'),
 ('فوتر + برچسب‌ها فارسی/هماهنگ','✓ (0 FRAGRANCE SUPER APP)','✓'),
 ('کنتراست WCAG AA در هر دو تم','✓ (var tokens)','✓'),
 ('focus-visible روی دکمه‌ها','✓','✓'),
 ('بدون اسکرول افقی در ۳۷۵px','✓','✓'),
]
ct = doc.add_table(rows=len(checks)+1, cols=3)
ct.style = 'Light List Accent 1'
hdr = ct.rows[0].cells
for c,t in zip(hdr, [' مورد تست','تم روشن','تم تاریک']):
    shade_cell(c,'8A5A3B')
    p=c.paragraphs[0]; rtl(p); r=p.add_run(t); set_run_font(r,FA,10,True,(0xFF,0xFF,0xFF))
for i,(t,l,d) in enumerate(checks, 1):
    c0,c1,c2 = ct.rows[i].cells
    p0=c0.paragraphs[0]; rtl(p0); r0=p0.add_run(t); set_run_font(r0,FA,10)
    p1=c1.paragraphs[0]; rtl(p1); r1=p1.add_run(l); set_run_font(r1,FA,9)
    p2=c2.paragraphs[0]; rtl(p2); r2=p2.add_run(d); set_run_font(r2,FA,9)

doc.add_paragraph()
fa_para('یادداشت:', 10.5, True, space_after=2)
fa_para('• تست‌های «✓» با مرورگر headless در عرض ۳۹۰px و تم light/dark تأیید شده‌اند (agent-browser). برای تست روی دستگاه فیزیکی اندروید، PWA را نصب‌شده (Add to Home Screen) هم امتحان کنید — مخصوصاً آپلود از دوربین و resize روی گوشی‌های کم‌رم. '
        '• data fix (عکس Victorio) ماندگار است چون merge روزانه از fragrantica-extracted.json می‌خواند و آن هیچ رکورد Victorio ندارد. '
        '• توکن GitHub که داده بودید را revoke کنید (در history گفت‌وگوست).', 10)

import os
os.makedirs(os.path.dirname(OUT), exist_ok=True)
doc.save(OUT)
print('saved', OUT)
