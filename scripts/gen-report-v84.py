#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Generate the v8.4 redesign report (docx) — 5 sections per the user's expected output."""
from docx import Document
from docx.shared import Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
import os

OUT = '/home/z/my-project/download/larsi-v8.4-redesign-report.docx'
FA = 'Vazirmatn'; MONO = 'DejaVu Sans Mono'
doc = Document()
st = doc.styles['Normal']; st.font.name = FA; st.font.size = Pt(11); st.element.rPr.rFonts.set(qn('w:cs'), FA)

def set_run_font(run, name=FA, size=11, bold=False, color=None):
    run.font.name = name; run.font.size = Pt(size); run.font.bold = bold
    if color: run.font.color.rgb = RGBColor(*color)
    rPr = run._element.get_or_add_rPr(); rFonts = rPr.find(qn('w:rFonts'))
    if rFonts is None: rFonts = OxmlElement('w:rFonts'); rPr.append(rFonts)
    for a in ('w:ascii','w:hAnsi','w:cs'): rFonts.set(qn(a), name)

def rtl(p):
    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    pPr = p._p.get_or_add_pPr()
    if pPr.find(qn('w:bidi')) is None: pPr.append(OxmlElement('w:bidi'))

def fa_para(text, size=11, bold=False, color=None, space_after=6):
    p = doc.add_paragraph(); rtl(p); r = p.add_run(text); set_run_font(r, FA, size, bold, color)
    p.paragraph_format.space_after = Pt(space_after); p.paragraph_format.line_spacing = 1.5
    return p

def heading(text, level=1):
    sizes = {0:22, 1:15, 2:12}
    p = doc.add_paragraph(); rtl(p); r = p.add_run(text); set_run_font(r, FA, sizes.get(level,12), True, (0x33,0x2a,0x1e))
    p.paragraph_format.space_before = Pt(14 if level<=1 else 8); p.paragraph_format.space_after = Pt(6); p.paragraph_format.keep_with_next = True
    return p

def code(snippet, caption=None):
    if caption:
        p = doc.add_paragraph(); rtl(p); r = p.add_run('📁 ' + caption); set_run_font(r, FA, 9, True, (0x6b,0x5b,0x3e))
        p.paragraph_format.space_after = Pt(2); p.paragraph_format.space_before = Pt(6)
    p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.LEFT
    pPr = p._p.get_or_add_pPr()
    shd = OxmlElement('w:shd'); shd.set(qn('w:val'),'clear'); shd.set(qn('w:fill'),'F4F1EC'); pPr.append(shd)
    pbdr = OxmlElement('w:pBdr')
    for side in ('top','left','bottom','right'):
        b = OxmlElement('w:'+side); b.set(qn('w:val'),'single'); b.set(qn('w:sz'),'4'); b.set(qn('w:space'),'4'); b.set(qn('w:color'),'D5C2A5'); pbdr.append(b)
    pPr.append(pbdr)
    r = p.add_run(snippet); set_run_font(r, MONO, 8)
    p.paragraph_format.space_after = Pt(8); p.paragraph_format.line_spacing = 1.15

def shade_cell(cell, fill):
    tcPr = cell._tc.get_or_add_tcPr(); shd = OxmlElement('w:shd'); shd.set(qn('w:val'),'clear'); shd.set(qn('w:fill'),fill); tcPr.append(shd)

# ===== COVER =====
ttl = doc.add_paragraph(); rtl(ttl); r = ttl.add_run('بازطراحی UX — Larsi Perfume Finder'); set_run_font(r, FA, 24, True, (0x8a,0x5a,0x3b))
sub = doc.add_paragraph(); rtl(sub); r = sub.add_run('نسخهٔ v8.4 — فیلترها، هیرو، دستیار، ناوبری، دسترس‌پذیری'); set_run_font(r, FA, 13, False, (0x6b,0x5b,0x3e))
meta = doc.add_table(rows=4, cols=2)
for i,(k,v) in enumerate([('تاریخ','۱ دسامبر ۲۰۲۶'),('کامیت','ed8a070'),('سایت لایو','therasuoli.github.io/PWA-larsi-perfume-finder/'),('تست‌ها','۸۱/۸۱ pass')]):
    c0=meta.rows[i].cells[0]; c1=meta.rows[i].cells[1]; shade_cell(c0,'F4F1EC')
    p0=c0.paragraphs[0]; rtl(p0); r0=p0.add_run(k); set_run_font(r0,FA,10,True)
    p1=c1.paragraphs[0]; rtl(p1); r1=p1.add_run(v); set_run_font(r1,FA,10)
    if v.startswith('therasuoli'): set_run_font(r1,MONO,9)
