#!/usr/bin/env python3
"""
Add the most frequent missing Persian note translations to js/lang-fa.js.
Covers the ~80 note names that appear most often in the catalogue but were absent
from the glossary (e.g. 'blood mandarin', 'cedar', 'mandarin orange', 'white musk'...).
Inserted before the closing brace of the `notes` object. Idempotent: skips keys that
already exist.
"""
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
F = ROOT / 'js' / 'lang-fa.js'

# English note (lower-case) -> Persian. Curated for the Larsi catalogue.
ADD = {
    'blood mandarin': 'نارنگی خونی',
    'cedar': 'چوب سدر',
    'mandarin orange': 'نارنگی',
    'white musk': 'مشک سفید',
    'lily-of-the-valley': 'موگه',
    'black currant': 'انگور فرنگی سیاه',
    'blackcurrant': 'انگور فرنگی سیاه',
    'black pepper': 'فلفل سیاه',
    'moss': 'خزه',
    'agarwood (oud)': 'عود',
    'olibanum': 'کندر',
    'orris root': 'ریشه ایریس',
    'orris': 'ایریس',
    'green notes': 'نت‌های سبز',
    'citruses': 'مرکبات',
    'bourbon vanilla': 'وانیل بوربن',
    'damask rose': 'گل رز دمشقی',
    'woodsy notes': 'نت‌های چوبی',
    'tonka': 'لوبیا تونکا',
    'virginia cedar': 'چوب سدر ویرجینیا',
    'calabrian bergamot': 'برگاموت کالابریا',
    'madagascar vanilla': 'وانیل ماداگاسکار',
    'tangerine': 'نارنگی',
    'bulgarian rose': 'گل رز بلغار',
    'cloves': 'میخک',
    'cacao': 'کاکائو',
    'cocoa': 'کاکائو',
    'brazilian rosewood': 'چوب رز برزیلی',
    'may rose': 'گل رز مه',
    'litchi': 'لیچی',
    'juniper berries': 'berry عرعر',
    'spices': 'ادویه‌ها',
    'citron': 'سداب',
    'fruity notes': 'نت‌های میوه‌ای',
    'haitian vetiver': 'وتیور هائیتی',
    'vanille': 'وانیل',
    'black tea': 'چای سیاه',
    'ambrette (musk mallow)': 'آمبرت',
    'whipped cream': 'خامه زده',
    'vanilla absolute': 'وانیل مطلق',
    'ylang ylang': 'یلانگ‌یلانگ',
    'cassis': 'انگور فرنگی سیاه',
    'cypriol oil or nagarmotha': 'سیپریول',
    'peru balsam': 'بلسان پرو',
    'grasse rose': 'گل رز گراس',
    'iso e super': 'ایزو ای سوپر',
    'ambrofix™': 'آمبروفیکس',
    'palisander rosewood': 'چوب رز پالیساندر',
    'licorice': 'شیرین‌بیان',
    'tobacco leaf': 'برگ تنباکو',
    'oak': 'بلوط',
    'narcissus': 'نرگس',
    'sicilian lemon': 'لیمو سیسیلی',
    'atlas cedar': 'چوب سدر اطلس',
    'ozonic notes': 'نت‌های اوزونی',
    'bitter almond': 'بادام تلخ',
    'vanilla orchid': 'ارکیده وانیل',
    'indonesian patchouli leaf': 'برگ پچولی اندونزی',
    'amalfi lemon': 'لیمو آمالفی',
    'african orange flower': 'شکوفه پرتقال آفریقایی',
    'sicilian mandarin': 'نارنگی سیسیلی',
    'green apple': 'سیب سبز',
    'red apple': 'سیب قرمز',
    'ambergris tincture': 'تنتور عنبر خاکستری',
    'castoreum absolute': 'کاستوریوم مطلق',
    'musk deer': 'گوزن مشک',
    'deer musk': 'مشک گوزن',
    'laurel': 'غار',
    'bay leaf': 'برگ غار',
    'red berries notes': 'نت‌های توت قرمز',
    'pink grapefruit': 'گریپ‌فروت صورتی',
    'yellow mandarin': 'نارنگی زرد',
    'green mandarin': 'نارنگی سبز',
    'neroli oil': 'روغن نرولی',
    'bigarade': 'نارنج',
    'petitgrain bigarade': 'پتی‌گرین نارنج',
    'orange flower absolute': 'شکوفه پرتقال مطلق',
    'rose absolute': 'گل رز مطلق',
    'jasmine absolute': 'یاسمن مطلق',
    'tuberose absolute': 'مریم مطلق',
    'saffron tincture': 'تنتور زعفران',
    'leather notes': 'نت‌های چرمی',
    'suede notes': 'نت‌های جیری',
    'powdery iris': 'ایریس پودری',
    'blond tobacco': 'تنباکو روشن',
    'dark chocolate': 'شکلات تلخ',
    'white chocolate': 'شکلات سفید',
    'cotton flower': 'گل پنبه',
    'white amber': 'عنبر سفید',
    'black amber': 'عنبر سیاه',
    'blue amber': 'عنبر آبی',
    'pink amber': 'عنبر صورتی',
    'salted caramel': 'کارامل شور',
    'lemon blossom': 'شکوفه لیمو',
    'orange peel': 'پوست پرتقال',
    'lemon peel': 'پوست لیمو',
    'grapefruit peel': 'پوست گریپ‌فروت',
    'bergamot peel': 'پوست برگاموت',
    'mint leaf': 'برگ نعناع',
    'spearmint': 'نعناع سبز',
    'peppermint': 'نعناع فلفلی',
}

def main():
    src = F.read_text(encoding='utf-8')
    # isolate the notes object
    start = src.index('const notes = {')
    end = src.index('};', start) + 2
    block = src[start:end]
    existing = set(re.findall(r"'([^']+)':\s*'", block))
    # last entry currently has no trailing comma -> ensure one
    # find the last `'value'` before `};`
    new_lines = []
    added = 0
    for k, v in ADD.items():
        if k in existing:
            continue
        # escape single quotes inside value (none expected, but be safe)
        vv = v.replace("'", "\\'")
        new_lines.append(f"    '{k}': '{vv}'")
        added += 1
    if not new_lines:
        print('nothing to add (all keys exist)')
        return
    # ensure the line before `};` ends with a comma
    before_close = src[:end-2].rstrip()
    # remove a trailing comma if already there, then re-add uniformly
    if before_close.endswith(','):
        pass
    else:
        before_close += ','
    insertion = ',\n' + ',\n'.join(new_lines) + '\n'
    new_src = before_close + ' ' + insertion.strip('\n') + '\n' + src[end-2:]
    F.write_text(new_src, encoding='utf-8')
    print(f'added {added} note translations to {F}')

if __name__ == '__main__':
    main()