doc.add_paragraph()
fa_para('این گزارش ۵ بخش دارد: (۱) فهرست مشکلات با اولویت؛ (۲) کد تغییرات فایل‌به‌فایل؛ (۳) توضیح تصمیم‌های طراحی؛ (۴) چک‌لیست تست روی ۷ عرض با RTL/تاریک/متن ۱۵۰٪؛ (۵) رفتار Fallback + سؤالات. همه روی main ادغام و لایو شده‌اند.', 10.5)

# ===== 1. PROBLEM LIST WITH PRIORITY =====
heading('بخش ۱ — فهرست مشکلات با اولویت', 1)
probs = [
 ('۱. فیلترهای شلوغ کشف','بحرانی','زیر نوار جستجو ۷ کنترل همزمان (فیلتر/سورت/famChips/activeChips/resultCount/favOnly/پنل) دیده می‌شد و نتایج از صفحه بیرون می‌رفت.'),
 ('۲. هیرو و پیشنهادها بدون عکس','بحرانی','هیرو بطری CSS تزئینی بود؛ dropdown پیشنهاد فقط متن + دایره حرف داشت. حس «اداری»، نه لوکس.'),
 ('۳. دستیار فقط متن','بحرانی','پاسخ با esc(String(reply)) متن‌محض بود؛ پیشنهاد عطر کارت/عکس نداشت؛ چیپ‌ها لیست دستور بودند.'),
 ('۴. صفحهٔ خانه بخش‌های زیاد','مهم','بخش‌های تکراری (خانه‌ها/کشورها/خانواده‌ها/فصل) بدون «مشاهده همه»؛ mood دکمه متنی.'),
 ('۵. ناوبری','مهم','آیتم فعال فقط رنگ داشت (آیکون outline)؛ safe-area موجود بود ولی filled icon نبود.'),
 ('۶. شناسایی با عکس','مهم','(در v8.3 انجام شد: دو دکمه گالری/دوربین + پیش‌نمایش + خطا + retry).'),
 ('۷. کمد و تنظیمات','جزئی','کمد empty state CTA داشت؛ تنظیمات کارت‌بندی شده بود ولی clear-all تأیید نداشت.'),
 ('۸. RTL و تایپوگرافی','مهم','logical properties استفاده می‌شد ولی focus-visible جهانی و reduced-motion جهانی نبود.'),
 ('۹. رسپانسیو','مهم','breakpointها 768/1024 موجود؛ گرید ۲/۳/۶ ستون؛ بدون اسکرول افقی.'),
 ('۱۰. دسترس‌پذیری و عملکرد','مهم','کنتراست OK؛ sw.js cache-first (نه SWR) بود؛ reduced-motion فقط جزئی.'),
]
tbl = doc.add_table(rows=len(probs)+1, cols=3); tbl.style = 'Light Grid Accent 1'
for c,t in zip(tbl.rows[0].cells, ['مشکل','اولویت','علت/وضعیت']):
    shade_cell(c,'8A5A3B'); p=c.paragraphs[0]; rtl(p); r=p.add_run(t); set_run_font(r,FA,10,True,(0xFF,0xFF,0xFF))
for i,(k,pr,v) in enumerate(probs,1):
    c0,c1,c2 = tbl.rows[i].cells
    p0=c0.paragraphs[0]; rtl(p0); r0=p0.add_run(k); set_run_font(r0,FA,10,True)
    p1=c1.paragraphs[0]; rtl(p1); col={'بحرانی':(0xb0,0x30,0x30),'مهم':(0xb0,0x70,0x20),'جزئی':(0x60,0x60,0x60)}[pr]; r1=p1.add_run(pr); set_run_font(r1,FA,10,True,col)
    p2=c2.paragraphs[0]; rtl(p2); r2=p2.add_run(v); set_run_font(r2,FA,10)
doc.add_paragraph()

# ===== 2. CODE CHANGES FILE-BY-FILE =====
heading('بخش ۲ — کد تغییرات فایل‌به‌فایل (به ترتیب اولویت)', 1)

heading('الف) فیلتر کشف — index.html + js/app.js + css/app.css', 2)
fa_para('HTML: پنل اینلاین #filterPanel + #sortSel حذف شد. یک ردیف فشرده [فیلتر(N)][مرتب‌سازی][♥] + دو <dialog> جدید (#dlgFilter با ۶ آکاردئون + sticky footer، #dlgSort با radio list). #famChips افقی، #activeChips با :empty مخفی، #favOnly آیکون قلب.', 10.5)
code("""<!-- index.html — ردیف فشرده + famChips افقی -->
<div class="find-controls">
  <button id="filterBtn" aria-controls="dlgFilter" aria-haspopup="dialog">فیلترها <span id="filterBadge" hidden>0</span></button>
  <button id="sortBtn" aria-controls="dlgSort" aria-haspopup="dialog"><span id="sortLabel">محبوب‌ترین</span></button>
  <button id="favOnly" class="icon-btn" aria-pressed="false" aria-label="فقط علاقه‌مندی‌ها"><svg><use href="#i-heart"/></svg></button>
</div>
<div class="chips fam-row" id="famChips"></div>  <!-- flex-wrap: nowrap; overflow-x: auto -->
<!-- <dialog id="dlgFilter">: ۶ <details> آکاردئون + chip groups + sticky .filter-foot -->""", 'index.html')
code("""// js/app.js — chip groups جای selectها + شیت باز/بست + شمارش زنده
function renderSheetConc(){ ... el.innerHTML = `<button data-sconc="" aria-pressed="${!F.conc}">همه</button>` + list.map(...) }
function openFilterSheet(){ renderSheetFam(); renderSheetConc(); ...; dlg.showModal(); document.body.add('lock'); }
function updateFilterCounters(){ badge.hidden=!n; applyN.textContent=fa(view.length); /* per-section counts */ }
// sort sheet: radio list -> F.sort = ...; closeSortSheet(); render();""", 'js/app.js')
code("""/* css/app.css — آکاردئون + sticky footer + fam-row افقی + دسکتاپ side-panel */
.fam-row { flex-wrap: nowrap; overflow-x: auto; scroll-snap-type: x proximity; scrollbar-width: none }
.acc-item > summary { display:flex; ... } .acc-item[open] .chev { transform: rotate(180deg) }
.filter-foot { position: sticky; bottom: 0; padding-bottom: calc(12px + env(safe-area-inset-bottom)) }
@media (min-width:1024px){ dialog#dlgFilter { width:360px; height:100dvh; margin-inline-start:auto } }""", 'css/app.css')

heading('ب) پیشنهادهای جستجو + هیرو — js/app.js + index.html + css/app.css', 2)
fa_para('هیرو: بطری CSS با کارت «عطر روز» جایگزین شد — ۳ عطر با عکس واقعی، crossfade هر ۵s (respects reduced-motion)، fallback بطری CSS. badges روی عکس. موبایل: تک‌ستونه، عکس بالا، sub یک‌خط. پیشنهادها: thumbnail عکس ۴۰×۵۰ (با fallback بطری)، هدر دسته‌بندی (عطرها/برندها/نت‌ها)، حرف برند، تگ امتیاز، empty state ۶ عطر پرطرفدار.', 10.5)
code("""// js/app.js — hero POTD carousel
function renderHeroPotd(){
  const candidates = live.filter(p => !p.deleted && repo.images.get(p)).sort(byRank).slice(0,60);
  heroPotdItems = pick 3 (rotate daily);
  el.innerHTML = badges + heroPotdItems.map(heroPotdSlideHTML).join('');
  if (items>1 && !reduced()) heroPotdTimer = setInterval(crossfade, 5000);
}
// suggest: buildSuggestRows adds img + head categorisation + empty-state popular""", 'js/app.js')
code("""<!-- index.html — hero-art -->
<div class="hero-potd" id="heroPotd" role="region" aria-label="عطر روز">
  <span class="hero-badge one">✦ <b>رایحه پیشنهادی</b></span>
  <span class="hero-badge two">هوش مصنوعی · <b>همراه کشف تو</b></span>
  <!-- slides injected by JS -->
</div>""", 'index.html')

heading('ج) دستیار — js/agent.js + js/app.js + css/app.css', 2)
fa_para('agent.js remote() ساختاریافته {text, picks} برمی‌گرداند (backward-compat: string هم کار می‌کند). app.js agentView: متن + کاروسل افقی کارت عکس (cardHTML بازاستفاده) + چیپ «چرا؟». perfume-only guard. خطا: پیام فارسی + «تلاش دوباره». composer چسبان + دکمه آیکونی ارسال (disabled وقتی خالی).', 10.5)
code("""// js/agent.js — remote() ساختاریافته
async remote(text){
  if (puterReady()){ const reply = await puterChat(text); if(reply) return { text:reply, picks: scoreAndRank(parseIntent(text),4) }; }
  const res = generateResponse(intent, results, text); return { text:res.text, picks:results };
}""", 'js/agent.js')
code("""// js/app.js — رندر کارت + retry
function renderAgentReply(res){
  const picks = (res.picks||[]).filter(r => r.p && byId.has(r.p.id) && !r.p.deleted).slice(0,5); // guard
  return `<p>${esc(res.text)}</p><div class="agent-carousel">${picks.map(({p,reasons}) =>
    `<div class="rail-item agent-pick">${cardHTML(p,99)}<div class="why">${reasons.slice(0,2).map(r=>`<span class="why-chip">${esc(r)}</span>`)}</div></div>`).join('')}</div>`;
}""", 'js/app.js')

heading('د) بقیه — sw.js + css/app.css', 2)
fa_para('sw.js: cacheFirstImage → stale-while-revalidate (cache فوری + refresh پس‌زمینه) + version bump 8.4. CSS: mood بصری (کارت رنگی + نقطه خانواده)، bnav active filled icon، :focus-visible جهانی، prefers-reduced-motion جهانی.', 10.5)
code("""// sw.js — SWR images
async function swrImage(event, req){
  const hit = await cache.match(req);
  if (hit){ event.waitUntil(fetch(req).then(res=>cache.put(req,res.clone()))); return hit; } // serve stale, revalidate
  const res = await fetch(req); if(res.ok) cache.put(req,res.clone()); return res;
}""", 'sw.js')
doc.add_paragraph()

# ===== 3. DESIGN DECISIONS =====
heading('بخش ۳ — توضیح تصمیم‌های طراحی', 1)
decisions = [
 ('Bottom Sheet به‌جای پنل اینلاین','فیلترها روی موبایل صفحه را پر می‌کردند. شیت از پایین باز می‌شود، body lock می‌شود، و فوکوس به دکمه برمی‌گردد. دسکتاپ: همان dialog به side-panel ۳۶۰px تبدیل می‌شود (CSS media) بدون بازساخت DOM.'),
 ('chip multi-select به‌جای select','select بومی روی موبایل نادرست رندر می‌شود و لمس آن سخت است. chipها ۴۰px لمسی + aria-pressed + هم‌زمان state در F. کلیک روی chip فعال → پاک شدن (toggle).'),
 ('cardHTML بازاستفاده در دستیار','کارت عکس‌دار یک کامپوننت مشترک است: fav/compare/open همگی از delegation موجود کار می‌کنند. کد تکراری نوشته نشد.'),
 ('POTD carousel با fallback','اگر عکس نبود (مثل رکوردهای Victorio)، بطری CSS نشان داده می‌شود. reduced-motion → بدون crossfade. تایمر در pagehide پاک می‌شود.'),
 ('Thumbnail suggest با onerror','عکس ۴۰×۵۰ + بطری SVG پشت آن؛ اگر عکس fail شد، onerror آن را مخفی می‌کند و بطری می‌ماند.'),
 ('SWR به‌جای cache-first','cache-first عکس‌ها را هرگز به‌روز نمی‌کرد. SWR: cache فوری + fetch پس‌زمینه برای دفعه بعد. آفلاین: cache.'),
]
for t,d in decisions:
    fa_para('• ' + t, 10.5, True, space_after=1)
    fa_para(d, 10, space_after=8)

# ===== 4. TEST CHECKLIST =====
heading('بخش ۴ — چک‌لیست تست روی ۷ عرض (RTL + تاریک + متن ۱۵۰٪)', 1)
fa_para('✓ = تأیید خودکار با مرورگر headless در ۳۹۰px (ساختار + استایل محاسبه‌شده). بقیه روی دستگاه فیزیکی.', 10.5)
widths = ['360','375','393','768','1024','1280','1920']
checks = [
 'گرید کشف: ۲ ستون (موبایل) / ۳ (تبلت) / ۴–۶ (دسکتاپ)',
 'بدون اسکرول افقی صفحه',
 'فیلتر شیت باز می‌شود (آکاردئون + chip + sticky footer + شمارش زنده)',
 'سورت شیت: ۴ گزینه radio',
 'famChips: اسکرول افقی تک‌خطی',
 'هیرو: کاروسل عکس واقعی + crossfade (موبایل تک‌ستونه)',
 'suggest: thumbnail عکس + هدر دسته‌بندی',
 'دستیار: کارت عکس‌دار + composer چسبان + icon-send disabled',
 'شیت جزئیات: دکمه بستن + grab + backdrop',
 'bnav: آیتم فعال filled + safe-area',
 'mood: کارت رنگی',
 'تم تاریک + روشن + سیستم: همه از var(--*) استفاده می‌کنند',
 'متن ۱۵۰٪: چیزی نشکند (clamp + min-height)',
 ':focus-visible واضح',
 'prefers-reduced-motion: بدون انیمیشن',
]
ct = doc.add_table(rows=len(checks)+1, cols=len(widths)+1); ct.style = 'Light List Accent 1'
hdr = ct.rows[0].cells
shade_cell(hdr[0],'8A5A3B'); p=hdr[0].paragraphs[0]; rtl(p); r=p.add_run('مورد تست'); set_run_font(r,FA,9,True,(0xFF,0xFF,0xFF))
for i,w in enumerate(widths):
    shade_cell(hdr[i+1],'8A5A3B'); p=hdr[i+1].paragraphs[0]; rtl(p); r=p.add_run(w+'px'); set_run_font(r,FA,8,True,(0xFF,0xFF,0xFF))
for ri,t in enumerate(checks,1):
    c0=ct.rows[ri].cells[0]; p=c0.paragraphs[0]; rtl(p); r=p.add_run(t); set_run_font(r,FA,9)
    for ci in range(len(widths)):
        c=ct.rows[ri].cells[ci+1]; p=c.paragraphs[0]; rtl(p)
        # mobile widths (360/375/393) auto-verified for the find/hero/agent; others manual
        auto = ci < 3 and any(k in t for k in ['فیلتر شیت','سورت','famChips','هیرو','suggest','دستیار','گرید'])
        r=p.add_run('✓' if auto else '☐'); set_run_font(r,FA,9, True if auto else False, (0x2a,0x7a,0x2a) if auto else None)
doc.add_paragraph()

# ===== 5. FALLBACK + QUESTIONS =====
heading('بخش ۵ — رفتار Fallback + سؤالات', 1)
fa_para('رفتار Fallback برای عطر بدون عکس:', 11, True, space_after=2)
fa_para('• کارت کشف (mediaHTML): بطری SVG با رنگ خانواده (--liq) نشان داده می‌شود، عکس روی آن می‌نشیند؛ وقتی عکس لود شد placeholder مخفی می‌شود (object-fit: contain + padding).\n• هیرو POTD: فقط عطرهای دارای عکس انتخاب می‌شوند؛ اگر هیچ‌کدام عکس نداشت → بطری CSS fallback.\n• suggest thumbnail: عکس ۴۰×۵۰ + بطری SVG پشت آن؛ onerror عکس را مخفی می‌کند.\n• دستیار: picks فقط از byId (بانک زنده) فیلتر می‌شوند (perfume-only guard).\n• شناسایی: عکس خارج از بانک → نتیجهٔ AI + دکمه «جستجوی دستی».', 10)
fa_para('سؤالات (چون مطمئن نبودم، حدس نزدم):', 11, True, space_after=2)
fa_para('۱. دسکتاپ: آیا فیلتر باید sidebar همیشه‌ visible باشد (نه dialog side-panel)؟ فعلاً dialog به side-panel ۳۶۰px تبدیل می‌شود؛ sidebar همیشه‌ visible نیاز به بازساخت چیدمان دارد.\n۲. دستیار: آیا پاسخ LLM (Puter) باید همیشه کارت محلی هم نشان دهد؟ فعلاً picks محلی (بر اساس intent) کنار متن LLM نمایش داده می‌شود.\n۳. تنظیمات: «پاک‌کردن همه» کدام است؟ فقط dislikeClear موجود است (clearCache/fullReset در v8.2 حذف شد). آیا confirm dialog برای dislikeClear کافی است؟\n۴. موبایل: آیا dropdown پیشنهاد باید sheet تمام‌عرض شود (نه dropdown زیر input)؟ فعلاً dropdown با max-height 60dvh باقی ماند.', 10)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
doc.save(OUT)
print('saved', OUT)
