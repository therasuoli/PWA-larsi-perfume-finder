/* Larsi Perfume Finder — application (v7.3 "Atelier Larsi"). Views, home rails, combobox search,
   catalogue grid, detail bottom-sheet with swipe-to-close, compare, wardrobe, lightbox, weather, agent chat.
   Data lives in repo.js (delta sync + IndexedDB), personal data in store.js, pure algorithms in algo.js. */
(function () {
  'use strict';
  const LPF = window.LPF, cfg = LPF.config, FA = LPF.fa, ST = LPF.store, S = ST.state, repo = LPF.repo;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const fa = FA.num;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = (n, cls = '') => `<svg class="ic ${cls}"><use href="#i-${n}"/></svg>`;
  const TITLE = 'لارسی | پیدا کردن عطر';
  const UNKNOWN_BRAND = 'نامشخص';
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ================= presentation vocabulary ================= */
  const FAM_LIQ = {
    // ── REAL Fragrantica families (the data's `family` values). Was missing these, so every
    //    family chip + mood button was gray (#999 fallback) for the ~30 real families. Colors
    //    match the olfactive character (floral→rose, oriental→amber, woody→brown, citrus→green). ──
    'Floral': '#C8648A', 'Floral Fruity': '#D67A8E', 'Floral Woody Musk': '#A8647A', 'Floral Aldehyde': '#B87898',
    'Oriental': '#9B5A3C', 'Oriental Vanilla': '#B5652D', 'Oriental Woody': '#7A4A2E', 'Oriental Spicy': '#A64828',
    'Woody': '#8A5A3B', 'Woody Aromatic': '#6A7A4E', 'Woody Spicy': '#8A4A3B', 'Woody Chypre': '#6B5A3E',
    'Chypre': '#7A6A3E', 'Citrus': '#8FAE2E', 'Citrus Aromatic': '#7A9E2E', 'Citrus Gourmand': '#B5AE2E',
    'Aromatic': '#5A8A68', 'Aromatic Aquatic': '#3A7A93', 'Aromatic Green': '#3F8A68', 'Aromatic Fruity': '#6A9E4E',
    'Leather': '#6B5B4A', 'Gourmand': '#A05A2D',
    // ── Legacy fictional Larsi labels (kept for backward-compat with any cached render). ──
    'Wood & Root': '#8A5A3B', 'White Bloom': '#D4A5B5', 'Petal Garden': '#C8648A', 'Sunlit Citrus': '#8FAE2E',
    'Green Leaf': '#3F8A68', 'Velvet Sweet': '#B5652D', 'Spice Route': '#A64828', 'Orchard Fruit': '#C24E3A',
    'Amber & Resin': '#C98A1E', 'Powder Veil': '#9B7FB8', 'Skin Musk': '#A08A6F', 'Smoke & Leather': '#6B5B4A',
    'Salt & Mineral': '#5B8CA3', 'Oud Court': '#5C3A6E'
  };
  const CONC_LEVEL = { 'eau-de-cologne': 22, 'eau-de-toilette': 20, 'eau-de-parfum': 12, parfum: 8, extrait: 4, elixir: 6 };
  const famLiq = f => FAM_LIQ[f] || '#999';
  const concLevel = c => (CONC_LEVEL[c] != null ? CONC_LEVEL[c] : 16);
  LPF.famLiq = famLiq; LPF.concLevel = concLevel; // shared with agent.js

  // Mood → [label, moodKey, fallbackFamilies]. moodKey drives moodScore ranking (cosine fit
  // against the perfume's 7-axis olfactive profile); fallbackFamilies is used for the chip color
  // AND as an inclusion fallback for perfumes whose accords didn't parse (so they still appear by
  // family when the mood fits). This replaces the old family-name-only match (which returned 0
  // for fictional labels) with score-based ranking.
  const MOODS = [
    ['آرام و تازه',   'calm',       ['Aromatic Aquatic', 'Aromatic Green', 'Floral Green', 'Citrus Aromatic']],
    ['عاشقانه',       'romantic',   ['Floral', 'Floral Woody Musk', 'Woody Floral Musk', 'Floral Aldehyde']],
    ['گرم و شبانه',   'warm-night', ['Oriental Vanilla', 'Oriental Woody', 'Oriental', 'Oriental Spicy']],
    ['شاداب',         'fresh',      ['Citrus Aromatic', 'Citrus Gourmand', 'Citrus', 'Aromatic Fruity']],
    ['رسمی و باوقار', 'formal',     ['Woody Aromatic', 'Woody Spicy', 'Woody', 'Leather', 'Woody Chypre']],
    ['شیرین',         'sweet',      ['Floral Fruity Gourmand', 'Floral Fruity', 'Oriental Vanilla', 'Citrus Gourmand']]
  ];
  // Brand → [flag, Persian country]. Expanded to cover the 312 owner-curated extraction brands
  // (the old map had ~50 entries, so most Middle Eastern houses — Rasasi, Swiss Arabian, Ard Al
  // Zaafaran, Maison Alhambra, Arabian Oud, Al Haramain… — showed no country in the country
  // filter/chips). Lookup is case-insensitive (countryOf below) because the data's `brand` field
  // is inconsistently cased ("PARIS CORNER" vs "Paris Corner").
  const COUNTRY = {
    // ── United Arab Emirates (امارات) ──
    'Armaf': ['🇦🇪', 'امارات'], 'Lattafa': ['🇦🇪', 'امارات'], 'Afnan': ['🇦🇪', 'امارات'], 'Ajmal': ['🇦🇪', 'امارات'],
    'Rasasi': ['🇦🇪', 'امارات'], 'Swiss Arabian': ['🇦🇪', 'امارات'], 'Ard Al Zaafaran': ['🇦🇪', 'امارات'],
    'Maison Alhambra': ['🇦🇪', 'امارات'], 'Fragrance World': ['🇦🇪', 'امارات'], 'Paris Corner': ['🇦🇪', 'امارات'],
    'Nabeel': ['🇦🇪', 'امارات'], 'Al Rehab': ['🇦🇪', 'امارات'], 'Ahmed Al Maghribi': ['🇦🇪', 'امارات'],
    'Emper': ['🇦🇪', 'امارات'], 'Zimaya': ['🇦🇪', 'امارات'], 'Orientica': ['🇦🇪', 'امارات'], 'Khalis': ['🇦🇪', 'امارات'],
    'Hind Al Oud': ['🇦🇪', 'امارات'], 'Oud Elite': ['🇦🇪', 'امارات'], 'Kayali': ['🇦🇪', 'امارات'],
    'Gulf Orchid': ['🇦🇪', 'امارات'], 'Al Fares': ['🇦🇪', 'امارات'], 'Bait Al Bakhoor': ['🇦🇪', 'امارات'],
    'Amaali': ['🇦🇪', 'امارات'], 'Arabiyat Prestige': ['🇦🇪', 'امارات'], 'Junaid Perfumes': ['🇦🇪', 'امارات'],
    'Ghawali': ['🇦🇪', 'امارات'], 'Arcadia': ['🇦🇪', 'امارات'], 'Enliven': ['🇦🇪', 'امارات'],
    'Widian': ['🇦🇪', 'امارات'], 'Perfumes Capital': ['🇦🇪', 'امارات'], 'Khadlaj': ['🇦🇪', 'امارات'],
    'Khadlaj Perfumes': ['🇦🇪', 'امارات'], 'Dumont': ['🇦🇪', 'امارات'],
    // ── Saudi Arabia (عربستان) ──
    'Arabian Oud': ['🇸🇦', 'عربستان'], 'Al Haramain': ['🇸🇦', 'عربستان'], 'Al Haramain Perfumes': ['🇸🇦', 'عربستان'],
    'Abdul Samad Al Qurashi': ['🇸🇦', 'عربستان'], 'Ibraheem Al Qurashi': ['🇸🇦', 'عربستان'],
    'Al Majed Oud': ['🇸🇦', 'عربستان'], 'Banafa For Oud': ['🇸🇦', 'عربستان'], 'Hamidi Oud': ['🇸🇦', 'عربستان'],
    'Assaf': ['🇸🇦', 'عربستان'], 'Gissah': ['🇸🇦', 'عربستان'], 'Dar Hamad': ['🇸🇦', 'عربستان'], 'Rave': ['🇸🇦', 'عربستان'],
    // ── Oman (عمان) ──
    'Amouage': ['🇴🇲', 'عمان'],
    // ── France (فرانسه) ──
    'Dior': ['🇫🇷', 'فرانسه'], 'Guerlain': ['🇫🇷', 'فرانسه'], 'Yves Saint Laurent': ['🇫🇷', 'فرانسه'],
    'Mancera': ['🇫🇷', 'فرانسه'], 'Ex Nihilo': ['🇫🇷', 'فرانسه'], 'Lalique': ['🇫🇷', 'فرانسه'], 'Montale': ['🇫🇷', 'فرانسه'],
    'Juliette Has a Gun': ['🇫🇷', 'فرانسه'], 'Memo Paris': ['🇫🇷', 'فرانسه'], 'Maison Margiela': ['🇫🇷', 'فرانسه'],
    'Maison Margiela Fragrances': ['🇫🇷', 'فرانسه'], 'Frédéric Malle': ['🇫🇷', 'فرانسه'], 'Frederic Malle': ['🇫🇷', 'فرانسه'],
    'Kilian': ['🇫🇷', 'فرانسه'], 'Kilian Paris': ['🇫🇷', 'فرانسه'], 'Mugler': ['🇫🇷', 'فرانسه'], 'Maison Crivelli': ['🇫🇷', 'فرانسه'],
    'Diptyque': ['🇫🇷', 'فرانسه'], 'Initio': ['🇫🇷', 'فرانسه'], 'Initio Parfums Prives': ['🇫🇷', 'فرانسه'],
    'Azzaro': ['🇫🇷', 'فرانسه'], 'Rabanne': ['🇫🇷', 'فرانسه'], 'Paco Rabanne': ['🇫🇷', 'فرانسه'],
    'Cartier': ['🇫🇷', 'فرانسه'], 'Caron': ['🇫🇷', 'فرانسه'], 'Parfums de Marly': ['🇫🇷', 'فرانسه'], 'Kenzo': ['🇫🇷', 'فرانسه'],
    'Jean Paul Gaultier': ['🇫🇷', 'فرانسه'], 'Givenchy': ['🇫🇷', 'فرانسه'], 'Chanel': ['🇫🇷', 'فرانسه'], 'Hermès': ['🇫🇷', 'فرانسه'],
    'Hermes': ['🇫🇷', 'فرانسه'], 'Lancôme': ['🇫🇷', 'فرانسه'], 'Lancome': ['🇫🇷', 'فرانسه'],
    'Chloe': ['🇫🇷', 'فرانسه'], 'Nina Ricci': ['🇫🇷', 'فرانسه'], 'Rochas': ['🇫🇷', 'فرانسه'], 'Lacoste': ['🇫🇷', 'فرانسه'],
    'Cacharel': ['🇫🇷', 'فرانسه'], 'Balmain': ['🇫🇷', 'فرانسه'], 'Guy Laroche': ['🇫🇷', 'فرانسه'], 'Lanvin': ['🇫🇷', 'فرانسه'],
    'Gres': ['🇫🇷', 'فرانسه'], 'Lolita Lempicka': ['🇫🇷', 'فرانسه'], 'Ted Lapidus': ['🇫🇷', 'فرانسه'], 'Cerruti': ['🇫🇷', 'فرانسه'],
    'Yves Rocher': ['🇫🇷', 'فرانسه'], "L'Occitane": ['🇫🇷', 'فرانسه'], 'Nuxe': ['🇫🇷', 'فرانسه'],
    'Annick Goutal': ['🇫🇷', 'فرانسه'], "Etat Libre d'Orange": ['🇫🇷', 'فرانسه'], "L'Artisan Parfumeur": ['🇫🇷', 'فرانسه'],
    'Jovoy Paris': ['🇫🇷', 'فرانسه'], 'Frapin': ['🇫🇷', 'فرانسه'], 'Parfums de Nicolai': ['🇫🇷', 'فرانسه'],
    'Liquides Imaginaires': ['🇫🇷', 'فرانسه'], 'Olfactive Studio': ['🇫🇷', 'فرانسه'], 'Maison Violet': ['🇫🇷', 'فرانسه'],
    'Isabey': ['🇫🇷', 'فرانسه'], 'Jean Patou': ['🇫🇷', 'فرانسه'], 'Lubin': ['🇫🇷', 'فرانسه'], 'Fragonard': ['🇫🇷', 'فرانسه'],
    'Molinard': ['🇫🇷', 'فرانسه'], 'Galimard': ['🇫🇷', 'فرانسه'], 'Sisley': ['🇫🇷', 'فرانسه'], 'Courreges': ['🇫🇷', 'فرانسه'],
    'Mizensir': ['🇫🇷', 'فرانسه'], 'Parfums Dusita': ['🇫🇷', 'فرانسه'], 'Amouroud': ['🇫🇷', 'فرانسه'],
    'Eris Parfums': ['🇫🇷', 'فرانسه'], 'Atelier des Ors': ['🇫🇷', 'فرانسه'], 'Franck Boclet': ['🇫🇷', 'فرانسه'],
    'Parfums de Rosine': ['🇫🇷', 'فرانسه'], 'Maison Tahite': ['🇫🇷', 'فرانسه'], 'Pierre Guillaume Paris': ['🇫🇷', 'فرانسه'],
    'Parfums MDCI': ['🇫🇷', 'فرانسه'], 'Maitre Parfumeur et Gantier': ['🇫🇷', 'فرانسه'],
    'Histoires de Parfums': ['🇫🇷', 'فرانسه'], "Parfum d'Empire": ['🇫🇷', 'فرانسه'], 'Atelier Cologne': ['🇫🇷', 'فرانسه'],
    'Boucheron': ['🇫🇷', 'فرانسه'], 'Van Cleef and Arpels': ['🇫🇷', 'فرانسه'], 'Maison Francis Kurkdjian': ['🇫🇷', 'فرانسه'],
    // ── Italy (ایتالیا) ──
    'Giorgio Armani': ['🇮🇹', 'ایتالیا'], 'Gucci': ['🇮🇹', 'ایتالیا'], 'Prada': ['🇮🇹', 'ایتالیا'], 'Acqua di Parma': ['🇮🇹', 'ایتالیا'],
    'Trussardi': ['🇮🇹', 'ایتالیا'], 'Versace': ['🇮🇹', 'ایتالیا'], 'Bvlgari': ['🇮🇹', 'ایتالیا'], 'Valentino': ['🇮🇹', 'ایتالیا'],
    'Salvatore Ferragamo': ['🇮🇹', 'ایتالیا'], 'Roberto Cavalli': ['🇮🇹', 'ایتالیا'], 'Missoni': ['🇮🇹', 'ایتالیا'],
    'Max Mara': ['🇮🇹', 'ایتالیا'], 'Gianfranco Ferre': ['🇮🇹', 'ایتالیا'], 'Laura Biagiotti': ['🇮🇹', 'ایتالیا'],
    'Etro': ['🇮🇹', 'ایتالیا'], 'Diesel': ['🇮🇹', 'ایتالیا'], 'Miu Miu': ['🇮🇹', 'ایتالیا'], 'Acqua dell Elba': ['🇮🇹', 'ایتالیا'],
    'Mazzolari': ['🇮🇹', 'ایتالیا'], 'Bois 1920': ['🇮🇹', 'ایتالیا'], 'Lorenzo Villoresi': ['🇮🇹', 'ایتالیا'],
    'Eau d Italie': ['🇮🇹', 'ایتالیا'], 'Carthusia': ['🇮🇹', 'ایتالیا'], 'Santa Maria Novella': ['🇮🇹', 'ایتالیا'],
    'Masque Milano': ['🇮🇹', 'ایتالیا'], 'Nobile 1942': ['🇮🇹', 'ایتالیا'], 'Giardini di Toscana': ['🇮🇹', 'ایتالیا'],
    'Laboratorio Olfattivo': ['🇮🇹', 'ایتالیا'], 'Antonio Alessandria': ['🇮🇹', 'ایتالیا'], 'Meo Fusciuni': ['🇮🇹', 'ایتالیا'],
    'Tiziana Terenzi': ['🇮🇹', 'ایتالیا'], 'Profumum Roma': ['🇮🇹', 'ایتالیا'], 'Acqua di Gioia': ['🇮🇹', 'ایتالیا'],
    'Xinu': ['🇮🇹', 'ایتالیا'], 'Bogue Profumo': ['🇮🇹', 'ایتالیا'], 'Sospiro': ['🇮🇹', 'ایتالیا'], 'Aquolina': ['🇮🇹', 'ایتالیا'],
    'Naj Oleari': ['🇮🇹', 'ایتالیا'], 'Cesare Paciotti': ['🇮🇹', 'ایتالیا'],
    // ── United Kingdom (بریتانیا) ──
    'Creed': ['🇬🇧', 'بریتانیا'], 'Burberry': ['🇬🇧', 'بریتانیا'], 'Clive Christian': ['🇬🇧', 'بریتانیا'], 'Dunhill': ['🇬🇧', 'بریتانیا'],
    'Boadicea the Victorious': ['🇬🇧', 'بریتانیا'], 'Jo Malone': ['🇬🇧', 'بریتانیا'], 'Jo Malone London': ['🇬🇧', 'بریتانیا'],
    "Penhaligon's": ['🇬🇧', 'بریتانیا'], 'Penhaligons': ['🇬🇧', 'بریتانیا'], 'Bentley': ['🇬🇧', 'بریتانیا'],
    'Atkinsons': ['🇬🇧', 'بریتانیا'], 'Ormonde Jayne': ['🇬🇧', 'بریتانیا'], 'Miller Harris': ['🇬🇧', 'بریتانیا'],
    'Jo Loves': ['🇬🇧', 'بریتانیا'], 'Illuminum': ['🇬🇧', 'بریتانیا'], 'Roja Parfums': ['🇬🇧', 'بریتانیا'],
    'Roja': ['🇬🇧', 'بریتانیا'], 'Floris': ['🇬🇧', 'بریتانیا'], 'Houbigant': ['🇬🇧', 'بریتانیا'],
    // ── United States (آمریکا) ──
    'Tom Ford': ['🇺🇸', 'آمریکا'], 'Calvin Klein': ['🇺🇸', 'آمریکا'], 'Ralph Lauren': ['🇺🇸', 'آمریکا'], 'Marc Jacobs': ['🇺🇸', 'آمریکا'],
    'Narciso Rodriguez': ['🇺🇸', 'آمریکا'], 'Clinique': ['🇺🇸', 'آمریکا'], 'Estée Lauder': ['🇺🇸', 'آمریکا'], 'Estee Lauder': ['🇺🇸', 'آمریکا'],
    'Carolina Herrera': ['🇺🇸', 'آمریکا'], 'Bond No 9': ['🇺🇸', 'آمریکا'], 'Elizabeth Arden': ['🇺🇸', 'آمریکا'],
    'Coach': ['🇺🇸', 'آمریکا'], 'Kate Spade': ['🇺🇸', 'آمریکا'], 'DKNY': ['🇺🇸', 'آمریکا'], 'Oscar de la Renta': ['🇺🇸', 'آمریکا'],
    'Vera Wang': ['🇺🇸', 'آمریکا'], 'Tory Burch': ['🇺🇸', 'آمریکا'], 'Juicy Couture': ['🇺🇸', 'آمریکا'], 'Aerin': ['🇺🇸', 'آمریکا'],
    'Imaginary Authors': ['🇺🇸', 'آمریکا'], 'DS and Durga': ['🇺🇸', 'آمریکا'], 'D S and Durga': ['🇺🇸', 'آمریکا'],
    'Arquiste': ['🇺🇸', 'آمریکا'], 'Phlur': ['🇺🇸', 'آمریکا'], 'Ellis Brooklyn': ['🇺🇸', 'آمریکا'], 'Commodity': ['🇺🇸', 'آمریکا'],
    'Maison Louis Marie': ['🇺🇸', 'آمریکا'], 'Henry Rose': ['🇺🇸', 'آمریکا'], 'Perry Ellis': ['🇺🇸', 'آمریکا'],
    'Guess': ['🇺🇸', 'آمریکا'], 'Nautica': ['🇺🇸', 'آمریکا'], 'Anna Sui': ['🇺🇸', 'آمریکا'], 'Halston': ['🇺🇸', 'آمریکا'],
    'Ariana Grande': ['🇺🇸', 'آمریکا'], 'Billie Eilish': ['🇺🇸', 'آمریکا'], 'Jennifer Lopez': ['🇺🇸', 'آمریکا'],
    'Britney Spears': ['🇺🇸', 'آمریکا'], 'Tommy Hilfiger': ['🇺🇸', 'آمریکا'], 'Tommy Bahama': ['🇺🇸', 'آمریکا'],
    'Abercrombie and Fitch': ['🇺🇸', 'آمریکا'], 'Bath and Body Works': ['🇺🇸', 'آمریکا'], "Victoria's Secret": ['🇺🇸', 'آمریکا'],
    'Victorias Secret': ['🇺🇸', 'آمریکا'], 'Mary Kay': ['🇺🇸', 'آمریکا'], 'Avon': ['🇺🇸', 'آمریکا'], 'Revlon': ['🇺🇸', 'آمریکا'],
    'Coty': ['🇺🇸', 'آمریکا'], 'Glossier': ['🇺🇸', 'آمریکا'], 'Sol de Janeiro': ['🇺🇸', 'آمریکا'], 'Dedcool': ['🇺🇸', 'آمریکا'],
    'KKW Fragrance': ['🇺🇸', 'آمریکا'], 'Fenty': ['🇺🇸', 'آمریکا'],
    // ── Germany / Switzerland / Spain (آلمان / سوئیس / اسپانیا) ──
    'Hugo Boss': ['🇩🇪', 'آلمان'], 'Montblanc': ['🇩🇪', 'آلمان'], 'Escada': ['🇩🇪', 'آلمان'], 'Joop': ['🇩🇪', 'آلمان'],
    'Jil Sander': ['🇩🇪', 'آلمان'], 'Maurer and Wirtz': ['🇩🇪', 'آلمان'], '4711': ['🇩🇪', 'آلمان'],
    'Davidoff': ['🇨🇭', 'سوئیس'], 'Byredo': ['🇸🇪', 'سوئد'], 'Puig': ['🇪🇸', 'اسپانیا'],
    'Antonio Banderas': ['🇪🇸', 'اسپانیا'], 'Tous': ['🇪🇸', 'اسپانیا'], 'Adolfo Dominguez': ['🇪🇸', 'اسپانیا'],
    // ── Turkey (ترکیه) ──
    'Nishane': ['🇹🇷', 'ترکیه'], 'Eyup Sabri Tuncer': ['🇹🇷', 'ترکیه'], 'Rebul': ['🇹🇷', 'ترکیه'],
    // ── Russia (روسیه) ──
    'Brocard': ['🇷🇺', 'روسیه'], 'Novaya Zarya': ['🇷🇺', 'روسیه'],
    // ── Japan (ژاپن) ──
    'Issey Miyake': ['🇯🇵', 'ژاپن'], 'Shiseido': ['🇯🇵', 'ژاپن'], 'Shiro': ['🇯🇵', 'ژاپن'], 'J Scent': ['🇯🇵', 'ژاپن'],
    'Hanae Mori': ['🇯🇵', 'ژاپن'], 'Nonfiction': ['🇯🇵', 'ژاپن'], 'Tamburins': ['🇯🇵', 'ژاپن'], 'Scent Library': ['🇯🇵', 'ژاپن'],
    // ── India (هند) ──
    'Fogg': ['🇮🇳', 'هند'], 'Wild Stone': ['🇮🇳', 'هند'], 'Skinn': ['🇮🇳', 'هند'], 'Kama Ayurveda': ['🇮🇳', 'هند'],
    'Junaid Jamshed': ['🇮🇳', 'هند'],
    // ── Australia / Brazil (استرالیا / برزیل) ──
    'Goldfield and Banks': ['🇦🇺', 'استرالیا'], 'Zoologist': ['🇦🇺', 'استرالیا'], 'Natura': ['🇧🇷', 'برزیل'],
    'O Boticario': ['🇧🇷', 'برزیل'], 'Granado': ['🇧🇷', 'برزیل'],
    // ── Netherlands (هلند) ──
    'Maison Tahite': ['🇫🇷', 'فرانسه']
  };
  const PAYLOAD_COUNTRY = { 'France': ['🇫🇷', 'فرانسه'], 'Italy': ['🇮🇹', 'ایتالیا'], 'Germany': ['🇩🇪', 'آلمان'], 'UAE': ['🇦🇪', 'امارات'], 'United Arab Emirates': ['🇦🇪', 'امارات'], 'USA': ['🇺🇸', 'آمریکا'], 'United States': ['🇺🇸', 'آمریکا'], 'UK': ['🇬🇧', 'بریتانیا'], 'United Kingdom': ['🇬🇧', 'بریتانیا'], 'Switzerland': ['🇨🇭', 'سوئیس'], 'Turkey': ['🇹🇷', 'ترکیه'], 'Japan': ['🇯🇵', 'ژاپن'], 'Oman': ['🇴🇲', 'عمان'], 'Sweden': ['🇸🇪', 'سوئد'], 'Saudi Arabia': ['🇸🇦', 'عربستان'], 'Spain': ['🇪🇸', 'اسپانیا'], 'Russia': ['🇷🇺', 'روسیه'], 'India': ['🇮🇳', 'هند'], 'Australia': ['🇦🇺', 'استرالیا'], 'Brazil': ['🇧🇷', 'برزیل'], 'Netherlands': ['🇳🇱', 'هلند'] };
  // Case-insensitive brand→country lookup. The data's `brand` field is inconsistently cased
  // ("PARIS CORNER" vs "Paris Corner"), so a direct COUNTRY[p.brand] lookup missed ~half the
  // brands. Build a lowercased index once; countryOf falls back to it when the record has no
  // explicit country/country_of_origin field (only 12 of ~4900 records do).
  const COUNTRY_CI = {};
  for (const [b, v] of Object.entries(COUNTRY)) COUNTRY_CI[b.toLowerCase()] = v;
  const countryOf = p => {
    const c = p.country || p.country_of_origin;
    if (typeof c === 'string' && PAYLOAD_COUNTRY[c]) return PAYLOAD_COUNTRY[c];
    if (p.brand && COUNTRY_CI[p.brand.toLowerCase()]) return COUNTRY_CI[p.brand.toLowerCase()];
    return null;
  };
  // v7.9.15: Hafez "fal" verses removed per user request.
  const WX_CODES = [[0, '☀️', 'آسمان صاف'], [1, '🌤️', 'کمی ابری'], [2, '⛅', 'نیمه‌ابری'], [3, '☁️', 'ابری'], [45, '🌫️', 'مه‌آلود'], [48, '🌫️', 'مه یخ‌زده'], [51, '🌦️', 'ریزش سبک'], [53, '🌦️', 'ریزش'], [55, '🌦️', 'ریزش سنگین'], [61, '🌧️', 'باران سبک'], [63, '🌧️', 'باران'], [65, '🌧️', 'باران سنگین'], [71, '❄️', 'بارش برف'], [73, '❄️', 'برف'], [75, '❄️', 'برف سنگین'], [80, '🌦️', 'رگبار'], [81, '🌦️', 'رگبار'], [82, '🌦️', 'رگبار شدید'], [95, '⛈️', 'طوفان'], [96, '⛈️', 'طوفان با تندر'], [99, '⛈️', 'طوفان شدید']];
  const wxCond = c => { for (const [code, ic, tx] of WX_CODES) if (c === code) return [ic, tx]; return ['🌤️', '—']; };
  const ADV = ['هوا بهاری است؛ عطرهای گلی و مرکباتی نرم‌تر می‌نشینند.', 'هوا گرم است؛ عطرهای سبک و معطر بهتر پخش می‌شوند.', 'هوا خنک است؛ عنبری و چوبی امروز ماندگارترند.', 'هوا سرد است؛ وقت عطرهای غلیظ و گرم است.'];
  const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

  /* ================= state ================= */
  let items = [], view = [], shown = 0, pageSize = 12;
  let live = [];
  const byId = new Map(), bySlug = new Map(), df = new Map();
  const idfMemo = new Map();
  let simCtx = null;
  const compare = new Set();
  const F = { q: '', family: '', famSet: null, mood: null, moodFamilies: null, conc: '', season: '', time: '', note: '', brand: '', country: '', chars: new Set(), fav: false, sort: 'popular' };
  const dom = {};
  let current = null;
  let sentinelIO = null;
  let brandOptions = [], noteOptions = [];
  const SEARCH_HISTORY_KEY = 'lpf:search-history';
  let searchHistory = [];
  try {
    const legacy = localStorage.getItem('lpf:search-history:7.1.1');
    if (legacy && !localStorage.getItem(SEARCH_HISTORY_KEY)) localStorage.setItem(SEARCH_HISTORY_KEY, legacy);
    searchHistory = JSON.parse(localStorage.getItem(SEARCH_HISTORY_KEY) || '[]').filter(x => typeof x === 'string').slice(0, 8);
  } catch { searchHistory = []; }

  /* ================= small utils ================= */
  const initials = b => String(b || '?').split(/[\s&-]+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const getP = id => byId.get(id);
  const rank = p => p.rank || 1e9;
  let toastTimer;
  function toast(msg, action) {
    const t = dom.toast; t.innerHTML = '';
    const span = document.createElement('span'); span.textContent = msg; t.append(span);
    if (action) { const b = document.createElement('button'); b.type = 'button'; b.textContent = action.label; b.onclick = action.run; t.append(b); }
    t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), action ? 6500 : 2400);
  }

  /* ================= matching, filtering, sorting ================= */
  /* Phase 4 — inverted index + tokenizer + typo tolerance. The old search did a linear
   * `p._s.includes(tok)` scan over every perfume for every token (O(n·blob) per render) with
   * no stop-word removal and no typo handling — a misspelled token returned 0. This builds a
   * token→Set<id> index in buildIndex() so search is O(tokens · set-intersection), drops FA/EN
   * stop-words, falls back to prefix matching (rose→roses) then Levenshtein≤2 for typos. */
  const STOP_WORDS = new Set(['the', 'a', 'an', 'and', 'or', 'of', 'for', 'to', 'in', 'on', 'at', 'by', 'with', 'de', 'la', 'le', 'et', 'du', 'des',
    'و', 'از', 'به', 'در', 'با', 'برای', 'که', 'این', 'آن', 'را', 'هم', 'است', 'بود', 'یک', 'خود', 'ها', 'های']);
  const tokenIndex = new Map();   // token → Set<perfumeId>
  function tokenize(s) {
    return FA.norm(s).split(' ').filter(t => t.length > 1 && !STOP_WORDS.has(t));
  }
  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n; if (!n) return m;
    if (Math.abs(m - n) > 2) return 99;   // early-out: length diff > 2 → can't be ≤ 2
    let prev = Array.from({ length: n + 1 }, (_, i) => i);
    for (let i = 1; i <= m; i++) {
      const curr = [i];
      for (let j = 1; j <= n; j++) curr.push(Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
      prev = curr;
    }
    return prev[n];
  }
  /** Query the inverted index. Returns a Set<id> (AND across tokens), or null = match-all.
   *  Per-token fallback chain: exact → prefix (rose→roses, oud→oudwood) → Levenshtein≤2 (typos). */
  function searchIds(q) {
    const tokens = tokenize(q);
    if (!tokens.length) return null;
    let result = null;
    for (const tok of tokens) {
      let ids = tokenIndex.get(tok);
      if (!ids) {
        ids = new Set();
        // Prefix fallback: tokens that start with the query token (or vice-versa) — handles
        // plurals + compound words without the cost of a full fuzzy scan.
        for (const [k, v] of tokenIndex) {
          if (k.length >= 3 && (k.startsWith(tok) || (tok.length >= 3 && tok.startsWith(k)))) for (const id of v) ids.add(id);
        }
        // Typo fallback: Levenshtein ≤ 2, only if prefix found nothing + token is ≥ 4 chars
        // (short tokens have too many near-neighbours). Capped scan: break once a few keys match.
        if (!ids.size && tok.length >= 4) {
          let scanned = 0, hits = 0;
          for (const [k, v] of tokenIndex) {
            if (++scanned > 20000) break;
            if (k.length >= 3 && levenshtein(k, tok) <= 2) { for (const id of v) ids.add(id); if (++hits > 30) break; }
          }
        }
      }
      result = result ? new Set([...result].filter(id => ids.has(id))) : ids;   // AND (intersect)
      if (!result.size) return result;
    }
    return result;
  }
  // Cache the last query result so matches() doesn't recompute per perfume. Invalidated on F.q change.
  let _qCache = { q: null, ids: null };
  function qIds() {
    if (_qCache.q !== F.q) { _qCache.q = F.q; _qCache.ids = F.q ? searchIds(F.q) : null; }
    return _qCache.ids;
  }

  function buildIndex() {
    byId.clear(); bySlug.clear(); df.clear(); idfMemo.clear(); simCtx = null; brandOptions = []; noteOptions = []; tokenIndex.clear(); _qCache = { q: null, ids: null };
    live = items.filter(p => !p.deleted);
    for (const p of items) {
      byId.set(p.id, p); if (!bySlug.has(p.slug)) bySlug.set(p.slug, p);
      if (!p.deleted) {
        const c = countryOf(p); p._country = c ? c[1] : '';
        for (const n of p.allNotes) { const k = n.toLowerCase(); df.set(k, (df.get(k) || 0) + 1); }
        // Phase 4: populate the inverted index (token → Set<id>) from the searchable blob.
        const toks = new Set(tokenize(p._s));
        for (const t of toks) { if (!tokenIndex.has(t)) tokenIndex.set(t, new Set()); tokenIndex.get(t).add(p.id); }
      }
    }
    brandOptions = [...new Set(live.map(p => p.brand).filter(Boolean))];
    noteOptions = [...new Set(live.flatMap(p => p.allNotes || []))];
  }
  function matches(p) {
    if (p.deleted) return false;
    if (S.disliked.has(p.id)) return false; // respect explicit "don't show" across browse/search too (was grid-only gap)
    if (F.fav && !S.favs.has(p.id)) return false;
    if (F.family) {
      if (F.family === '__uncategorized__') { if (p.family || p.family2) return false; }
      else if (p.family !== F.family && p.family2 !== F.family) return false;
    }
    if (F.famSet && F.famSet.size && ![...F.famSet].some(f => p.family === f || p.family2 === f)) return false;
    // Mood filter (Phase 2): a perfume fits a mood if its olfactive profile scores ≥ 0.35 cosine
    // against the mood's target vector, OR its family is in the mood's fallback list (covers
    // accord-less stubs). Results are then ranked by moodScore in computeView.
    if (F.mood) {
      const fits = LPF.algo.moodScore(p, F.mood) >= 0.35;
      const famOk = F.moodFamilies && (F.moodFamilies.has(p.family) || F.moodFamilies.has(p.family2));
      if (!fits && !famOk) return false;
    }
    if (F.conc && p.conc !== F.conc) return false;
    if (F.season && !(p.seasons || []).includes(F.season)) return false;
    if (F.time && !(p.times || []).includes(F.time)) return false;
    if (F.brand && p.brand !== F.brand) return false;
    if (F.country && p._country !== F.country) return false;
    if (F.chars.size) { const c = p.character || []; for (const x of F.chars) if (!c.includes(x)) return false; }
    if (F.note) { const n = FA.norm(F.note); if (!p._notesN.some(x => x.includes(n))) return false; }
    // Phase 4: inverted-index search (qIds) instead of the O(n·blob) linear substring scan.
    // qIds() returns null when the query has no meaningful tokens (all stop-words/empty) → match
    // all; otherwise a Set<id> (AND across tokens, with prefix + Levenshtein typo fallbacks).
    if (F.q) { const ids = qIds(); if (ids && !ids.has(p.id)) return false; }
    return true;
  }
  function relevance(p, q) {
    if (p._name === q) return 6;
    if (p._name.startsWith(q)) return 5;
    if (p._name.includes(q)) return 4;
    if (p._brand.startsWith(q)) return 3;
    if (p._brand.includes(q)) return 2;
    if (p._s.includes(q)) return 1.5;
    return 1;
  }
  function computeView() {
    const list = live.filter(matches);
    const q = FA.norm(F.q);
    // Mood ranking (Phase 2): when a mood is active, sort by moodScore desc (best fit first),
    // then by popularity. This is the score-based replacement for the old family-name filter.
    if (F.mood) {
      const m = F.mood;
      list.sort((a, b) => LPF.algo.moodScore(b, m) - LPF.algo.moodScore(a, m) || rank(a) - rank(b));
      return list;
    }
    const by = {
      popular: q ? (a, b) => relevance(b, q) - relevance(a, q) || rank(a) - rank(b) : (a, b) => rank(a) - rank(b),
      name: (a, b) => a.name.localeCompare(b.name, 'en'),
      year: (a, b) => (b.year || 0) - (a.year || 0) || rank(a) - rank(b),
      rating: (a, b) => (S.ratings[b.id] || 0) - (S.ratings[a.id] || 0) || rank(a) - rank(b)
    };
    return list.sort(by[F.sort] || by.popular);
  }

  /* ================= combobox (full keyboard pattern, aria-activedescendant) ================= */
  const comboboxes = [];
  function attachCombobox(inputId, panelId, buildRows) {
    const input = $('#' + inputId), panel = $('#' + panelId);
    if (!input || !panel) return;
    const state = { active: -1, rows: [] };
    const rowId = i => panelId + '-opt-' + i;
    function close() { panel.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); state.active = -1; state.rows = []; }
    function paint() {
      const rows = state.rows;
      panel.hidden = !rows.length;
      input.setAttribute('aria-expanded', String(!!rows.length));
      if (!rows.length) { input.removeAttribute('aria-activedescendant'); return; }
      panel.innerHTML = rows.map((r, i) => r.head
        ? `<div class="suggest-head">${esc(r.label)}</div>`
        : `<button type="button" role="option" aria-selected="${state.active === i}" id="${rowId(i)}" data-cb="${i}" style="--liq:${r.liq || '#999'}">${r.img ? `<span class="thumb thumb-img"><img src="${esc(r.img)}" alt="" loading="lazy" width="40" height="50" decoding="async" onerror="this.style.display='none'"><svg class="bottle" style="--liq:${r.liq || '#999'};--lv:8px" aria-hidden="true"><use href="#b"/></svg></span>` : r.av ? `<span class="thumb" aria-hidden="true">${esc(r.av)}</span>` : r.icon ? `<span class="thumb" aria-hidden="true">${r.icon}</span>` : ''}<span><b>${esc(r.label)}</b>${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span>${r.tag ? `<small class="tag">${esc(r.tag)}</small>` : ''}</button>`).join('');
      if (state.active >= 0) input.setAttribute('aria-activedescendant', rowId(state.active));
      else input.removeAttribute('aria-activedescendant');
    }
    const refresh = () => { state.rows = buildRows(input.value || '', state); state.active = -1; paint(); };
    input.addEventListener('input', refresh);
    input.addEventListener('focus', refresh);
    panel.addEventListener('pointerdown', e => { const b = e.target.closest('[data-cb]'); if (b) { e.preventDefault(); pick(+b.dataset.cb); } });
    function pick(i) { const r = state.rows[i]; if (!r || r.head) return; close(); r.run(r); }
    function move(d) {
      const selectable = state.rows.map(r => !r.head);
      if (!selectable.some(Boolean)) return;
      if (panel.hidden) refresh();
      do { state.active = (state.active + d + state.rows.length * 2) % state.rows.length; } while (state.rows[state.active] && state.rows[state.active].head);
      paint(); const el = $('#' + rowId(state.active)); if (el) el.scrollIntoView({ block: 'nearest' });
    }
    input.addEventListener('keydown', e => {
      if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
      else if (e.key === 'Home') { e.preventDefault(); state.active = 0; paint(); }
      else if (e.key === 'End') { e.preventDefault(); state.active = state.rows.length - 1; paint(); }
      else if (e.key === 'Escape') { e.preventDefault(); close(); }
      else if (e.key === 'Enter') {
        if (!panel.hidden && state.active >= 0) { e.preventDefault(); pick(state.active); }
        else if (input.id === 'hq' || input.id === 'q') { e.preventDefault(); commitSearch(input.value); }
        else close();
      }
    });
    document.addEventListener('click', e => { if (!e.target.closest('.search-wrap')) close(); });
    comboboxes.push({ input, close, refresh });
    return { close, refresh };
  }
  const closeAllComboboxes = () => comboboxes.forEach(c => c.close());
  function saveSearch(q) { const value = String(q || '').trim(); if (value.length < 2) return; searchHistory = [value, ...searchHistory.filter(x => FA.norm(x) !== FA.norm(value))].slice(0, 8); try { localStorage.setItem(SEARCH_HISTORY_KEY, JSON.stringify(searchHistory)); } catch { } }
  function suggestionRows(q) {
    const n = FA.norm(q); if (!n) return { products: [], brands: [], notes: [] };
    const tokens = n.split(/\s+/).filter(Boolean);
    const products = live.filter(p => tokens.every(t => p._s.includes(t))).sort((a, b) => relevance(b, n) - relevance(a, n) || rank(a) - rank(b)).slice(0, 5);
    const brands = brandOptions.filter(b => FA.norm(b).includes(n)).slice(0, 3);
    const notes = noteOptions.filter(x => FA.norm(x).includes(n)).slice(0, 3);
    return { products, brands, notes };
  }

  /* ================= media & cards ================= */
  const IMG_SIZES = '(max-width:640px) 46vw, (max-width:900px) 30vw, 22vw';
  function mediaHTML(p, idx, alt) {
    const url = repo.images.get(p);
    const eager = idx != null && idx < 4;
    const img = url ? `<img class="lpf-img" src="${esc(url)}" sizes="${IMG_SIZES}" alt="${esc(alt || '')}" width="320" height="400" decoding="async" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'} onload="this.classList.add('ready')" onerror="this.style.display='none'">` : '';
    return `<span class="media" style="--liq:${famLiq(p.family)}"><span class="ph"><svg class="bottle" style="--liq:${famLiq(p.family)};--lv:${concLevel(p.conc)}px" aria-hidden="true"><use href="#b"/></svg></span>${img}</span>`;
  }
  function cardHTML(p, idx) {
    const id = esc(p.id), fav = S.favs.has(p.id), cmp = compare.has(p.id);
    const meta = [FA.family(p.family), FA.concentration(p.conc), p.year || ''].filter(Boolean).join(' · ') || (p.nameFa || '');
    const rate = (p.longevity || p.sillage) ? Math.round(((p.longevity || 0) + (p.sillage || 0)) / ((p.longevity ? 1 : 0) + (p.sillage ? 1 : 0))) : 0;
    const stars = rate ? '★'.repeat(rate) + '☆'.repeat(5 - rate) : '';
    return `<article class="card" data-id="${id}" style="--liq:${famLiq(p.family)}">
      <button class="open" type="button" data-open="${id}" aria-label="${esc(p.brand + ' ' + p.name)}">${mediaHTML(p, idx)}<span class="brand-n">${esc(p.brand)}</span><span class="name">${esc(p.name)}</span><span class="meta">${esc(meta)}</span>${stars ? `<span class="rate">★<b>${rate.toFixed(1)}</b><span class="rate-stars">${stars}</span></span>` : ''}</button>
      <button class="fav" type="button" data-fav="${id}" aria-pressed="${fav}" aria-label="علاقه‌مندی">${icon('heart')}</button>
      <button class="act cmp2" type="button" data-cmp="${id}" aria-pressed="${cmp}" aria-label="افزودن به مقایسه">${icon('compare')}</button>
    </article>`;
  }
  const skeletons = n => Array.from({ length: n }, () => '<div class="card skeleton"><span class="media"></span><span class="line"></span><span class="line w55"></span></div>').join('');
  function appendMore() {
    const slice = view.slice(shown, shown + pageSize);
    dom.grid.insertAdjacentHTML('beforeend', slice.map((p, i) => cardHTML(p, shown + i)).join(''));
    shown += slice.length; dom.grid.setAttribute('aria-busy', 'false');
    dom.loadMore.hidden = shown >= view.length;
    markReadyImages(dom.grid);
    if (sentinelIO && shown < view.length) { const s = $('#sentinel'); sentinelIO.unobserve(s); sentinelIO.observe(s); }
  }
  // Mark already-complete (cached) images as 'ready' so the CSS opacity:0→1 fade-in doesn't
  // leave them invisible. Inline onload can miss cached images that completed during innerHTML
  // parsing (before the handler attached), so we re-check on the next frame + after 150ms to
  // catch anything that completed slightly after the synchronous post-render pass.
  const markReadyImages = root => {
    const check = () => $$('img.lpf-img:not(.ready)', root || document).forEach(i => { if (i.complete && i.naturalWidth) i.classList.add('ready'); });
    check();
    requestAnimationFrame(check);
    setTimeout(check, 150);
  };

  function render() {
    if (!live.length) return;
    view = computeView(); shown = 0;
    pageSize = Math.max(12, Math.max(1, Math.floor((dom.grid.clientWidth || 360) / 180)) * 4);
    dom.grid.innerHTML = '';
    if (!view.length) {
      const fallbackNotes = [...df.entries()].sort((a, b) => b[1] - a[1]).slice(0, 4).map(([n]) => n);
      dom.grid.innerHTML = `<div class="empty"><p>عطری با این مشخصات پیدا نشد. عبارت را کوتاه‌تر کن یا یکی از رایحه‌های پرموجودی را امتحان کن.</p><div class="chips" style="justify-content:center">${fallbackNotes.map(n => `<button class="chip" type="button" data-suggest-query="${esc(n)}">${esc(FA.note(n) || n)}</button>`).join('')}</div><button class="btn" type="button" data-reset>پاک‌کردن همه فیلترها</button></div>`;
      dom.loadMore.hidden = true; dom.grid.setAttribute('aria-busy', 'false');
    } else appendMore();
    dom.count.textContent = (activeFilterCount() || F.q) ? `${fa(view.length)} عطر پیدا شد (از ${fa(live.length)})` : `${fa(live.length)} عطر`;
    renderActiveChips(); renderFamChips(); updateFilterCounters();
  }
  const activeFilterCount = () => ['family', 'conc', 'season', 'time', 'brand', 'note', 'country'].filter(k => F[k]).length + (F.famSet ? 1 : 0) + (F.mood ? 1 : 0) + F.chars.size + (F.fav ? 1 : 0);
  function renderFamChips() {
    const fams = [undefined, ...new Set(live.flatMap(p => [p.family, p.family2]).filter(Boolean))];
    dom.famChips.innerHTML = fams.map(f => f === undefined
      ? `<button class="chip" type="button" data-f="" aria-pressed="${!F.family && !F.famSet}">همه</button>`
      : `<button class="chip" type="button" data-f="${esc(f)}" aria-pressed="${F.family === f}">${esc(FA.family(f))}</button>`).join('');
  }
  function renderActiveChips() {
    const chips = [];
    const add = (k, label) => chips.push(`<button class="chip" type="button" data-unset="${esc(k)}">${esc(label)} ✕</button>`);
    if (F.family) add('family', F.family === '__uncategorized__' ? 'بدون دسته' : FA.family(F.family));
    if (F.famSet && F.famSet.size) add('famSet', [...F.famSet].map(f => FA.family(f)).join(' + '));
    if (F.mood) { const m = MOODS.find(x => x[1] === F.mood); if (m) add('mood', m[0]); }
    if (F.conc) add('conc', FA.concentration(F.conc));
    if (F.season) add('season', FA.season(F.season));
    if (F.brand) add('brand', F.brand);
    if (F.country) add('country', F.country);
    if (F.note) add('note', 'نت: ' + F.note);
    F.chars.forEach(c => add('char:' + c, FA.char(c)));
    dom.activeChips.innerHTML = chips.join('');
  }

  /* ================= v8.4: filter + sort Bottom Sheets =================
     Replaces the inline #filterPanel + #sortSel select with two <dialog> bottom sheets.
     The chip groups (conc/season/brand) replace the old <select>s; family is duplicated
     inside the sheet for completeness (the outside #famChips stays as the quick row).
     State stays in the shared `F` object — matches()/computeView()/render() are unchanged. */
  const SORT_OPTIONS = [
    { v: 'popular', label: 'محبوب‌ترین' }, { v: 'name', label: 'نام عطر (A–Z)' },
    { v: 'year', label: 'جدیدترین سال' }, { v: 'rating', label: 'امتیاز من' }
  ];
  let _brandAll = [], _brandShown = 24;
  const setPressed = (root, attr, val) => { if (root) root.querySelectorAll('[' + attr + ']').forEach(b => b.setAttribute('aria-pressed', String(val === b.getAttribute(attr)))); };
  function renderSheetFam() {
    const el = $('#sheetFam'); if (!el) return;
    const fams = [undefined, ...new Set(live.flatMap(p => [p.family, p.family2]).filter(Boolean))];
    el.innerHTML = fams.map(f => f === undefined
      ? `<button class="chip" type="button" data-sfam="" aria-pressed="${!F.family && !F.famSet}">همه</button>`
      : `<button class="chip" type="button" data-sfam="${esc(f)}" aria-pressed="${F.family === f}">${esc(FA.family(f))}</button>`).join('');
  }
  function renderSheetConc() {
    const el = $('#sheetConc'); if (!el) return;
    const m = new Map(); live.forEach(p => { if (p.conc) m.set(p.conc, (m.get(p.conc) || 0) + 1); });
    const list = [...m].sort((a, b) => b[1] - a[1]).map(([c]) => c);
    el.innerHTML = `<button class="chip" type="button" data-sconc="" aria-pressed="${!F.conc}">همه</button>` + list.map(c => `<button class="chip" type="button" data-sconc="${esc(c)}" aria-pressed="${F.conc === c}">${esc(FA.concentration(c))}</button>`).join('');
  }
  function renderSheetSeason() {
    const el = $('#sheetSeason'); if (!el) return;
    el.innerHTML = `<button class="chip" type="button" data-sseason="" aria-pressed="${!F.season}">همه</button>` + SEASONS.map(s => `<button class="chip" type="button" data-sseason="${esc(s)}" aria-pressed="${F.season === s}">${esc(FA.season(s))}</button>`).join('');
  }
  function renderSheetBrand(filter) {
    const el = $('#sheetBrand'); if (!el) return;
    const q = FA.norm(filter || '');
    const filtered = q ? _brandAll.filter(b => FA.norm(b).includes(q)) : _brandAll;
    const shown = filtered.slice(0, _brandShown);
    el.innerHTML = `<button class="chip" type="button" data-sbrand="" aria-pressed="${!F.brand}">همه</button>` + shown.map(b => `<button class="chip" type="button" data-sbrand="${esc(b)}" aria-pressed="${F.brand === b}">${esc(b)}</button>`).join('');
    const more = $('#sheetBrandMore'); if (more) more.hidden = filtered.length <= shown.length;
  }
  function renderSortList() {
    const el = $('#sortList'); if (!el) return;
    el.innerHTML = SORT_OPTIONS.map(o => `<button type="button" role="radio" aria-checked="${F.sort === o.v}" data-sort="${o.v}"><svg class="ic"><use href="#i-check"/></svg><span>${esc(o.label)}</span></button>`).join('');
    const sl = $('#sortLabel'); if (sl) sl.textContent = (SORT_OPTIONS.find(o => o.v === F.sort) || SORT_OPTIONS[0]).label;
  }
  // Live count badge on the filter button + the sticky-footer "نمایش N عطر" + per-section counts.
  function updateFilterCounters() {
    const n = activeFilterCount();
    const badge = $('#filterBadge'); if (badge) { badge.hidden = !n; badge.textContent = fa(n); }
    const applyN = $('#filterApplyN'); if (applyN) applyN.textContent = fa(view.length);
    const set = (k, val) => { document.querySelectorAll('#filterAcc .acc-cnt').forEach(el => { if (el.dataset.cnt === k) el.textContent = val || ''; }); };
    set('family', F.family ? '۱' : (F.famSet && F.famSet.size ? fa(F.famSet.size) : ''));
    set('conc', F.conc ? '۱' : ''); set('season', F.season ? '۱' : '');
    set('brand', F.brand ? '۱' : ''); set('note', F.note ? '۱' : '');
    set('chars', F.chars.size ? fa(F.chars.size) : '');
  }
  function openFilterSheet() {
    const dlg = $('#dlgFilter'); if (!dlg || dlg.open) return;
    renderSheetFam(); renderSheetConc(); renderSheetSeason(); renderSheetBrand($('#sheetBrandSearch') && $('#sheetBrandSearch').value);
    updateFilterCounters();
    $('#filterBtn').setAttribute('aria-expanded', 'true');
    dlg.showModal(); document.body.classList.add('lock');
    setTimeout(() => { const c = $('#filterClose'); if (c) c.focus(); }, 60);
  }
  function closeFilterSheet() {
    const dlg = $('#dlgFilter'); if (!dlg || !dlg.open) return;
    dlg.close();
  }
  function openSortSheet() {
    const dlg = $('#dlgSort'); if (!dlg || dlg.open) return;
    renderSortList();
    $('#sortBtn').setAttribute('aria-expanded', 'true');
    dlg.showModal(); document.body.classList.add('lock');
    setTimeout(() => { const f = dlg.querySelector('[role="radio"]'); if (f) f.focus(); }, 60);
  }
  function closeSortSheet() {
    const dlg = $('#dlgSort'); if (!dlg || !dlg.open) return;
    dlg.close();
  }

  /* ================= views & navigation ================= */
  // Tracks whether the side menu is open, and which view is currently active.
  let menuOpen = false;
  // v8.5: on ≥1024px the side-menu is a persistent desktop sidebar (see responsive-desktop.css).
  // Any setMenu() call must keep it visible + accessible — never hidden/aria-hidden — and must
  // not lock body scroll or show the backdrop. Without this guard, navigating (go() → setMenu(false))
  // would set menu.hidden=true and hide the whole sidebar on desktop.
  const isDesktopShell = () => matchMedia('(min-width:1024px)').matches;
  function setMenu(open) {
    if (isDesktopShell()) {
      const menu = $('#sideMenu'), backdrop = $('#menuBackdrop');
      if (menu) { menu.hidden = false; menu.setAttribute('data-open', 'true'); menu.setAttribute('aria-hidden', 'false'); }
      if (backdrop) backdrop.hidden = true;
      document.body.classList.remove('lock');
      menuOpen = true;
      return;
    }
    menuOpen = open;
    const menu = $('#sideMenu'), backdrop = $('#menuBackdrop'), btn = $('#menuBtn');
    if (!menu || !backdrop || !btn) return;
    if (open) {
      menu.hidden = false;
      backdrop.hidden = false;
      // Force reflow so the transform transition runs (otherwise it would just appear without animating)
      void menu.offsetWidth;
      menu.setAttribute('data-open', 'true');
      menu.setAttribute('aria-hidden', 'false');
      backdrop.classList.add('show');
      btn.setAttribute('aria-expanded', 'true');
      document.body.classList.add('lock');
      // v8.2.1 audit (a11y, item 10): move focus INTO the drawer and remember the trigger
      // so it can be restored on close. Previously focus stayed on the hamburger, Tab
      // reached the page behind the drawer, and close never returned focus.
      menu._lastFocused = document.activeElement;
      const firstFocus = menu.querySelector('button, a[href]');
      if (firstFocus) firstFocus.focus();
    } else {
      menu.setAttribute('data-open', 'false');
      menu.setAttribute('aria-hidden', 'true');
      backdrop.classList.remove('show');
      btn.setAttribute('aria-expanded', 'false');
      document.body.classList.remove('lock');
      // Hide after the transition completes (280ms) to allow it to slide out
      setTimeout(() => { if (!menuOpen) { menu.hidden = true; backdrop.hidden = true; } }, 300);
      // Restore focus to the trigger that opened the menu (hamburger or bottom-nav "بیشتر").
      if (menu._lastFocused && typeof menu._lastFocused.focus === 'function') {
        try { menu._lastFocused.focus(); } catch (e) {}
        menu._lastFocused = null;
      }
    }
  }
  function go(v) {
    // v8.4: close any open filter/sort sheet when leaving the find view.
    closeFilterSheet(); closeSortSheet();
    $$('.view').forEach(e => e.classList.toggle('on', e.id === 'v-' + v));
    document.body.dataset.view = v; // v10.1: lets CSS hide the footer + tune layout per-view
    $$('nav.bnav button').forEach(b => { if (b.dataset.go === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    // Keep the side menu aria-current in sync too
    $$('.side-nav button[data-go]').forEach(b => { if (b.dataset.go === v) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    if (v === 'agent') agentView();
    if (v === 'ward') renderWardrobe();
    if (v === 'set') LPF.settings.refresh();
    if (v === 'about') LPF.settings.renderAbout && LPF.settings.renderAbout();
    if (v === 'identify') renderIdentifyView();
    // Close the side menu whenever a navigation happens
    if (menuOpen) setMenu(false);
    scrollTo(0, 0);
  }

  /* ================= home ================= */
  /* Helper: hide a section-block when its inner rail is empty (v7.6.1).
   * This prevents the large blank space that appears between the visible
   * content and the bottom navigation when a rail has no data. */
  function hideIfEmpty(railId, sectionEl) {
    const rail = $('#' + railId);
    if (!rail || !sectionEl) return;
    // Trim innerHTML of whitespace; treat empty string or only fallback <p> as "no content"
    const hasContent = rail.innerHTML.trim().length > 0 && !rail.querySelector('p.sub[style*="flex:none"]');
    sectionEl.hidden = !hasContent;
  }

  /* ================= v8.4: hero «perfume of the day» carousel =================
   * Replaces the decorative CSS bottle with a real-image glass card that crossfades
   * between 3 popular perfumes every 5s. Respects prefers-reduced-motion (no auto-rotate).
   * Falls back to the CSS bottle when no images are available. */
  let heroPotdTimer = null, heroPotdIdx = 0, heroPotdItems = [];
  function heroPotdSlideHTML(p, i) {
    const img = repo.images.get(p);
    const fam = FA.family(p.family) || p.familyFa || 'عطر';
    return `<article class="hero-slide" data-id="${esc(p.id)}" style="--liq:${famLiq(p.family)}" ${i === 0 ? 'data-on' : ''} role="button" tabindex="0" aria-hidden="${i === 0 ? 'false' : 'true'}" aria-label="${esc(p.brand + ' ' + p.name + ' — ' + fam)}">
      <div class="hero-slide-img"><img class="lpf-img" src="${esc(img)}" alt="${esc(p.name)}" width="320" height="400" decoding="async" ${i === 0 ? 'fetchpriority="high"' : 'loading="lazy"'} onload="this.classList.add('ready')" onerror="this.style.display='none'"></div>
      <div class="hero-slide-info"><b class="name">${esc(p.name)}</b><span class="brand-n">${esc(p.brand)}</span><span class="meta">${esc(fam)}</span><span class="hero-slide-cta">دیدن عطر ←</span></div>
    </article>`;
  }
  function showHeroPotdSlide(i) {
    $$('#heroPotd .hero-slide').forEach((s, idx) => { s.toggleAttribute('data-on', idx === i); s.setAttribute('aria-hidden', idx === i ? 'false' : 'true'); });
    // v11: keep the indicator dots in sync with the active slide
    $$('#heroPotd .hero-dots i').forEach((d, idx) => d.classList.toggle('on', idx === i));
  }
  function renderHeroPotd() {
    const el = $('#heroPotd'); if (!el) return;
    clearInterval(heroPotdTimer); heroPotdTimer = null;
    // v11: badge is injected here (innerHTML below replaces the static markup) — single spark badge,
    // the old overlapping second badge is gone; dots indicate the active slide instead.
    const badge = `<span class="hero-badge one"><svg class="ic"><use href="#i-spark"/></svg> <b>رایحه پیشنهادی</b></span>`;
    if (!live.length) { el.classList.add('fallback'); el.innerHTML = badge + '<div class="larsi-bottle" aria-hidden="true"><span class="bottle-label">LARSI</span></div>'; return; }
    // v10.1: local-calendar day seed (YYYY-MM-DD in the user's timezone) → stable throughout one
    // local day + flips at LOCAL midnight (not 03:30 UTC). Same pick across refreshes; new day → new pick.
    const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || undefined });
    let hh = 2166136261; for (let i = 0; i < todayKey.length; i++) { hh ^= todayKey.charCodeAt(i); hh = Math.imul(hh, 16777619); }
    const daySeed = (hh >>> 0);
    const candidates = live.filter(p => !p.deleted && !S.disliked.has(p.id) && repo.images.get(p)).sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9)).slice(0, 60);
    const want = Math.min(3, candidates.length);
    const start = want ? daySeed % candidates.length : 0;
    heroPotdItems = [];
    const taken = new Set();
    for (let i = 0; heroPotdItems.length < want && i < candidates.length * 2; i++) {
      let idx = (start + i * (1 + (daySeed % 5))) % candidates.length;
      if (taken.has(idx)) { for (let j = 1; j < candidates.length; j++) { const k = (idx + j) % candidates.length; if (!taken.has(k)) { idx = k; break; } } }
      if (taken.has(idx)) break;
      taken.add(idx); heroPotdItems.push(candidates[idx]);
    }
    el.classList.toggle('fallback', !heroPotdItems.length);
    if (!heroPotdItems.length) { el.innerHTML = badge + '<div class="larsi-bottle" aria-hidden="true"><span class="bottle-label">LARSI</span></div>'; return; }
    el.innerHTML = badge + heroPotdItems.map((p, i) => heroPotdSlideHTML(p, i)).join('')
      + `<div class="hero-dots" aria-hidden="true">${heroPotdItems.map((_, i) => `<i class="${i === 0 ? 'on' : ''}"></i>`).join('')}</div>`;
    heroPotdIdx = 0; showHeroPotdSlide(0);
    markReadyImages(el);
    el.onclick = e => { const s = e.target.closest('[data-id]'); if (s) openDetail(s.dataset.id); };
    el.onkeydown = e => { const s = e.target.closest('[data-id]'); if (s && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); openDetail(s.dataset.id); } };
    if (heroPotdItems.length > 1 && !reduced()) heroPotdTimer = setInterval(() => { heroPotdIdx = (heroPotdIdx + 1) % heroPotdItems.length; showHeroPotdSlide(heroPotdIdx); }, 5000);
  }

  function renderHome() {
    // v8.4: hero shows a real «perfume of the day» carousel (was a decorative CSS bottle).
    renderHeroPotd();
    // Make sure the hero search box starts empty on every home render.
    const hq = $('#hq'); if (hq) hq.value = '';
    const hqClear = $('#hqClear'); if (hqClear) hqClear.hidden = true;

    $('#moods').innerHTML = MOODS.map(([label, key, fams], i) => `<button class="mood" type="button" data-mood="${i}" aria-pressed="${F.mood === key}" style="--liq:${famLiq(fams[0])}">${esc(label)}</button>`).join('') + `<button class="mood ghost2" type="button" id="giftBtn" style="background:transparent;color:var(--ink);border:1px solid var(--line)">${icon('spark')}هدیه می‌خواهم</button>`;
    const giftBtn = $('#giftBtn'); if (giftBtn) giftBtn.addEventListener('click', giftGuide);

    /* ---- NEWEST rail ---- */
    const newestSection = $('#newestSection');
    const withYear = live.filter(p => p.year).sort((a, b) => b.year - a.year).slice(0, 6);
    if (withYear.length) {
      $('#newest').innerHTML = withYear.map(p => `<div class="rail-item">${cardHTML(p, 99)}<p class="sub" style="text-align:center;margin:6px 0 0">عرضه ${fa(p.year)}</p></div>`).join('');
      if (newestSection) newestSection.hidden = false;
      // v10.1: show the real catalogue build timestamp so users see WHEN the bank was last refreshed
      // (the catalogue is bundled JSON — it updates only when the data pipeline commits a rebuild).
      const upd = $('#newestUpdated');
      if (upd) {
        const wm = (repo.catalog && repo.catalog.meta && repo.catalog.meta.watermark) || '';
        try {
          const d = wm ? new Date(wm) : null;
          upd.textContent = d && !isNaN(d) ? 'آخرین به‌روزرسانی بانک: ' + d.toLocaleDateString('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }) : '';
        } catch { upd.textContent = ''; }
      }
    } else if (newestSection) {
      newestSection.hidden = true;   // hide the whole section-block, not just the rail
    }

    /* ---- BRANDS rail ---- */
    const brandsSection = $('#brandsSection');
    const brandCounts = new Map();
    live.forEach(p => { if (p.brand !== UNKNOWN_BRAND && /^[A-Za-z0-9À-ÿ'&.\- ]+$/.test(p.brand)) brandCounts.set(p.brand, (brandCounts.get(p.brand) || 0) + 1); });
    const brandList = [...brandCounts].sort((a, b) => b[1] - a[1]).slice(0, 20);
    if (brandList.length) {
      $('#brands').innerHTML = brandList.map(([b, c]) => `<button class="bx" type="button" data-brand="${esc(b)}"><span class="av">${esc(initials(b))}</span><b>${esc(b)}</b><span>${fa(c)} عطر</span></button>`).join('');
      if (brandsSection) brandsSection.hidden = false;
    } else if (brandsSection) {
      brandsSection.hidden = true;
    }

    /* ---- COUNTRIES rail ---- */
    const countriesSection = $('#countriesSection');
    const cCounts = new Map();
    live.forEach(p => { const c = countryOf(p); if (c) cCounts.set(c[1], (cCounts.get(c[1]) || 0) + 1); });
    const countryList = [...cCounts].sort((a, b) => b[1] - a[1]);
    if (countryList.length) {
      $('#countries').innerHTML = countryList.map(([c, n]) => {
        const entry = Object.values(COUNTRY).find(v => v[1] === c) || ['🌍', c];
        return `<button class="bx cx" type="button" data-country="${esc(c)}"><span class="av" aria-hidden="true">${entry[0]}</span><b>${esc(c)}</b><span>${fa(n)} عطر</span></button>`;
      }).join('');
      if (countriesSection) countriesSection.hidden = false;
    } else if (countriesSection) {
      countriesSection.hidden = true;
    }

    /* ---- FAMILIES rail (v7.6.1: fall back to Persian familyFa when English family is absent) ----
       The Supabase rows currently store Persian family names (family_fa) but not the
       English family keys that the PWA palette uses. To avoid showing an empty rail,
       we group by whichever field is present. When grouping by familyFa, the chip
       click will search for that Persian name instead of filtering by family. */
    const famsSection = $('#famsSection');
    const famCounts = new Map();
    live.forEach(p => {
      const fams = [...new Set([p.family, p.family2, p.familyFa].filter(Boolean))];
      fams.forEach(f => famCounts.set(f, (famCounts.get(f) || 0) + 1));
    });
    const famList = [...famCounts].sort((a, b) => b[1] - a[1]).slice(0, 14);
    if (famList.length) {
      $('#fams').innerHTML = famList.map(([f, c], i) => {
        // Display the Persian name when available, otherwise the English key
        const label = FA.family(f) || f;
        return `<button class="fam" type="button" data-fam="${esc(f)}" style="--liq:${famLiq(f)}"><svg class="bottle" style="--liq:${famLiq(f)};--lv:${6 + i * 2.2}px" aria-hidden="true"><use href="#b"/></svg><b>${esc(label)}</b><span>${fa(c)} عطر</span></button>`;
      }).join('');
      if (famsSection) famsSection.hidden = false;
    } else if (famsSection) {
      famsSection.hidden = true;
    }

    /* ---- WEATHER rail (rendered by renderWeatherRail; section hidden if empty) ---- */
    renderWeatherRail();
    const wrailSection = $('#wrailSection');
    if (wrailSection) {
      // Defer the empty check until after renderWeatherRail has populated #wrail
      setTimeout(() => {
        const wrail = $('#wrail');
        if (wrailSection) wrailSection.hidden = !(wrail && wrail.innerHTML.trim().length > 0);
      }, 50);
    }

    /* ---- v7.7: "Because you liked" rail (only if user has favourites) ---- */
    renderBecauseYouLiked();

    /* ---- v7.7: "Trending now" rail ---- */
    renderTrendingNow();

    ['newest', 'brands', 'countries', 'wrail', 'fams'].forEach(id => { const el = $('#' + id); if (el && !el.parentElement.hidden) autoplay(el); });
    markReadyImages($('#v-home'));

    /* ---- v7.9.5: Daily slider removed per user request ---- */
  }

  /* ================= v7.9.4: Perfume Of The Day slider =================
   * Picks 6 perfumes deterministically per day (rotates daily), renders them
   * into a horizontal snap slider with prev/next arrows and dot indicators.
   * Larger cards than the rail for a gallery feel on desktop. */
  let potdIdx = 0, potdItems = [], potdVp = null;
  function pickPerfumeOfTheDay() {
    if (!live.length) return [];
    // v10.1: use the user's LOCAL calendar day (YYYY-MM-DD in their timezone) as the day key, so the
    // pick is stable throughout one local day + flips at LOCAL midnight — not at 03:30 UTC. The old
    // Date.now()/86400000 math changed the day at UTC midnight = 03:30 in Iran, so a refresh near
    // midnight could flip the pick. Stable across refreshes within the same local day; a new local
    // day → a new pick. Falls back to the catalogue if no valid candidates.
    const tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || undefined;
    const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: tz }); // YYYY-MM-DD, local
    let h = 2166136261; // FNV-1a 32-bit hash of the date string → per-day seed
    for (let i = 0; i < todayKey.length; i++) { h ^= todayKey.charCodeAt(i); h = Math.imul(h, 16777619); }
    const daySeed = (h >>> 0);
    // Prefer perfumes that have images and a known family, ranked by popularity.
    const candidates = live
      .filter(p => !p.deleted && !S.disliked.has(p.id))
      .filter(p => repo.images.get(p) || p.family)
      .sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9));
    const top = candidates.slice(0, Math.min(candidates.length, 60));
    if (!top.length) return [];
    // v10.1: date-seeded rotation — a per-day start offset + a per-day stride (1..7) so the same
    // window doesn't repeat on a short cycle. Dedup-safe via a taken-Set + linear probe.
    const want = Math.min(6, top.length);
    const start = daySeed % top.length;
    const stride = 1 + (daySeed % 7);
    const picked = []; const taken = new Set();
    for (let i = 0; picked.length < want && i < top.length * 2; i++) {
      let idx = (start + i * stride) % top.length;
      if (taken.has(idx)) { for (let j = 1; j < top.length; j++) { const k = (idx + j) % top.length; if (!taken.has(k)) { idx = k; break; } } }
      if (taken.has(idx)) break;
      taken.add(idx); picked.push(top[idx]);
    }
    return picked;
  }
  function potdCardHTML(p, i) {
    const id = esc(p.id);
    const liq = famLiq(p.family);
    const famLabel = FA.family(p.family) || p.familyFa || 'عطر';
    const mainImg = repo.images.get(p);
    const badge = i === 0 ? `<span class="badge-day">امروز</span>` : '';
    const imgTag = mainImg
      ? `<img class="lpf-img" src="${esc(mainImg)}" sizes="(max-width:640px) 64vw, (max-width:900px) 30vw, 30vw" alt="${esc(p.name)}" width="320" height="400" decoding="async" loading="${i < 3 ? 'eager' : 'lazy'}" ${i < 3 ? 'fetchpriority="high"' : ''} onload="this.classList.add('ready')" onerror="this.style.display='none'">`
      : '';
    return `<article class="pdot-card" data-id="${id}" tabindex="0" style="--liq:${liq}" role="button" aria-label="${esc(p.brand + ' ' + p.name)}">
      ${badge}
      <div class="stage">
        <div class="hero-d">${bottleHTML(p)}${imgTag}</div>
      </div>
      <div class="body">
        <h3>${esc(p.name)}</h3>
        <span class="meta">${esc(p.brand)} · ${esc(famLabel)}${p.year ? ' · ' + fa(p.year) : ''}</span>
      </div>
    </article>`;
  }
  function potdUpdateDots() {
    if (!potdVp) return;
    const cards = $$('article.pdot-card', potdVp);
    if (!cards.length) return;
    const vpLeft = potdVp.scrollLeft, vpRight = vpLeft + potdVp.clientWidth;
    let active = 0, bestDist = Infinity;
    cards.forEach((c, i) => {
      const cLeft = c.offsetLeft - potdVp.offsetLeft, cRight = cLeft + c.offsetWidth;
      const center = (Math.max(cLeft, vpLeft) + Math.min(cRight, vpRight)) / 2;
      const dist = Math.abs(center - (vpLeft + vpRight) / 2);
      if (dist < bestDist) { bestDist = dist; active = i; }
    });
    potdIdx = active;
    const dots = $('#potdDots');
    if (dots) dots.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-selected', i === active ? 'true' : 'false'));
    const prev = $('#potdPrev'), next = $('#potdNext');
    if (prev) prev.disabled = active === 0;
    if (next) next.disabled = active >= cards.length - 1;
  }
  function potdScrollTo(i) {
    if (!potdVp) return;
    const cards = $$('article.pdot-card', potdVp);
    const c = cards[i];
    if (!c) return;
    potdVp.scrollTo({ left: c.offsetLeft - potdVp.offsetLeft, behavior: reduced() ? 'auto' : 'smooth' });
  }
  function renderPerfumeOfTheDay() {
    const track = $('#potdTrack'), vp = $('#potdViewport'), section = $('#potdSection');
    if (!track || !vp || !section) return;
    potdItems = pickPerfumeOfTheDay();
    if (!potdItems.length) { section.hidden = true; return; }
    section.hidden = false;
    track.innerHTML = potdItems.map((p, i) => potdCardHTML(p, i)).join('');
    const dots = $('#potdDots');
    if (dots) dots.innerHTML = potdItems.map((_, i) => `<button type="button" role="tab" aria-selected="${i === 0 ? 'true' : 'false'}" aria-label="عطر ${fa(i + 1)}"></button>`).join('');
    potdVp = vp;
    potdIdx = 0;
    potdUpdateDots();
    markReadyImages(track);
    // Click → open detail; dots → scroll; arrows → scroll by one card.
    track.onclick = e => { const c = e.target.closest('article.pdot-card'); if (c && c.dataset.id) openDetail(c.dataset.id); };
    track.onkeydown = e => {
      const c = e.target.closest('article.pdot-card');
      if (!c) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(c.dataset.id); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); potdScrollTo(Math.max(0, potdIdx - 1)); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); potdScrollTo(Math.min(potdItems.length - 1, potdIdx + 1)); }
    };
    const prev = $('#potdPrev'), next = $('#potdNext');
    if (prev) prev.onclick = () => potdScrollTo(Math.max(0, potdIdx - 1));
    if (next) next.onclick = () => potdScrollTo(Math.min(potdItems.length - 1, potdIdx + 1));
    if (dots) dots.onclick = e => { const b = e.target.closest('button'); if (b) potdScrollTo([...dots.children].indexOf(b)); };
    vp.onscroll = () => { clearTimeout(vp._t); vp._t = setTimeout(potdUpdateDots, 80); };
  }

  /* ================= v7.7: Smart recommendation rails ================= */
  function renderBecauseYouLiked() {
    const el = $('#likedRail');
    if (!el) return;
    const likedIds = [...S.favs];
    if (likedIds.length < 1) { el.parentElement.hidden = true; return; }
    // Build similarity context once
    if (!simCtx) simCtx = LPF.algo.similarContext(items);
    const results = LPF.recommend.becauseYouLiked(likedIds.slice(0, 5), items, simCtx, { maxResults: 10, disliked: S.disliked });
    if (!results.length) { el.parentElement.hidden = true; return; }
    el.parentElement.hidden = false;
    el.innerHTML = results.map(({ p, score, reasons }) => `
      <div class="rail-item">${cardHTML(p, 99)}<p class="sub" style="text-align:center;margin:6px 0 0;font-size:.7rem;color:var(--acc)">${esc(reasons[0] || '')}</p></div>
    `).join('');
    markReadyImages(el);
    autoplay(el);
  }

  function renderTrendingNow() {
    const el = $('#trendingRail');
    if (!el) return;
    const results = LPF.recommend.trendingNow(items, { maxResults: 6 });
    if (!results.length) { el.parentElement.hidden = true; return; }
    el.parentElement.hidden = false;
    el.innerHTML = results.map(({ p, reasons }) => `
      <div class="rail-item">${cardHTML(p, 99)}<p class="sub" style="text-align:center;margin:6px 0 0;font-size:.7rem;color:var(--mut)">${esc(reasons[0] || 'محبوب')}</p></div>
    `).join('');
    markReadyImages(el);
    autoplay(el);
  }

  /* ================= IDENTIFY view (v7.6 new feature) ================= */
  /* State for the identify flow */
  const idState = { busy: false, lastResult: null };
  function renderIdentifyView() {
    // Reset the upload zone to its initial state
    const drop = $('#idDrop'), result = $('#idResult'), best = $('#idBest'), others = $('#idOthers'), similar = $('#idSimilar');
    if (drop) drop.hidden = false;
    if (result) result.hidden = true;
    if (best) best.hidden = true;
    if (others) others.hidden = true;
    if (similar) similar.hidden = true;
  }
  // Show the chosen image as a preview WITHOUT auto-running the AI. The user confirms the
  // photo first, then taps «شناسایی». Separating pick from run avoids wasted AI calls on a
  // photo the user picked by mistake, and gives a clear place for the «حذف / انتخاب دوباره» button.
  function showIdentifyPreview(file) {
    if (!file) return;
    const drop = $('#idDrop'), result = $('#idResult');
    if (!drop || !result) return;
    idState.file = file;
    idState.lastResult = null;
    const preview = $('#idPreview');
    if (preview) {
      try { if (preview.src && String(preview.src).startsWith('blob:')) URL.revokeObjectURL(preview.src); } catch {}
      preview.src = URL.createObjectURL(file);
    }
    result.hidden = false;
    drop.hidden = true;
    const analysis = $('#idAnalysis');
    if (analysis) analysis.innerHTML = `<p class="hint" style="margin:6px 0">عکس آماده است؛ برای شروع شناسایی «شناسایی» را بزن.</p>`;
    const best = $('#idBest'), others = $('#idOthers'), similar = $('#idSimilar');
    if (best) best.hidden = true;
    if (others) others.hidden = true;
    if (similar) similar.hidden = true;
  }
  // Persian error panel for every failure mode (offline, too-large, invalid format, blurry,
  // non-perfume, out-of-bank, load-failed). Always offers «تلاش دوباره» + «جستجوی دستی».
  function identifyErrorHTML(error, message) {
    const titles = {
      'offline': 'اتصال اینترنت قطع است', 'too-large': 'فایل بیش از حد بزرگ است',
      'unsupported-format': 'فرمت پشتیبانی نمی‌شود', 'not-image': 'فایل تصویر نیست',
      'too-small': 'فایل خراب است', 'load-failed': 'بارگذاری تصویر ناموفق بود',
      'no-colour': 'تشخیص رنگ ناموفق بود', 'no-match': 'تشخیص داده نشد', 'error': 'خطا در تحلیل'
    };
    const hints = {
      'offline': 'شناسایی هوشمند نیاز به اینترنت دارد. بعد از اتصال دوباره تلاش کن یا از جستجوی دستی استفاده کن.',
      'too-large': 'عکس کوچک‌تر یا فشرده‌شده (زیر ۸ مگابایت) انتخاب کن.',
      'unsupported-format': 'فقط فرمت‌های JPG، PNG یا WEBP مجاز هستند.',
      'not-image': 'فایل باید تصویر باشد.',
      'too-small': 'فایل خیلی کوچک یا خراب است؛ عکس دیگری امتحان کن.',
      'load-failed': 'عکس دیگری با نور بهتر امتحان کن.',
      'no-colour': 'عکس با نور طبیعی و از روبرو امتحان کن.',
      'no-match': 'ممکن است عکس تار باشد، بطری از زاویهٔ غیر روبرو باشد، یا عطر در بانک ما نباشد. عکس با نور طبیعی و از روبرو امتحان کن.',
      'error': 'عکس دیگری امتحان کن یا از جستجوی دستی استفاده کن.'
    };
    const hint = hints[error] || (message || 'عکس دیگری امتحان کن یا از جستجوی دستی استفاده کن.');
    const title = titles[error] || 'خطا در تحلیل';
    return `<h3>${esc(title)}</h3>
      ${message && !hints[error] ? `<p class="muted">${esc(message)}</p>` : ''}
      <p class="hint">${esc(hint)}</p>
      <div class="acts id-error-actions">
        <button class="btn pri" type="button" id="idRetry"><svg class="ic"><use href="#i-refresh"/></svg><span>تلاش دوباره</span></button>
        <button class="btn ghost" type="button" id="idManual"><svg class="ic"><use href="#i-find"/></svg><span>جستجوی دستی</span></button>
      </div>`;
  }
  async function runIdentify() {
    const file = idState.file;
    if (!file || idState.busy) return;
    idState.busy = true;
    const analysis = $('#idAnalysis');
    if (analysis) analysis.innerHTML = `<h3>در حال تحلیل هوشمند تصویر…</h3>
      <p class="hint">تصویر برای شناسایی به هوش مصنوعی ارسال می‌شود ولی ذخیره نمی‌گردد.</p>
      <div class="dots"><i></i><i></i><i></i></div>`;
    const best = $('#idBest'), others = $('#idOthers'), similar = $('#idSimilar');
    if (best) best.hidden = true;
    if (others) others.hidden = true;
    if (similar) similar.hidden = true;
    try {
      // Build catalogue hints for the AI (brand + name pairs)
      LPF._catalogueHints = live.slice(0, 500).map(p => ({ brand: p.brand, name: p.name }));
      const res = await LPF.identify.identify(file, live, { maxResults: 6, useAI: true });
      idState.lastResult = res;
      renderIdentifyResult(res);
    } catch (e) {
      // v10.1: never show '[object Object]' — coerce via safeText (e may be an object/Error).
      const msg = (LPF.ai && LPF.ai.safeText) ? LPF.ai.safeText(e) : String((e && e.message) || e || '');
      if (analysis) analysis.innerHTML = identifyErrorHTML('error', msg);
      const retry = $('#idRetry'); if (retry) retry.onclick = () => runIdentify();
      const manual = $('#idManual'); if (manual) manual.onclick = () => go('find');
    } finally {
      idState.busy = false;
    }
  }
  function renderIdentifyResult(res) {
    const analysis = $('#idAnalysis');
    const best = $('#idBest'), bestCard = $('#idBestCard');
    const others = $('#idOthers'), othersGrid = $('#idOthersGrid');
    const similar = $('#idSimilar');
    if (!analysis || !best || !bestCard || !others || !othersGrid) return;
    if (!res.ok) {
      // Out-of-bank: AI identified something but it is not in the catalogue. Show the AI result
      // anyway, with manual-search + retry buttons.
      if (res.aiResult && (res.aiResult.brand || res.aiResult.name)) {
        analysis.innerHTML = `<h3>نتیجهٔ هوش مصنوعی</h3>
          <p>هوش مصنوعی این عطر را شناسایی کرد ولی در بانک لارسی نیست:</p>
          <div class="swatch" style="margin:8px 0">
            <b style="font-size:1.1rem;color:var(--acc)">${esc(res.aiResult.brand || '')} ${esc(res.aiResult.name || '')}</b>
          </div>
          ${res.aiResult.description ? `<p class="muted" style="font-size:.8125rem">${esc(res.aiResult.description)}</p>` : ''}
          <p class="hint">نت‌های بویایی فقط برای عطرهای موجود در بانک لارسی نمایش داده می‌شوند. می‌توانی با جستجوی دستی عطرهای مشابه را پیدا کنی.</p>
          <div class="acts id-error-actions">
            <button class="btn pri" type="button" id="idRetry"><svg class="ic"><use href="#i-refresh"/></svg><span>تلاش دوباره</span></button>
            <button class="btn ghost" type="button" id="idManual"><svg class="ic"><use href="#i-find"/></svg><span>جستجوی دستی</span></button>
          </div>`;
      } else {
        // offline / too-large / invalid / blurry / non-perfume / no-match → Persian error panel
        analysis.innerHTML = identifyErrorHTML(res.error || 'no-match', res.message || '');
      }
      best.hidden = true; others.hidden = true; similar.hidden = true;
      const retry = $('#idRetry'); if (retry) retry.onclick = () => runIdentify();
      const manual = $('#idManual'); if (manual) manual.onclick = () => go('find');
      return;
    }
    // ─── Analysis panel: show method + detected info ──────────────────────
    if (res.method === 'ai-vision' && res.aiResult) {
      const ai = res.aiResult;
      analysis.innerHTML = `
        <h3>تحلیل هوش مصنوعی ✨</h3>
        ${ai.brand ? `<div class="swatch"><b style="color:var(--ink);font-size:.9375rem">برند: ${esc(ai.brand)}</b></div>` : ''}
        ${ai.name ? `<div class="swatch"><b style="color:var(--ink);font-size:.9375rem">نام: ${esc(ai.name)}</b></div>` : ''}
        ${ai.confidence ? `<div class="stat-row"><div class="stat"><b>${fa(ai.confidence)}٪</b><span>اطمینان</span></div></div>` : ''}
        ${(() => {
          // v10.1: notes come from the MATCHED catalogue item (the DB), NOT from the AI. The vision
          // model only reads brand+name; top/heart/base are authoritative data looked up here. When
          // the matched item has no top/heart/base (69% of the catalogue), fall back to its accords
          // (98% have accords) so the user always sees real olfactory data — never guessed by the AI.
          const mp = res.results[0] && res.results[0].p;
          if (!mp) return '';
          const groups = [['نت‌های ابتدایی', mp.top], ['نت‌های میانی', mp.heart], ['نت‌های پایانی', mp.base]];
          const blocks = groups.map(([title, arr]) => Array.isArray(arr) && arr.length
            ? `<div style="margin:4px 0"><small style="color:var(--mut)">${title}:</small> ${arr.map(n => `<span class="chip" style="pointer-events:none">${esc(FA.note ? (FA.note(n) || n) : n)}</span>`).join(' ')}</div>`
            : '').filter(Boolean).join('');
          if (blocks) return `<div style="margin:8px 0"><small style="color:var(--mut)">نت‌های بویایی (از بانک لارسی):</small>${blocks}</div>`;
          // fallback: accords (already Persian via nameFa) with their strength percent
          const accords = Array.isArray(mp.accords) ? mp.accords.filter(a => a && (a.nameFa || a.nameEn)).slice(0, 8) : [];
          if (!accords.length) return '';
          const chips = accords.map(a => `<span class="chip" style="pointer-events:none">${esc(a.nameFa || a.nameEn)}${a.percent ? ` · ${fa(a.percent)}٪` : ''}</span>`).join(' ');
          return `<div style="margin:8px 0"><small style="color:var(--mut)">اکسوردهای بویایی (از بانک لارسی):</small><div style="margin:4px 0">${chips}</div></div>`;
        })()}
        ${ai.description ? `<p class="muted" style="font-size:.8125rem">${esc(ai.description)}</p>` : ''}`;
    } else {
      // Colour analysis fallback
      const famName = FA.family(res.family) || res.family;
      analysis.innerHTML = `
        <h3>تحلیل رنگ تصویر</h3>
        <div class="swatch"><i style="background:${res.liquorHex}"></i><span>رنگ غالب بطری: <b style="color:var(--ink);font-family:monospace;direction:ltr">${esc(res.liquorHex)}</b></span></div>
        <div class="swatch"><i style="background:${famLiq(res.family)}"></i><span>خانوادهٔ پیش‌بینی‌شده: <b style="color:var(--ink)">${esc(famName)}</b> (${fa(res.familySimilarity)}٪ شباهت)</span></div>
        <div class="stat-row">
          <div class="stat"><b>${fa(res.results.length)}</b><span>نتیجه</span></div>
          <div class="stat"><b>${fa(res.capRatio > 0.3 ? '✓' : '—')}</b><span>کلاه شناسایی شد</span></div>
        </div>`;
    }
    // Best match card
    if (res.results.length) {
      const top = res.results[0];
      const p = top.p;
      const imgUrl = repo.images.get(p);
      bestCard.innerHTML = `
        ${mediaHTML(p, 99, p.name)}
        <div class="info">
          <b>${esc(p.name)}</b>
          <span class="brand-n">${esc(p.brand)}</span>
          <span class="score">${fa(top.score)}٪ تطبیق · ${esc(FA.family(p.family) || 'عطر')}</span>
          ${top.reasons.length ? `<span class="mini">${esc(top.reasons.join('، '))}</span>` : ''}
          <div class="actions">
            <button class="btn pri" type="button" data-open="${esc(p.id)}">نمایش جزئیات</button>
            <button class="btn ghost" type="button" id="idShowSimilar">عطرهای مشابه</button>
          </div>
        </div>`;
      best.hidden = false;
      // Wire "show similar" button
      const simBtn = $('#idShowSimilar');
      if (simBtn) simBtn.onclick = () => renderIdentifySimilar(p);
    } else {
      best.hidden = true;
    }
    // Other candidates
    if (res.results.length > 1) {
      othersGrid.innerHTML = res.results.slice(1).map(({ p, score }) => `
        <article class="card" data-id="${esc(p.id)}" style="--liq:${famLiq(p.family)}">
          <button class="open" type="button" data-open="${esc(p.id)}" aria-label="${esc(p.brand + ' ' + p.name)}">
            ${mediaHTML(p, 99, p.name)}
            <span class="brand-n">${esc(p.brand)}</span>
            <span class="name" style="font-size:.8125rem">${esc(p.name)}</span>
            <span class="pill-match">${fa(score)}٪ تطبیق</span>
          </button>
        </article>`).join('');
      others.hidden = false;
      markReadyImages(othersGrid);
    } else {
      others.hidden = true;
    }
    similar.hidden = true; // reset; shown only when user clicks "show similar"
  }
  function renderIdentifySimilar(p) {
    const similar = $('#idSimilar'), grid = $('#idSimilarGrid');
    if (!similar || !grid) return;
    grid.innerHTML = '<p class="muted">در حال تحلیل نت‌های مشترک از بانک…</p>';
    similar.hidden = false;
    similar.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    (window.requestIdleCallback || (f => setTimeout(f, 30)))(() => {
      const m = similarLocal(p);
      grid.innerHTML = m.length ? m.map(({ p: x, score, shared, partial }) => `
        <article class="card" data-id="${esc(x.id)}" style="--liq:${famLiq(x.family)}">
          <button class="open" type="button" data-open="${esc(x.id)}" aria-label="${esc(x.brand + ' ' + x.name)}">
            ${mediaHTML(x, 99, x.name)}
            <span class="brand-n">${esc(x.brand)}</span>
            <span class="name" style="font-size:.8125rem">${esc(x.name)}</span>
            <span class="pill-match${partial ? ' partial' : ''}">${fa(score)}٪ ${partial ? 'شباهت جزئی' : 'شباهت'}<span class="sim-info" role="img" aria-label="درصد شباهت بر اساس هم‌پوشانی وزنی نت‌های بویایی و تطبیق خانواده" title="درصد شباهت بر اساس هم‌پوشانی وزنی نت‌های بویایی و تطبیق خانواده"><svg class="ic"><use href="#i-info"/></svg></span></span>
            ${shared.length ? `<span class="mini" dir="rtl">${shared.slice(0, 3).map(n => `<bdi>${esc(FA.note(n) || n)}</bdi>`).join('<span aria-hidden="true">، </span>')}</span>` : ''}
          </button>
        </article>`).join('') : '<p class="muted">برای این عطر پیشنهاد مشابهی در بانک پیدا نشد.</p>';
      markReadyImages(grid);
    }, { timeout: 400 });
  }
  function resetIdentifyView() {
    idState.file = null; idState.lastResult = null; idState.busy = false;
    const drop = $('#idDrop');
    if (drop) drop.hidden = false;
    const result = $('#idResult'); if (result) result.hidden = true;
    const best = $('#idBest'); if (best) best.hidden = true;
    const others = $('#idOthers'); if (others) others.hidden = true;
    const similar = $('#idSimilar'); if (similar) similar.hidden = true;
    const preview = $('#idPreview');
    if (preview) { try { if (preview.src && String(preview.src).startsWith('blob:')) URL.revokeObjectURL(preview.src); } catch {} preview.removeAttribute('src'); }
    const fileInput = $('#idFile'); if (fileInput) fileInput.value = '';
    const fileInputCam = $('#idFileCam'); if (fileInputCam) fileInputCam.value = '';
  }

  /* --- weather (v7.7: location-aware, hemisphere-aware) ---
   * Uses LPF.location engine for GPS→IP→manual detection.
   * Uses hemisphere-aware season detection (not hardcoded to Northern).
   * Falls back to Shiraz if location detection fails on first run. */
  LPF.wx = { ok: null, t: 0, h: 0, c: 0, season: null, location: null };
  const wxSeason = t => (t == null ? null : t < 9 ? 'winter' : t < 17 ? 'autumn' : t < 27 ? 'spring' : 'summer');
  const monthSeason = (lat) => LPF.location.getSeason(lat || 29.5918, new Date());

  async function loadWeather(force) {
    try {
      // v7.7: get user location (cached from previous detection or default to Shiraz)
      let loc = LPF.location.loadLocation();
      if (!loc) {
        // First run: try auto-detect, fall back to Shiraz
        loc = await LPF.location.detectLocation().catch(() => null);
        if (!loc) loc = LPF.location.DEFAULTS[0]; // Shiraz fallback
      }
      LPF.wx.location = loc;

      // Use the new location engine to fetch weather
      const wx = await LPF.location.getWeather(loc);
      if (wx && wx.ok) {
        LPF.wx.t = wx.temp;
        LPF.wx.h = wx.humidity;
        LPF.wx.c = wx.code;
        LPF.wx.ok = true;
        LPF.wx.feelsLike = wx.feelsLike;
        LPF.wx.windSpeed = wx.windSpeed;
      } else if (wx && wx.stale) {
        // Stale cache — show with a warning
        LPF.wx.t = wx.temp; LPF.wx.h = wx.humidity; LPF.wx.c = wx.code; LPF.wx.ok = true; LPF.wx.stale = true;
      } else {
        LPF.wx.ok = false;
      }
    } catch {
      LPF.wx.ok = false;
    }
    // Determine season using hemisphere-aware logic
    const lat = LPF.wx.location ? LPF.wx.location.lat : 29.5918;
    LPF.wx.season = LPF.location.getSeason(lat, new Date());
    // If weather is available, also consider temperature-based season
    if (LPF.wx.ok) {
      const tempSeason = wxSeason(LPF.wx.t);
      if (tempSeason) LPF.wx.season = tempSeason; // temperature-based overrides calendar
    }
    drawWeather();
    // v8.5: refresh the agent header's weather context strip so it reflects the latest reading.
    renderAgentContext();
  }
  function drawWeather() {
    // v7.9.15: the temperature/humidity/clock weather card (#wx) was removed per user request.
    // We still compute the season (calendar + temperature-based) and render the season-aware
    // "مناسب هوای امروز" rail + the AI perfume-of-the-day recommendation.
    const el = $('#wx'); // removed from DOM — silently no-op the card render if absent
    if (el) {
      const [ic, tx] = LPF.location.wxCodeToText(LPF.wx.c);
      const season0 = LPF.wx.season || monthSeason(LPF.wx.location?.lat);
      const loc0 = LPF.wx.location || LPF.location.DEFAULTS[0];
      const tz0 = loc0.tz || 'Asia/Tehran';
      const validTz0 = (Intl.supportedValuesOf && Intl.supportedValuesOf('timeZone') || ['Asia/Tehran']).includes(tz0) ? tz0 : 'Asia/Tehran';
      let dt0;
      try { dt0 = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: validTz0 }).format(new Date()); }
      catch { dt0 = new Intl.DateTimeFormat('fa-IR-u-ca-persian', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Tehran' }).format(new Date()); }
      const cityName0 = loc0.name || 'شیراز';
      el.innerHTML = `<div class="row"><span class="live">${LPF.wx.ok ? 'زنده' : LPF.wx.ok === null ? 'در حال دریافت' : 'آفلاین'}</span><span id="wxClock"></span></div><div class="row"><big>${LPF.wx.ok ? fa(LPF.wx.t) + '°' : '—'} <span aria-hidden="true">${ic}</span></big><div style="text-align:end"><b>${esc(cityName0)}</b><br>${tx}${LPF.wx.ok ? ' — رطوبت ' + fa(LPF.wx.h) + '٪' : ''}</div></div><p>${dt0}</p><p>${LPF.wx.ok ? ADV[SEASONS.indexOf(season0)] : 'اتصال برقرار نیست؛ بر اساس ماه جاری پیشنهاد می‌دهیم.'}</p>`;
      tickClock();
    }
    const season = LPF.wx.season || monthSeason(LPF.wx.location?.lat);
    const ws = $('#ws'); if (ws) {
      // Phase 3: when weather is live, show the temperature-derived mood advice (tempToMood →
      // moodKey) so the user sees WHY the rail is ranked the way it is ("هوای سرد؛ وقت عطرهای
      // غلیظ…" instead of a generic season label).
      let header = `پیشنهادهای مناسب ${FA.season(season)} — به ترتیب تناسب با هوای امروز.`;
      if (LPF.wx.ok && LPF.location && LPF.location.tempToMood) {
        const tm = LPF.location.tempToMood(LPF.wx.t, LPF.wx.h, season);
        if (tm && tm.advice) header = `${tm.advice} — ${FA.season(season)}`;
      }
      ws.textContent = header;
    }
    renderWeatherRail();
    // v7.9.5: AI today card removed per user request
  }

  /* ================= v7.9: AI Today's Recommendation ================= */
  /** Uses the recommendation engine to suggest a perfume based on weather + season. */
  function renderAIToday() {
    const el = $('#aiTodayContent');
    if (!el || !live.length) return;
    const season = LPF.wx.season || monthSeason();
    const weather = { ok: LPF.wx.ok, temp: LPF.wx.t, humidity: LPF.wx.h };
    const results = LPF.recommend.perfectForToday(items, weather, season, { maxResults: 1, disliked: S.disliked });
    if (!results.length) { el.innerHTML = '<p class="muted" style="padding:12px">امروز پیشنهاد خاصی نداریم.</p>'; return; }
    const { p, score, reasons } = results[0];
    const cityName = (LPF.wx.location && LPF.wx.location.name) || 'شیراز';
    const temp = LPF.wx.ok ? fa(LPF.wx.t) + '°' : '—';
    el.innerHTML = `
      <div class="ai-perfume-card" role="button" tabindex="0" data-open="${esc(p.id)}">
        ${mediaHTML(p, 99, p.name)}
        <div class="info">
          <b>${esc(p.name)}</b>
          <small>${esc(p.brand)} · ${esc(FA.family(p.family || LPF.identify.mapFamilyFa(p.familyFa)) || 'عطر')}</small>
        </div>
      </div>
      <div class="ai-reason">${esc(reasons.join('، '))} — ${esc(cityName)} ${temp}، ${esc(FA.season(season))}</div>`;
    markReadyImages(el);
  }
  const tickClock = () => { const e = $('#wxClock'); if (e) e.textContent = new Date().toLocaleTimeString('fa-IR', { timeZone: 'Asia/Tehran', hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
  function renderWeatherRail() {
    const el = $('#wrail'); if (!el || !live.length) return;
    const season = LPF.wx.season || monthSeason();
    // Phase 2: rank by the olfactive profile's seasonScore (warmth/fresh-derived) so the rail
    // surfaces perfumes that actually fit today's season olfactively, not just ones tagged with
    // the season string. Falls back to the seasons array for accord-less stubs.
    const scored = live.map(p => {
      let s = 0;
      if (p._prof && p._prof.seasonScore && season in p._prof.seasonScore) s = p._prof.seasonScore[season];
      else if (p.seasons && p.seasons.includes(season)) s = 1;
      return { p, s };
    }).filter(x => x.s > 0).sort((a, b) => b.s - a.s || rank(a.p) - rank(b.p)).slice(0, 6);
    el.innerHTML = scored.map(x => `<div class="rail-item">${cardHTML(x.p, 99)}</div>`).join('');
    markReadyImages(el);
  }

  /* --- verse removed in v7.9.15 (Hafez fal section deleted per user request) --- */

  /* --- autoplay rails --- */
  function autoplay(el) {
    if (!el || el._auto) return;
    el._auto = true;
    let pauseUntil = 0;
    ['pointerdown', 'mouseenter', 'focusin', 'touchstart', 'wheel'].forEach(v => el.addEventListener(v, () => { pauseUntil = Date.now() + 8000; }, { passive: true }));
    const timer = setInterval(() => {
      if (reduced() || document.hidden || Date.now() < pauseUntil || !el.offsetParent || !el.firstElementChild) return;
      const w = el.firstElementChild.offsetWidth + 14;
      const end = Math.abs(el.scrollLeft) + el.clientWidth >= el.scrollWidth - 6;
      el.scrollTo({ left: end ? 0 : el.scrollLeft - w, behavior: 'smooth' });
    }, 3800 + Math.random() * 1200);
    window.addEventListener('pagehide', () => clearInterval(timer), { once: true });
  }

  /* ================= agent chat view ================= */
  let agentGreeted = false;
  // v10.0: AI-primary assistant (Puter). null = undecided (try Puter), 'ai' = Puter answered,
  // 'fallback' = user confirmed switching to the local rule-based engine. Set once per session so
  // the user isn't re-prompted on every message. The local engine is always ready as a fallback.
  let aiChoice = null;
  // Reset the session choice when the AI provider status changes + refresh the badge. (Fired by
  // settings when the user signs in/out of Puter; harmless if never fired.)
  window.addEventListener('larsi:ai-changed', () => { aiChoice = null; refreshAgentBadge(); });
  function say(html, user) {
    const d = document.createElement('div'); d.className = 'msg' + (user ? ' u' : ''); d.innerHTML = html;
    $('#chat').append(d);
    d.scrollIntoView({ block: 'end', behavior: reduced() ? 'auto' : 'smooth' });
    return d;
  }
  function agentGreetingHTML() {
    // v10.0: Puter-primary. Before the first message the badge shows the local engine is ready;
    // once Puter answers it flips to online, or to local-mode if the user chose the fallback.
    const state = 'offline';
    const stateText = 'حالت محلی — آماده';
    const statusDot = `<span class="ai-status" data-state="${state}" role="status" aria-live="polite"><span class="ai-status-dot"></span><span class="ai-status-text">${stateText}</span></span>`;
    const cityName = (LPF.wx.location && LPF.wx.location.name) || 'شیراز';
    const weatherLine = LPF.wx.ok ? `الان ${esc(cityName)} ${fa(LPF.wx.t)} درجه‌ست و ${FA.season(LPF.wx.season || monthSeason())} سراغمون رسیده. ` : '';
    return `${statusDot}<p style="margin:8px 0 0">سلام! من لارسی‌ام، دستیار خودمونیِ تو برای عطر. ${weatherLine}هر چی دوست داری بپرس — از عطر و رایحه تا چیزای دیگه؛ اگه بتونم جواب می‌دم. اگه پیشنهاد عطر بخوای، قشنگ با دلیلش بهت می‌گم. بگو دنبال چه حسی هستی؟ 🌿</p>`;
  }
  // v10.0: refresh the agent status badge (Puter online vs local-engine offline).
  function refreshAgentBadge() {
    let newState, label;
    if (aiChoice === 'ai') { newState = 'online'; label = 'لارسی آنلاین · هوش مصنوعی'; }
    else if (aiChoice === 'fallback') { newState = 'offline'; label = 'حالت محلی · الگوریتم'; }
    else { newState = 'offline'; label = 'حالت محلی — آماده'; }
    document.querySelectorAll('#chat .ai-status').forEach(el => {
      if (el.dataset.state !== newState) {
        el.dataset.state = newState;
        const txt = el.querySelector('.ai-status-text');
        if (txt) txt.textContent = label;
      }
    });
    // v10.1: sync the persona-header status badge with the REAL connection state (not just aiChoice)
    // + show the sign-in button when Puter is loaded but the user isn't signed in. States:
    //   'online'  = Puter loaded + signed in (AI ready) OR aiChoice==='ai' (AI answered this session)
    //   'signin'  = Puter loaded but NOT signed in → show the «ورود به هوش مصنوعی» button
    //   'offline' = Puter not loaded, or user chose the local fallback
    const hdr = $('#agentStatus');
    const signinBtn = $('#agentSignIn');
    const puterLoaded = !!(LPF.ai && LPF.ai.isPuterAvailable && LPF.ai.isPuterAvailable());
    const signedIn = !!(puterLoaded && LPF.ai.isSignedIn && LPF.ai.isSignedIn());
    let hdrState, hdrLabel, showSignIn = false, signInLabel = 'ورود به هوش مصنوعی';
    if (aiChoice === 'ai' || (signedIn && aiChoice !== 'fallback')) { hdrState = 'online'; hdrLabel = 'لارسی آنلاین · هوش مصنوعی'; }
    else if (aiChoice === 'fallback') {
      hdrState = 'offline'; hdrLabel = 'حالت محلی · الگوریتم';
      // offer a way back to the AI engine when Puter is available
      if (puterLoaded) { showSignIn = true; signInLabel = signedIn ? 'فعال‌سازی هوش مصنوعی' : 'ورود به هوش مصنوعی'; }
    }
    else if (puterLoaded && !signedIn) { hdrState = 'signin'; hdrLabel = 'Puter آماده — برای فعال‌سازی وارد شو'; showSignIn = true; }
    else if (puterLoaded) { hdrState = 'online'; hdrLabel = 'لارسی آنلاین · هوش مصنوعی'; }
    else { hdrState = 'offline'; hdrLabel = 'حالت محلی — آماده'; }
    if (hdr) {
      if (hdr.dataset.state !== hdrState) hdr.dataset.state = hdrState;
      const lbl = hdr.querySelector('.lbl'); if (lbl) lbl.textContent = hdrLabel;
    }
    if (signinBtn) {
      signinBtn.hidden = !showSignIn;
      const sp = signinBtn.querySelector('span'); if (sp && showSignIn) sp.textContent = signInLabel;
      if (showSignIn && !signinBtn._bound) {
        signinBtn._bound = true;
        signinBtn.addEventListener('click', () => {
          if (!(LPF.ai && LPF.ai.signIn)) { aiChoice = null; refreshAgentBadge(); return; }
          const orig = sp ? sp.textContent : '';
          signinBtn.disabled = true; if (sp) sp.textContent = 'در حال اتصال…';
          const afterAuth = () => { aiChoice = null; refreshAgentBadge(); window.dispatchEvent(new Event('larsi:ai-changed')); };
          if (signedIn) { afterAuth(); signinBtn.disabled = false; return; }
          Promise.resolve(LPF.ai.signIn())
            .then(afterAuth)
            .catch(() => { if (sp) sp.textContent = orig; })
            .finally(() => { signinBtn.disabled = false; });
        });
      }
    }
  }
  // v8.5: render the weather/location context strip in the agent header. The greeting promises
  // "با هوای شهرت" — this makes that promise visible by showing the actual temp + condition the
  // recommender is using, so the user sees WHY a given suggestion fits the weather.
  function renderAgentContext() {
    const el = $('#agentContext'); if (!el) return;
    const wx = LPF.wx || {};
    if (!wx.ok) { el.hidden = true; return; }
    const emoji = ({ 0: '☀️', 1: '🌤️', 2: '⛅', 3: '☁️', 45: '🌫️', 48: '🌫️', 51: '🌦️', 53: '🌦️', 55: '🌧️', 61: '🌧️', 63: '🌧️', 65: '🌧️', 71: '🌨️', 73: '🌨️', 75: '❄️', 80: '🌦️', 81: '🌧️', 82: '⛈️', 95: '⛈️', 96: '⛈️', 99: '⛈️' })[wx.c] || '🌡️';
    // v10.2: wx.location is an OBJECT (loc), not a string — the old String(wx.location) produced
    // '[object Object]' for the city name. Use .name/.nameEn. Also add a city <select> so the user
    // can pick their city (Section 3: 'شهر انتخابی کاربر لحاظ شود'); the selection is saved via
    // saveLocation + the weather re-fetches for the new city → recommendations follow the weather.
    const locObj = (wx.location && typeof wx.location === 'object') ? wx.location : (wx.location ? { name: String(wx.location) } : null);
    const locName = (locObj && (locObj.name || locObj.nameEn)) || 'شهر شما';
    const cities = (LPF.location && LPF.location.DEFAULTS) || [];
    const curName = (locObj && (locObj.nameEn || locObj.name)) || '';
    const inDefaults = cities.some(c => (c.nameEn || c.name) === curName);
    let opts = '';
    if (locObj && !inDefaults && curName) opts += `<option value="${esc(curName)}" selected>${esc(locName)} (موقعیت شما)</option>`;
    opts += cities.map(c => `<option value="${esc(c.nameEn || c.name)}" ${(c.nameEn || c.name) === curName ? 'selected' : ''}>${esc(c.name)}${c.country ? ' · ' + esc(c.country) : ''}</option>`).join('');
    const citySelect = `<select class="ctx-city-select" id="agentCitySelect" aria-label="انتخاب شهر برای پیشنهاد آب‌وهوایی">${opts}</select>`;
    const parts = [
      `<span class="ctx-item ctx-emoji" aria-hidden="true">${emoji}</span>`,
      `<span class="ctx-item"><b>${fa(Math.round(wx.t))}°</b> در ${citySelect}</span>`,
      wx.season ? `<span class="ctx-sep" aria-hidden="true"></span><span class="ctx-item">فصل: <b>${esc(FA.season ? FA.season(wx.season) : wx.season)}</b></span>` : '',
      wx.h ? `<span class="ctx-sep" aria-hidden="true"></span><span class="ctx-item">رطوبت: <b>${fa(Math.round(wx.h))}٪</b></span>` : ''
    ].filter(Boolean);
    el.innerHTML = parts.join('');
    el.hidden = false;
    // v10.2: wire the city selector — save → clear wx cache → re-fetch → re-render.
    const sel = $('#agentCitySelect');
    if (sel && !sel._bound) {
      sel._bound = true;
      sel.addEventListener('change', () => {
        const city = cities.find(c => (c.nameEn || c.name) === sel.value);
        if (!city) return;
        LPF.location.saveLocation({ ...city, source: 'manual' });
        try { localStorage.removeItem(LPF.location.WX_KEY); } catch {}
        loadWeather(true).then(() => { renderAgentContext(); refreshAgentBadge(); });
      });
    }
  }
  // v8.4: render a structured agent reply { text, picks } as a short sentence + a horizontal
  // carousel of perfume cards (reusing cardHTML so fav/compare/open all work). Only perfumes
  // that are still in the live catalogue are shown (perfume-only guard). esc() on every string.
  function renderAgentReply(res) {
    const text = esc(res && res.text || '');
    const picks = (res && res.picks || []).filter(r => r && r.p && byId.has(r.p.id) && !r.p.deleted).slice(0, 5);
    if (!picks.length) return `<p>${text}</p>`;
    const cards = picks.map(({ p, reasons }) => {
      const why = (reasons || []).slice(0, 2).map(r => `<span class="why-chip">${esc(r)}</span>`).join('');
      return `<div class="rail-item agent-pick">${cardHTML(p, 99)}${why ? `<div class="why" aria-label="دلیل پیشنهاد">${why}</div>` : ''}</div>`;
    }).join('');
    return `<p>${text}</p><div class="agent-carousel" role="list" aria-label="عطرهای پیشنهادی لارسی">${cards}</div>`;
  }
  // Runs the async remote() call into a given bubble, rendering the structured reply or a
  // Persian error with a «تلاش دوباره» button (re-runs without re-echoing the user message).
  // v8.13: render a {text, picks} reply (or plain string) into a chat bubble. Shared by the Puter
  // AI primary path + the local fallback so both render identically.
  function renderAgentResult(reply, w, startedAt) {
    const minDelay = reduced() ? 60 : 400;
    const wait = Math.max(0, minDelay - (Date.now() - (startedAt || Date.now())));
    setTimeout(() => {
      if (typeof reply === 'string') { w.classList.remove('with-picks'); w.innerHTML = esc(reply); }
      else if (reply && typeof reply === 'object' && 'text' in reply) {
        w.classList.toggle('with-picks', !!(reply.picks && reply.picks.filter(r => r && r.p && byId.has(r.p.id)).length));
        w.innerHTML = renderAgentReply(reply);
        markReadyImages(w);
      } else {
        // v10.1: NEVER render '[object Object]'. Coerce safely via LPF.ai.safeText; if nothing
        // extractable, show a Persian «پاسخ نامعتبر» + retry instead of a raw object dump.
        w.classList.remove('with-picks');
        const safe = (LPF.ai && LPF.ai.safeText) ? LPF.ai.safeText(reply) : '';
        w.innerHTML = safe ? esc(safe) : `<p class="muted">پاسخ هوش مصنوعی نامعتبر بود. دوباره امتحان کن یا از دستیار محلی استفاده کن.</p>`;
      }
      w.scrollIntoView({ block: 'end', behavior: reduced() ? 'auto' : 'smooth' });
    }, wait);
  }
  // Local fallback (rule-based engine). Used after the user confirms switching from Puter/AI.
  function runFallback(text, w) {
    const startedAt = Date.now();
    Promise.resolve()
      .then(() => LPF.agent.remote(text))
      .then(reply => renderAgentResult(reply, w, startedAt))
      .catch(err => {
        console.error('[LPF.agent] fallback failed:', err);
        w.classList.remove('with-picks');
        w.innerHTML = `<p class="muted">یک لحظه مشکلی پیش آمد؛ دوباره امتحان کن.</p>`;
        const rb = document.createElement('button'); rb.className = 'btn'; rb.type = 'button'; rb.textContent = 'تلاش دوباره';
        rb.onclick = () => { w.classList.remove('with-picks'); w.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'; runRemote(text, w); };
        w.appendChild(rb);
        w.scrollIntoView({ block: 'end', behavior: reduced() ? 'auto' : 'smooth' });
      });
  }
  // v10.0: AI (Puter) unavailable → ask the user before switching to the local fallback. Maps the
  // error code from LPF.ai.normalizeError to a short Persian reason so the user understands WHY.
  function promptAIFallback(text, w, err) {
    const code = (err && err.code) || 'unknown';
    const reason = ({
      'no-puter': 'سرویس Puter بارگذاری نشده',
      'auth-required': 'باید به Puter وارد شوی',
      'auth-cancelled': 'ورود به Puter لغو شد',
      'usage-cap': 'سقف استفادهٔ هوش مصنوعی در این نشست پر شده',
      'network': 'خطای شبکه در رسیدن به Puter',
      'timeout': 'پاسخ هوش مصنوعی خیلی طول کشید',
      'model-error': 'مدل در دسترس نیست',
      'empty': 'هوش مصنوعی پاسخ خالی داد',
      'unknown': 'خطای ناشناخته'
    }[code] || code);
    w.classList.remove('with-picks');
    w.innerHTML = `<p class="muted">هوش مصنوعی الان در دسترس نیست (<b>${esc(reason)}</b>). ادامه با دستیار محلی لارسی (الگوریتم پیشنهاد)?</p>`;
    const yes = document.createElement('button'); yes.className = 'btn pri'; yes.type = 'button'; yes.textContent = 'بله، ادامه بده';
    yes.onclick = () => { aiChoice = 'fallback'; refreshAgentBadge(); w.classList.remove('with-picks'); w.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'; runFallback(text, w); };
    const no = document.createElement('button'); no.className = 'btn ghost'; no.type = 'button'; no.textContent = 'خیر';
    no.onclick = () => { w.classList.remove('with-picks'); w.innerHTML = '<p class="muted">باشه. وقتی هوش مصنوعی در دسترس شد دوباره امتحان کن.</p>'; w.scrollIntoView({ block: 'end', behavior: reduced() ? 'auto' : 'smooth' }); };
    const row = document.createElement('div'); row.className = 'id-upload-btns'; row.style.marginTop = '10px';
    row.append(yes, no); w.append(row);
    w.scrollIntoView({ block: 'end', behavior: reduced() ? 'auto' : 'smooth' });
  }
  // v10.1: Puter needs the user to be signed in (User-Pays). If they aren't, calling puter.ai.chat
  // would open a sign-in popup from an ASYNC context (after .then/await in this function) → popup
  // blockers kill it (the gesture is lost) → the call hangs up to the 60s timeout → the user sees
  // "Puter not active" + eventually a silent fallback. Instead, short-circuit BEFORE calling: show
  // a «ورود به هوش مصنوعی» prompt. The sign-in button click is a DIRECT user gesture, so
  // puter.auth.signIn()'s popup is allowed. After sign-in, we retry the message (now signed in →
  // agent.ai runs without a popup). The user can always pick the local engine instead.
  function promptSignIn(text, w) {
    w.classList.remove('with-picks');
    w.innerHTML = `<p class="muted">برای پاسخ هوش مصنوعی لارسی، باید یک‌بار به <b>Puter</b> وارد شوی (رایگان، مدل User-Pays). ورود فقط روی همین دستگاه می‌ماند و بعدش هوش مصنوعی آمادهٔ پاسخ‌گویی می‌شود.</p>`;
    const signInBtn = document.createElement('button'); signInBtn.className = 'btn pri'; signInBtn.type = 'button';
    signInBtn.innerHTML = '<svg class="ic"><use href="#i-spark"/></svg><span>ورود به Puter</span>';
    signInBtn.onclick = () => {
      signInBtn.disabled = true; const sp = signInBtn.querySelector('span'); if (sp) sp.textContent = 'در حال اتصال…';
      Promise.resolve(LPF.ai.signIn())
        .then(() => {
          aiChoice = null; refreshAgentBadge();
          window.dispatchEvent(new Event('larsi:ai-changed'));
          w.classList.remove('with-picks'); w.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>';
          runRemote(text, w); // now signed in → agent.ai path
        })
        .catch(err => {
          console.warn('[LPF.ai] signIn failed:', err);
          signInBtn.disabled = false; if (sp) sp.textContent = 'ورود به Puter';
          const ne = LPF.ai.normalizeError(err);
          w.innerHTML = `<p class="muted">ورود به Puter انجام نشد (${esc(ne.message)}). می‌توانی با دستیار محلی ادامه دهی.</p>`;
          const local = document.createElement('button'); local.className = 'btn ghost'; local.type = 'button'; local.textContent = 'ادامه با دستیار محلی';
          local.onclick = () => { aiChoice = 'fallback'; refreshAgentBadge(); w.classList.remove('with-picks'); w.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'; runFallback(text, w); };
          w.appendChild(local);
          w.scrollIntoView({ block: 'end', behavior: reduced() ? 'auto' : 'smooth' });
        });
    };
    const localBtn = document.createElement('button'); localBtn.className = 'btn ghost'; localBtn.type = 'button'; localBtn.textContent = 'ادامه با دستیار محلی';
    localBtn.onclick = () => { aiChoice = 'fallback'; refreshAgentBadge(); w.classList.remove('with-picks'); w.innerHTML = '<span class="dots"><i></i><i></i><i></i></span>'; runFallback(text, w); };
    const row = document.createElement('div'); row.className = 'id-upload-btns'; row.style.marginTop = '10px';
    row.append(signInBtn, localBtn); w.append(row);
    w.scrollIntoView({ block: 'end', behavior: reduced() ? 'auto' : 'smooth' });
  }
  // v10.1: Puter (AI) is the PRIMARY provider. If the user already chose the local fallback this
  // session, skip straight to it (no re-prompting). Otherwise: if Puter isn't loaded → local; if
  // Puter is loaded but the user isn't signed in → promptSignIn (avoids the 60s hang from a popup
  // blocked in async context). Only when signed in do we actually call agent.ai.
  function runRemote(text, w) {
    if (aiChoice === 'fallback') { runFallback(text, w); return; }
    if (!(LPF.agent && LPF.agent.hasAI && LPF.agent.hasAI())) { runFallback(text, w); return; }
    // v10.1: gate on sign-in so the call never hangs waiting for a popup that popup-blockers
    // suppress (the call happens in an async context, not the click gesture).
    if (LPF.ai && LPF.ai.isSignedIn && !LPF.ai.isSignedIn()) { promptSignIn(text, w); return; }
    const startedAt = Date.now();
    Promise.resolve()
      .then(() => LPF.agent.ai(text))
      .then(reply => { aiChoice = 'ai'; refreshAgentBadge(); renderAgentResult(reply, w, startedAt); })
      .catch(err => {
        console.warn('[LPF.agent] AI unavailable, prompting for fallback:', (err && err.code) || err);
        // auth-required/auth-cancelled → offer sign-in again; other errors → offer local fallback.
        const code = (err && err.code) || '';
        if (code === 'auth-required' || code === 'auth-cancelled') { promptSignIn(text, w); }
        else { promptAIFallback(text, w, err); }
      });
  }
  function agentView(text) {
    // v8.5: sync the persona-header status badge + weather context every time the view opens.
    refreshAgentBadge();
    renderAgentContext();
    if (!agentGreeted) {
      agentGreeted = true;
      say(agentGreetingHTML());
      $('#agentChips').innerHTML = LPF.agent.QUICK.map(t => `<button class="chip" type="button" data-q="${esc(t)}">${esc(t)}</button>`).join('');
      // v9.0: no Puter to wait for — one badge refresh + a weather-context render suffices.
      refreshAgentBadge(); renderAgentContext();
    }
    if (!text) return;
    say(esc(text), true);
    LPF.analytics.track('agent');
    const w = say('<span class="dots"><i></i><i></i><i></i></span>');
    runRemote(text, w);
  }
  LPF.agentView = agentView;

  /* ================= detail sheet ================= */
  const bottleHTML = p => `<svg class="bottle" style="--liq:${famLiq(p.family)};--lv:${concLevel(p.conc)}px" aria-hidden="true"><use href="#b"/></svg>`;
  function similarLocal(p) {
    if (!simCtx) simCtx = LPF.algo.similarContext(items);
    return LPF.algo.similarLocal(p, items, simCtx, { disliked: S.disliked });
  }
  function levelHTML(title, arr, liq) {
    // Guard with Array.isArray — a string passes `arr.length` but has no `.map`, throwing TypeError.
    if (!Array.isArray(arr) || !arr.length) return '';
    return `<div style="--liq:${liq}"><small>${title}</small>${arr.map(n => { const f = FA.note(n); return `<span class="note-chip">${esc(f || n)}${f ? ` <small class="muted">${esc(n)}</small>` : ''}</span>`; }).join('')}</div>`;
  }
  function pyramidHTML(p) {
    const liq = famLiq(p.family);
    const html = levelHTML('نت‌های سر — چند دقیقهٔ نخست', p.top, liq) + levelHTML('نت‌های قلب — ساعت‌های اصلی', p.heart, liq) + levelHTML('نت‌های پایه — ردِ ماندگار', p.base, liq);
    if (html) return html;
    const flat = (Array.isArray(p.notes) ? p.notes : Array.isArray(p.allNotes) ? p.allNotes : []) || [];
    return flat.length ? levelHTML('نت‌های اصلی', flat, liq) : '<p class="muted">برای این عطر نت بویایی ثبت نشده است.</p>';
  }
  function seasonBars(p) {
    return `<div class="sea" style="--liq:${famLiq(p.family)}">${SEASONS.map(s => `<div><i><b style="width:${(p.seasons || []).includes(s) ? 100 : 8}%"></b></i>${FA.season(s)}</div>`).join('')}</div>`;
  }
  function renderDetail(p) {
    current = p;
    document.title = `${p.name} | ${p.brand} — لارسی`;
    const my = S.ratings[p.id] || 0, fav = S.favs.has(p.id), w = S.wardrobe[p.id];
    const sub = [FA.concentration(p.conc), p.year, (p.perfumers || []).join('، ')].filter(Boolean).join(' · ');
    const desc = p.long_description_fa || p.description_fa || p.desc_fa || p.descriptionFa || p.desc || p.description || p.long_description || '';
    const short = p.short_description_fa || p.short_desc_fa || p.short_description || p.shortDesc || '';
    const mainImg = repo.images.get(p);
    dom.dbody.style.setProperty('--liq', famLiq(p.family));
    // v7.9.13: atelier two-column modal (photo | info), then body with stats grid,
    // notes in 3 columns, accord bars from longevity/sillage, and similar grid.
    const longevity = Number(p.longevity) || 0, sillage = Number(p.sillage) || 0;
    const accordBars = [
      ['ماندگاری', longevity ? Math.round(longevity / 5 * 100) : 0],
      ['پخش بو', sillage ? Math.round(sillage / 5 * 100) : 0],
      ['امتیاز من', my ? Math.round(my / 5 * 100) : 0],
    ].filter(r => r[1] > 0);
    const stats = [
      ['جنسیت', FA.gender ? FA.gender(p.gender) : p.gender],
      ['فصل پیشنهادی', (Array.isArray(p.seasons) ? p.seasons.map(s => FA.season ? FA.season(s) : s).join('، ') : (p.seasons || ''))],
      ['غلظت', FA.concentration(p.conc)],
      ['ماندگاری', longevity ? `${longevity} از ۵` : ''],
      ['پخش بو', sillage ? `${sillage} از ۵` : ''],
      ['سال عرضه', p.year || ''],
      ['امتیاز من', my ? `${my} از ۵` : 'ثبت نشده'],
    ].filter(s => s[1]);
    dom.dbody.innerHTML = `
      <div class="sheet-head">
        <div class="grab" data-grab aria-hidden="true"></div>
        <button class="sheet-close" id="dClose" type="button" aria-label="بستن جزئیات">${icon('close')}</button>
      </div>
      <div class="modal-top">
        <div class="modal-photo" id="dPhoto">${bottleHTML(p)}${mainImg ? `<img class="lpf-img" src="${esc(mainImg)}" sizes="${IMG_SIZES}" alt="${esc(p.name)}" width="320" height="400" decoding="async" onload="this.classList.add('ready')" onerror="this.style.display='none'">` : ''}</div>
        <div class="modal-info">
          <p class="modal-brand">${esc(p.brand)} · ${esc(FA.family(p.family) || 'عطر')}</p>
          <h2 id="dt" class="modal-title">${esc(p.name)}</h2>
          ${p.nameFa ? `<p class="modal-fa">${esc(p.nameFa)}</p>` : ''}
          ${desc ? `<p class="modal-desc" dir="auto">${esc(String(desc).slice(0, 360))}${String(desc).length > 360 ? '…' : ''}</p>` : (short ? `<p class="modal-desc muted" dir="auto">${esc(short)}</p>` : '')}
          <div class="modal-tags">${[p.family && FA.family(p.family), p.family2 && FA.family(p.family2), ...(p.character || []).map(FA.char), FA.concentration(p.conc), p.year].filter(Boolean).map(t => `<span class="chip" aria-disabled="true" style="pointer-events:none">${esc(t)}</span>`).join('')}</div>
          ${longevity ? `<div class="modal-rating"><strong>${longevity.toFixed(1)}</strong><span class="stars">${'★'.repeat(longevity)}${'☆'.repeat(5-longevity)}</span><span class="rating-count">ماندگاری از ۵</span></div>` : ''}
        </div>
      </div>
      <div class="modal-body">
        <div class="modal-stats" id="dStats">${stats.map(s => `<div class="stat"><small>${esc(s[0])}</small><b>${esc(s[1])}</b></div>`).join('')}</div>
        <div class="gallery" id="dGallery" role="list" aria-label="گالری تصویر"></div>
        ${sub ? `<p class="sub modal-submeta">${esc(sub)}</p>` : ''}
        <h3 class="modal-section-title">نت‌های بویایی</h3>
        <div class="note-layout">${pyramidHTML(p) || '<p class="muted">برای این عطر نت بویایی ثبت نشده است.</p>'}</div>
        ${accordBars.length ? `<h3 class="modal-section-title">حال‌وهوای رایحه</h3><div class="accord-bars">${accordBars.map(r => `<div class="accord-row"><span>${esc(r[0])}</span><div class="bar"><i style="width:${r[1]}%"></i></div></div>`).join('')}</div>` : ''}
        <h3 class="modal-section-title">مناسب فصل‌ها</h3>
        ${seasonBars(p)}
        <div class="acts detail-actions">
          <button class="btn${fav ? ' pri' : ''}" type="button" data-fav="${esc(p.id)}" aria-pressed="${fav}" aria-label="${fav ? 'حذف از علاقه‌مندی‌ها' : 'افزودن به علاقه‌مندی‌ها'}">${icon('heart')}<span>${fav ? 'در علاقه‌مندی‌ها' : 'افزودن به کمد من'}</span></button>
          <button class="btn ghost" type="button" id="dShare" aria-label="اشتراک‌گذاری این عطر">${icon('share')}<span>اشتراک‌گذاری</span></button>
          <button class="btn ghost" type="button" data-cmp="${esc(p.id)}" aria-pressed="${compare.has(p.id)}" aria-label="${compare.has(p.id) ? 'حذف از مقایسه' : 'افزودن به مقایسه'}">${icon('compare')}<span>${compare.has(p.id) ? 'حذف از مقایسه' : 'مقایسه'}</span></button>
        </div>
        <div class="set-group" style="margin:6px 0"><h3>امتیاز من</h3>
          <div class="rating" role="group" aria-label="امتیاز">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-rate="${n}" class="${my >= n ? 'on' : ''}" aria-pressed="${my >= n}" aria-label="${fa(n)} ستاره">${icon('star')}</button>`).join('')}</div>
          <p class="hint">امتیاز فقط روی همین دستگاه ذخیره می‌شود.</p></div>
        <div class="set-group" style="margin:6px 0"><h3>کمد من</h3>
          <div class="chips">${ST.STATUSES.map(s => `<button class="chip" type="button" data-status="${s}" aria-pressed="${!!(w && w.status === s)}">${FA.status[s]}</button>`).join('')}</div>
          <textarea class="d-note" id="dNote" rows="2" placeholder="یادداشت شخصی، تجربه استفاده یا تاریخ خرید…" maxlength="600">${esc(w ? w.note : '')}</textarea>
          <div class="acts" style="margin:8px 0 0"><button class="btn pri" type="button" id="dSave">ذخیره در کمد</button>${w ? '<button class="btn ghost" type="button" id="dUnsave">حذف از کمد</button>' : ''}</div></div>
        <h3 class="modal-section-title">عطرهای مشابه؛ بر اساس نت‌های مشترک</h3>
        <div class="grid" style="grid-template-columns:repeat(3,1fr)" id="simStrip"></div>
        <div class="acts"><button class="btn ghost" type="button" id="dReport">${icon('flag')}<span>گزارش نقص داده</span></button></div>`;
    renderGallery(p);
    $('#simStrip').innerHTML = '<p class="muted">در حال تحلیل نت‌های مشترک از بانک…</p>';
    (window.requestIdleCallback || (f => setTimeout(f, 30)))(() => { if (current && current.id === p.id) renderSimilarLocal(p); }, { timeout: 400 });
    const dClose = $('#dClose'); if (dClose) dClose.onclick = () => dom.dlg.close();
    markReadyImages(dom.dbody);
    if (!dom.dlg.open) {
      dom.dlg.showModal();
      // Body scroll lock for the detail sheet (iOS Safari fix)
      document.body.classList.add('lock');
    }
    dom.dlg.scrollTop = 0;
    // Move focus to the dialog title so screen-reader users land on the right heading
    setTimeout(() => { const t = $('#dt'); if (t) t.setAttribute('tabindex', '-1'), t.focus(); }, 50);
  }
  function renderGallery(p) {
    const g = repo.images.gallery(p).filter(u => u !== repo.images.get(p));
    const el = $('#dGallery'); if (!el) return;
    el.innerHTML = g.length ? g.slice(0, 8).map((u, i) => `<img src="${esc(u)}" alt="تصویر ${fa(i + 1)} از ${esc(p.name)}" loading="lazy" decoding="async" data-lightbox="${esc(u)}" width="64" height="64" tabindex="0" role="button" aria-label="باز کردن تصویر ${fa(i + 1)} از ${esc(p.name)}">`).join('') : '';
  }
  function renderSimilarLocal(p) {
    const el = $('#simStrip'); if (!el) return;
    const m = similarLocal(p);
    el.innerHTML = m.length ? m.map(({ p: x, score, shared, partial }) => {
      const economic = LPF.algo.isEconomicAlternative(p.brand, x.brand);
      const sharedHtml = shared.length ? `<span class="mini" dir="rtl">${shared.slice(0, 3).map(n => `<bdi>${esc(FA.note(n) || n)}</bdi>`).join('<span aria-hidden="true">، </span>')}</span>` : '';
      return `<article class="card" data-id="${esc(x.id)}" style="--liq:${famLiq(x.family)}">
        <button class="open" type="button" data-open="${esc(x.id)}" aria-label="${esc(x.brand + ' ' + x.name)}">${mediaHTML(x, 99)}<span class="brand-n">${esc(x.brand)}</span><span class="name" style="font-size:.8125rem">${esc(x.name)}</span><span class="pill-match${economic ? ' economic' : ''}${partial ? ' partial' : ''}">${fa(score)}٪ ${partial ? 'شباهت جزئی' : 'شباهت'}${economic ? ' · جایگزین اقتصادی' : ''}<span class="sim-info" role="img" aria-label="درصد شباهت بر اساس هم‌پوشانی وزنی نت‌های بویایی و تطبیق خانواده" title="درصد شباهت بر اساس هم‌پوشانی وزنی نت‌های بویایی و تطبیق خانواده"><svg class="ic"><use href="#i-info"/></svg></span></span>${sharedHtml}</button>
        <button class="card-rm" type="button" data-dislike="${esc(x.id)}" aria-label="پنهان کردن این پیشنهاد" title="پنهان کردن این پیشنهاد">${icon('close')}</button></article>`;
    }).join('') : '<p class="muted">برای این عطر پیشنهاد مشابهی در بانک پیدا نشد.</p>';
    markReadyImages(el);
  }

  /* --- swipe-to-close for the bottom sheets --- */
  function bindSheetSwipe(dlg) {
    let startY = 0, dy = 0, tracking = false, lastY = 0, velocity = 0;
    dlg.addEventListener('pointerdown', e => {
      const grab = e.target.closest('[data-grab]');
      if (!grab) return;
      tracking = true; startY = lastY = e.clientY; dy = 0; velocity = 0;
      dlg.style.setProperty('--dy', '0px'); dlg.classList.add('dragging');
      try { dlg.setPointerCapture(e.pointerId); } catch { }
    });
    dlg.addEventListener('pointermove', e => {
      if (!tracking) return;
      dy = Math.max(0, e.clientY - startY); velocity = e.clientY - lastY; lastY = e.clientY;
      dlg.style.setProperty('--dy', dy + 'px');
    });
    const finish = () => {
      if (!tracking) return;
      tracking = false; dlg.classList.remove('dragging');
      const gone = dy > 90 || velocity > 6;
      dlg.style.removeProperty('--dy');
      if (gone) dlg.close();
    };
    dlg.addEventListener('pointerup', finish);
    dlg.addEventListener('pointercancel', finish);
    dlg.addEventListener('click', e => { if (e.target === dlg) dlg.close(); }); // backdrop tap
  }

  /* --- lightbox ---
   * Conditional rendering: the <dialog id="lb"> element itself is always present
   * in the DOM (because it's a <dialog>), but we treat it as fully closed by
   * (a) clearing the image src,
   * (b) clearing the caption, and
   * (c) resetting the internal state.
   * So a closed lightbox shows nothing — no "ghost" image, no leftover caption. */
  const lb = { urls: [], idx: 0, base: '' };
  function openLightbox(urls, idx, caption) {
    // Defensive: never open the lightbox with no images, or with a bad index
    if (!Array.isArray(urls) || !urls.length) return;
    lb.urls = urls;
    lb.idx = Math.max(0, Math.min(idx || 0, urls.length - 1));
    lb.base = caption || '';
    dom.lbImg.src = lb.urls[lb.idx];
    $('#lbCap').textContent = `${lb.base} · ${fa(lb.idx + 1)} از ${fa(lb.urls.length)}`;
    // Highlight the active thumbnail in the source gallery
    syncActiveThumb();
    if (!dom.lb.open) {
      dom.lb.showModal();
      // BUG-007 fix: lock body scroll so background doesn't scroll on iOS Safari
      document.body.classList.add('lock');
    }
  }
  function closeLightbox() {
    if (dom.lb.open) dom.lb.close();
    document.body.classList.remove('lock');
    // BUG-fix: reset all state so the next open() never shows a stale image
    lb.urls = []; lb.idx = 0; lb.base = '';
    // Clear the DOM too — this prevents a flash of the previous image if the
    // dialog briefly re-opens with new content
    dom.lbImg.removeAttribute('src');
    $('#lbCap').textContent = '';
  }
  const lbGo = d => {
    if (!lb.urls.length) return;
    lb.idx = (lb.idx + d + lb.urls.length) % lb.urls.length;
    dom.lbImg.src = lb.urls[lb.idx];
    $('#lbCap').textContent = `${lb.base} · ${fa(lb.idx + 1)} از ${fa(lb.urls.length)}`;
    syncActiveThumb();
  };
  /** Highlights the gallery thumbnail that matches the currently-shown lightbox image. */
  function syncActiveThumb() {
    if (!current) return;
    const url = lb.urls[lb.idx];
    $$('[data-lightbox]', dom.dbody).forEach(img => {
      img.classList.toggle('sel', img.dataset.lightbox === url);
    });
  }
  function bindLightboxSwipe() {
    let startX = 0, tracking = false;
    dom.lb.addEventListener('pointerdown', e => { tracking = true; startX = e.clientX; });
    dom.lb.addEventListener('pointerup', e => {
      if (!tracking) return; tracking = false;
      const dx = e.clientX - startX;
      // v8.2.1 audit (RTL): swipe right (dx>0) → previous, swipe left → next — matches
      // the RTL page-turn direction and the corrected prev/next buttons.
      if (Math.abs(dx) > 44) lbGo(dx > 0 ? -1 : 1);
    });
  }

  /* --- report data defect --- */
  function reportDefect(p) {
    const missing = [];
    if (!(p.top || []).length && !(p.heart || []).length && !(p.base || []).length) missing.push('نت‌های بویایی');
    if (!p.year) missing.push('سال عرضه');
    if (!repo.images.get(p)) missing.push('تصویر');
    if (!p.nameFa) missing.push('نام فارسی');
    if (!p.conc) missing.push('غلظت');
    if (!(p.seasons || []).length) missing.push('فصل مناسب');
    const text = `گزارش نقص داده — ${p.brand} — ${p.name}\nشناسه: ${p.id}\nنقص‌ها: ${missing.join('، ') || 'داده ناقص/نادرست (توضیح بده)'}\nتوضیح: `;
    const dlg = document.createElement('dialog');
    dlg.className = 'wide'; dlg.style.maxWidth = '480px'; dlg.style.borderRadius = '22px';
    dlg.innerHTML = `<div class="sheet" style="padding:22px">
      <h3>گزارش نقص داده</h3>
      <p class="sub" style="margin:6px 0 10px">فهرست ناقص‌های ثبت‌شده برای این عطر:</p>
      <div class="chips">${(missing.length ? missing : ['داده ناقص/نادرست']).map(m => `<span class="chip" style="pointer-events:none" aria-disabled="true">${esc(m)}</span>`).join('')}</div>
      <textarea class="d-note" id="rpNote" rows="3" placeholder="اگر نکته دیگری هست بنویس…"></textarea>
      <div class="acts"><button class="btn pri" type="button" id="rpCopy">کپی متن گزارش</button><button class="btn ghost" type="button" id="rpShare">اشتراک‌گذاری</button><button class="btn ghost" type="button" id="rpClose">بستن</button></div>
      <p class="hint">گزارش به‌صورت محلی ذخیره می‌شود تا مالک بانک داده را کامل کند؛ برای ارسال، از اشتراک‌گذاری یا کپی استفاده کن.</p></div>`;
    document.body.append(dlg); dlg.showModal();
    const close = () => { dlg.close(); setTimeout(() => dlg.remove(), 300); };
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    $('#rpClose', dlg).onclick = close;
    $('#rpCopy', dlg).onclick = async () => {
      const full = text + ($('#rpNote', dlg).value || '');
      try { await navigator.clipboard.writeText(full); toast('متن گزارش کپی شد'); }
      catch { toast('کپی انجام نشد؛ متن را دستی کپی کن'); }
      logReport(p.id, missing);
    };
    $('#rpShare', dlg).onclick = async () => {
      const full = text + ($('#rpNote', dlg).value || '');
      logReport(p.id, missing);
      try { if (navigator.share) await navigator.share({ title: 'گزارش نقص داده', text: full }); else { await navigator.clipboard.writeText(full); toast('متن گزارش کپی شد'); } } catch { /* cancelled */ }
    };
    function logReport(id, miss) {
      try {
        const list = JSON.parse(localStorage.getItem('lpf:data-reports') || '[]');
        list.push({ id, miss, at: new Date().toISOString() });
        localStorage.setItem('lpf:data-reports', JSON.stringify(list.slice(-100)));
      } catch { }
    }
  }

  /* ================= compare ================= */
  function renderCompare() {
    const ps = [...compare].map(getP).filter(Boolean);
    const body = $('#cmpBody');
    if (ps.length < 2) { body.innerHTML = '<p class="muted">حداقل دو عطر را برای مقایسه انتخاب کن.</p>'; return; }
    // Coerce non-array note fields to array — Supabase text columns sometimes arrive as strings.
    const list = a => (Array.isArray(a) ? a.map(n => FA.note(n) || n).join('، ') : a ? esc(String(a)) : '—');
    const rows = [
      ['برند', p => p.brand], ['غلظت', p => FA.concentration(p.conc) || '—'], ['سال عرضه', p => p.year || '—'],
      ['خانواده', p => [FA.family(p.family), FA.family(p.family2)].filter(Boolean).join(' + ') || '—'],
      ['ویژگی‌ها', p => (p.character || []).map(FA.char).join('، ') || '—'],
      ['نت‌های سر', p => list(p.top)], ['نت‌های قلب', p => list(p.heart)], ['نت‌های پایه', p => list(p.base)],
      ['فصل‌ها', p => (p.seasons || []).map(FA.season).join('، ') || '—'], ['زمان استفاده', p => (p.times || []).map(FA.time).join('، ') || '—'],
      ['امتیاز من', p => S.ratings[p.id] ? `${fa(S.ratings[p.id])} از ۵` : '—']
    ];
    body.innerHTML = `<div class="table-wrap"><table class="cmp-table"><thead><tr><th scope="col">ویژگی</th>${ps.map(p => `<th scope="col"><button class="link" type="button" data-open="${esc(p.id)}" style="white-space:nowrap">${esc(p.name)}</button></th>`).join('')}</tr></thead><tbody>${rows.map(([l, g]) => `<tr><th scope="row">${l}</th>${ps.map(p => `<td>${esc(g(p))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="hint" style="margin-top:10px">در موبایل جدول را افقی بکش؛ ستون «ویژگی» چسبان می‌ماند.</p>`;
  }

  /* ================= wardrobe ================= */
  function renderWardrobe() {
    const entries = Object.entries(S.wardrobe).map(([id, v]) => ({ p: getP(id), id, ...v })).filter(x => x.p && !x.p.deleted);
    const counts = Object.fromEntries(ST.STATUSES.map(s => [s, 0])); entries.forEach(e => { counts[e.status]++; });
    const favs = [...S.favs].map(getP).filter(Boolean).filter(p => !p.deleted);
    const flt = dom.wardFilter || 'all';
    dom.wardChips.innerHTML = [['all', 'همه'], ['fav', 'علاقه‌مندی'], ...ST.STATUSES.map(s => [s, FA.status[s]])].map(([k, v]) => `<button class="chip" type="button" data-wf="${k}" aria-pressed="${flt === k}">${esc(v)}</button>`).join('');
    dom.wardStats.innerHTML = [...ST.STATUSES.map(s => ({ n: counts[s], l: FA.status[s] })), { n: favs.length, l: 'علاقه‌مندی' }].map(x => `<div class="stat"><b>${fa(x.n)}</b><span>${esc(x.l)}</span></div>`).join('');
    const filtered = entries.filter(e => flt === 'all' ? true : flt === 'fav' ? S.favs.has(e.id) : e.status === flt);
    dom.wardGrid.innerHTML = filtered.length ? filtered.map(e => cardHTML(e.p, 99)).join('')
      : `<div class="empty" style="grid-column:1/-1"><p>${entries.length ? 'در این دسته چیزی نیست.' : 'کمدت هنوز خالی است. اولین عطرت را پیدا کن.'}</p>${entries.length ? '' : '<button class="btn pri" type="button" data-go="find">شروع کشف</button>'}</div>`;
    markReadyImages(dom.wardGrid);
  }
  function exportData() {
    const blob = new Blob([JSON.stringify(ST.exportAll(), null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'larsi-perfume-finder-backup.json'; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('فایل پشتیبان ساخته شد');
  }
  function importData(file) {
    const r = new FileReader();
    r.onload = () => { try { ST.importAll(JSON.parse(r.result)); LPF.settings.refresh(); renderWardrobe(); updateWardrobeBadge(); toast('اطلاعات با موفقیت ادغام شد'); } catch { toast('فایل پشتیبان معتبر نیست'); } };
    r.onerror = () => toast('خواندن فایل ممکن نشد'); r.readAsText(file);
  }
  function updateWardrobeBadge() {
    const n = new Set([...S.favs, ...Object.keys(S.wardrobe)]).size;
    const b = dom.wardBadge; if (b) { b.hidden = !n; b.textContent = fa(n); }
    // Also sync the side-menu badge (introduced in 7.5)
    const side = $('#sideWardBadge'); if (side) { side.hidden = !n; side.textContent = fa(n); }
  }

  /* ================= favourites / compare / rating ================= */
  function toggleFav(id) {
    if (S.favs.has(id)) S.favs.delete(id); else S.favs.add(id);
    ST.saveFavs();
    const on = S.favs.has(id);
    $$(`[data-fav="${CSS.escape(id)}"]`).forEach(b => {
      b.classList.toggle('pri', on && b.classList.contains('btn'));
      b.setAttribute('aria-pressed', String(on));
      const span = b.querySelector('span'); if (span) span.textContent = on ? 'در علاقه‌مندی‌ها' : 'علاقه‌مندی';
    });
    if (F.fav && !on) render();
    updateWardrobeBadge();
    // v10.2 fix: the bottom nav has no data-go="ward" button (کمد من lives in the side menu),
    // so the querySelector returned null and every favourite tap threw a TypeError.
    const wardNavBtn = $('nav.bnav button[data-go="ward"]');
    if (wardNavBtn && wardNavBtn.getAttribute('aria-current') === 'page') renderWardrobe();
    toast(on ? 'به علاقه‌مندی‌ها اضافه شد' : 'از علاقه‌مندی‌ها حذف شد');
  }
  function toggleCompare(id) {
    if (compare.has(id)) compare.delete(id);
    else if (compare.size >= 4) { toast('حداکثر ۴ عطر قابل مقایسه است'); return; } else compare.add(id);
    const on = compare.has(id);
    $$(`[data-cmp="${CSS.escape(id)}"]`).forEach(b => b.setAttribute('aria-pressed', String(on)));
    if (dom.dlg.open && current && current.id === id) { const btn = $(`[data-cmp="${CSS.escape(id)}"]`, dom.dbody); if (btn) btn.querySelector('span').textContent = on ? 'حذف از مقایسه' : 'مقایسه'; }
    updateTray();
  }
  function updateTray() {
    const n = compare.size;
    dom.tray.hidden = n === 0;
    dom.trayText.textContent = `${fa(n)} عطر برای مقایسه${n < 2 ? ' (حداقل ۲)' : ''}`;
    dom.trayOpen.disabled = n < 2;
  }
  function setRating(id, n) {
    if (S.ratings[id] === n) delete S.ratings[id]; else S.ratings[id] = n;
    ST.saveRatings();
    const cur = S.ratings[id] || 0;
    $$('.rating button', dom.dbody).forEach((b, i) => { const on = i < cur; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
    toast(cur ? `امتیاز ${fa(cur)} از ۵ ثبت شد` : 'امتیاز حذف شد');
  }

  /* ================= URL state (deep links) ================= */
  function syncURL(detailId) {
    const u = new URL(location.href); const sp = u.searchParams;
    const p = sp.get('p');
    [...sp.keys()].forEach(k => sp.delete(k));
    if (F.q.trim()) sp.set('q', F.q.trim());
    // I4 fix: when opening a perfume, set ?p to THAT perfume's id. The old code re-set the
    // stale ?p value, so the URL bar (and a page refresh) showed the PREVIOUS perfume, not
    // the one currently open in the detail sheet.
    const pid = detailId || p;
    if (pid) sp.set('p', pid);
    try { history.replaceState(history.state, '', u); } catch { }
  }
  const openDetail = id => { const p = getP(id); if (!p || p.deleted) return; renderDetail(p); syncURL(id); LPF.analytics.track('detail', { id }); };
  function routeDeepLink() {
    const sp = new URL(location.href).searchParams;
    const k = sp.get('p');
    const w = sp.get('w');
    const q = sp.get('q') || '';
    if (w) showSharedWardrobe(w);
    // BUG-005 fix: if both `p` and `q` exist, prefer the detail view (deep link).
    // Don't simultaneously switch to the find view, which would leave the dialog open over it.
    if (k) {
      const p = byId.get(k) || bySlug.get(k);
      if (p && !p.deleted) renderDetail(p);
    } else if (q) {
      F.q = q;
      go('find');
      syncSearchInputs();
      render();
    }
  }

  /* ================= events ================= */
  function resetFilters() {
    Object.assign(F, { q: '', family: '', famSet: null, mood: null, moodFamilies: null, conc: '', season: '', time: '', note: '', brand: '', country: '', fav: false }); F.chars.clear();
    syncFilterUI(); syncSearchInputs(); render(); updateTray();
  }
  function syncFilterUI() {
    if (dom.fConc) dom.fConc.value = F.conc;
    if (dom.fSeason) dom.fSeason.value = F.season;
    if (dom.fBrand) dom.fBrand.value = F.brand;
    if (dom.sort) dom.sort.value = F.sort;
    if (dom.fNote) dom.fNote.value = F.note;
    if (dom.favOnly) dom.favOnly.setAttribute('aria-pressed', String(F.fav));
    $$('#charChips [data-char]').forEach(b => b.setAttribute('aria-pressed', String(F.chars.has(b.dataset.char))));
    // v8.4: sync the sheet chip groups + sort label + live counters (guards: elements may be absent before boot)
    setPressed($('#sheetFam'), 'data-sfam', F.family);
    setPressed($('#sheetConc'), 'data-sconc', F.conc);
    setPressed($('#sheetSeason'), 'data-sseason', F.season);
    setPressed($('#sheetBrand'), 'data-sbrand', F.brand);
    renderSortList(); updateFilterCounters();
  }
  function syncSearchInputs() { $('#q').value = F.q; $('#qClear').hidden = !F.q; $('#hq').value = F.q; $('#hqClear').hidden = !F.q; }
  function commitSearch(q) {
    F.q = String(q || '').trim(); F.famSet = null; F.family = ''; saveSearch(F.q); syncSearchInputs(); go('find'); render(); closeAllComboboxes();
    LPF.analytics.track('search', { query: F.q, results: view.length });
  }
  async function shareCurrent(p) {
    if (!p) return;
    const url = location.origin + location.pathname + '?p=' + encodeURIComponent(p.id);
    const data = { title: `${p.name} | ${p.brand}`, text: `${p.name} از ${p.brand} — لارسی`, url };
    try { if (navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(url); toast('لینک عطر کپی شد'); } } catch { /* cancelled */ }
  }

  function bind() {
    document.addEventListener('load', e => { const t = e.target; if (t.classList && t.classList.contains('lpf-img')) t.classList.add('ready'); }, true);
    document.addEventListener('error', e => { const t = e.target; if (t.classList && t.classList.contains('lpf-img')) t.style.display = 'none'; }, true);

    $$('nav.bnav button').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
    // Side menu (hamburger) — buttons inside use the same data-go delegation pattern
    $$('.side-nav button[data-go]').forEach(b => b.addEventListener('click', () => go(b.dataset.go)));
    // Menu open/close wiring
    const menuBtn = $('#menuBtn');
    const menuClose = $('#menuClose');
    const menuBackdrop = $('#menuBackdrop');
    if (menuBtn) menuBtn.addEventListener('click', () => setMenu(!menuOpen));
    if (menuClose) menuClose.addEventListener('click', () => setMenu(false));
    // v7.9.14: header sparkle button opens the AI assistant view.
    const sparkleBtn = $('#sparkleBtn');
    if (sparkleBtn) sparkleBtn.addEventListener('click', () => go('agent'));
    // v7.9.14: bottom-nav "بیشتر" opens the side menu (same as hamburger).
    const bnavMenu = $('#bnavMenu');
    if (bnavMenu) bnavMenu.addEventListener('click', () => setMenu(!menuOpen));
    if (menuBackdrop) menuBackdrop.addEventListener('click', () => setMenu(false));
    // Close on Escape when the menu is open
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && menuOpen) { e.preventDefault(); setMenu(false); } });
    // v8.5: desktop shell — the sidebar is persistent on ≥1024px. Initialize it open + keep it
    // in sync if the viewport crosses the breakpoint (e.g. rotating a tablet, resizing a window).
    const desktopMQ = matchMedia('(min-width:1024px)');
    const syncDesktopShell = () => { if (desktopMQ.matches) setMenu(true); };
    syncDesktopShell();
    desktopMQ.addEventListener('change', syncDesktopShell);
    // v8.2.1 audit (a11y, item 10): trap Tab focus inside the drawer while it's open so
    // the user cannot Tab to controls behind the backdrop. Wraps first⇄last focusable.
    document.addEventListener('keydown', e => {
      if (e.key !== 'Tab' || !menuOpen) return;
      const menu = $('#sideMenu'); if (!menu) return;
      const f = Array.from(menu.querySelectorAll('button, a[href]')).filter(el => !el.disabled && el.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    });

    // v8.2.1 audit (item 21): deep-link via URL hash so the PWA manifest shortcut (#ward)
    // and shareable links actually navigate to a view. Maps known view keys + the legacy
    // #wardrobe alias; unknown hashes are ignored. Runs on load and on hashchange.
    const HASH_VIEWS = { home: 'home', find: 'find', identify: 'identify', agent: 'agent', ward: 'ward', wardrobe: 'ward', set: 'set', settings: 'set', about: 'about' };
    const routeFromHash = () => {
      const h = (location.hash || '').replace(/^#/, '').toLowerCase();
      const v = HASH_VIEWS[h];
      if (v) go(v);
    };
    routeFromHash();
    window.addEventListener('hashchange', routeFromHash);

    // Contact dialog
    const contactBtn = $('#contactBtn');
    const contactDlg = $('#contactDlg');
    const contactClose = $('#contactClose');
    if (contactBtn && contactDlg) {
      contactBtn.addEventListener('click', () => {
        setMenu(false); // close side menu first
        setTimeout(() => {
          contactDlg.showModal();
          document.body.classList.add('lock');
        }, 200);
      });
    }
    if (contactClose) contactClose.addEventListener('click', () => { contactDlg.close(); document.body.classList.remove('lock'); });
    if (contactDlg) {
      contactDlg.addEventListener('click', e => { if (e.target === contactDlg) { contactDlg.close(); document.body.classList.remove('lock'); } });
      contactDlg.addEventListener('close', () => { document.body.classList.remove('lock'); });
    }

    // Body scroll lock + state reset on close for the three <dialog> modals
    // (detail sheet, compare sheet, lightbox). When a dialog closes — whether by
    // Escape, backdrop click, swipe-to-close, or our explicit closeLightbox() —
    // we MUST remove the body.lock class so the page can scroll again, and reset
    // any internal state so the next open() doesn't show stale content.
    [dom.dlg, dom.dlgCmp, dom.lb].forEach(d => {
      if (!d) return;
      d.addEventListener('close', () => {
        document.body.classList.remove('lock');
        if (d === dom.lb) {
          // Lightbox: full state reset (image src, caption, internal state)
          // (closeLightbox already does this, but the 'close' event fires even
          // when Escape is pressed — which doesn't go through closeLightbox.)
          lb.urls = []; lb.idx = 0; lb.base = '';
          dom.lbImg.removeAttribute('src');
          const cap = $('#lbCap'); if (cap) cap.textContent = '';
        }
        if (d === dom.dlg) {
          // Detail sheet: reset current so a stale re-open can't happen.
          // Note: we don't null `current` here because toggleFav/toggleCompare
          // rely on it during the close transition; they're idempotent.
        }
      });
    });

    // Focus trap inside any open <dialog>: Tab on the last focusable element
    // wraps to the first, and Shift+Tab on the first wraps to the last.
    // This is the WCAG-recommended pattern for modal dialogs.
    const FOCUSABLE = 'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
    [dom.dlg, dom.dlgCmp, dom.lb].forEach(d => {
      if (!d) return;
      d.addEventListener('keydown', e => {
        if (e.key !== 'Tab' || !d.open) return;
        const focusable = $$(FOCUSABLE, d).filter(el => el.offsetParent !== null || el === document.activeElement);
        if (focusable.length < 2) return;
        const first = focusable[0], last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault(); last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault(); first.focus();
        }
      });
    });

    // theme toggle lives in settings.js (cycles auto → dark → light)
    $('#agentChips').addEventListener('click', e => { const b = e.target.closest('[data-q]'); if (b) agentView(b.dataset.q); });

    // ============ IDENTIFY view bindings (v8.3: two buttons + preview/run split) ============
    const idDrop = $('#idDrop'), idFile = $('#idFile'), idFileCam = $('#idFileCam'),
      idRetake = $('#idRetake'), idGalleryBtn = $('#idGalleryBtn'), idCameraBtn = $('#idCameraBtn'), idRun = $('#idRun');
    if (idDrop) {
      // Click the drop zone (but not its inner buttons) → gallery picker; keyboard too.
      idDrop.addEventListener('click', e => { if (e.target.closest('button')) return; if (idFile) idFile.click(); });
      idDrop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (idFile) idFile.click(); } });
      ['dragenter', 'dragover'].forEach(ev => idDrop.addEventListener(ev, e => { e.preventDefault(); idDrop.classList.add('dragover'); }));
      ['dragleave', 'drop'].forEach(ev => idDrop.addEventListener(ev, e => { e.preventDefault(); idDrop.classList.remove('dragover'); }));
      idDrop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) showIdentifyPreview(f); });
    }
    if (idGalleryBtn && idFile) idGalleryBtn.addEventListener('click', () => idFile.click());
    // v8.5: "گرفتن عکس با دوربین" now opens a live in-browser camera (getUserMedia) capturing a
    // full-resolution frame — far more accurate for identification than the low-res photo the
    // capture=environment file input returns, AND it works on desktop webcams. Falls back to the
    // file input (idFileCam) when getUserMedia is unavailable or permission is denied.
    const camDlg = $('#dlgCam'), camVideo = $('#camVideo'), camShot = $('#camShot'),
      camClose = $('#camClose'), camSwitch = $('#camSwitch'), camError = $('#camError'), camHint = $('#camHint');
    let camStream = null, camFacing = 'environment';
    const stopCamStream = () => { if (camStream) { camStream.getTracks().forEach(t => { try { t.stop(); } catch {} }); camStream = null; } };
    const closeCamera = () => { stopCamStream(); if (camDlg && camDlg.open) camDlg.close(); if (camVideo) camVideo.srcObject = null; };
    const showCamError = (title, msg, offerFallback) => {
      if (!camError) return;
      camError.hidden = false; if (camHint) camHint.hidden = true;
      camError.innerHTML = `<b>${esc(title)}</b><span>${esc(msg)}</span>${offerFallback ? '<button class="btn ghost" type="button" id="camFallback" style="margin-top:8px">انتخاب از فایل</button>' : ''}`;
      const fb = $('#camFallback'); if (fb) fb.addEventListener('click', () => { closeCamera(); if (idFileCam) idFileCam.click(); });
    };
    const startCamera = async () => {
      if (!camVideo) return;
      if (camError) { camError.hidden = true; }
      if (camHint) camHint.hidden = false;
      stopCamStream();
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('unsupported');
        camStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: camFacing }, width: { ideal: 1920 }, height: { ideal: 1440 } },
          audio: false
        });
        camVideo.srcObject = camStream;
        await camVideo.play().catch(() => {});
        // Show the switch button only when multiple video inputs exist (e.g. front+back on phones).
        if (camSwitch) {
          const devs = await navigator.mediaDevices.enumerateDevices().catch(() => []);
          camSwitch.hidden = devs.filter(d => d.kind === 'videoinput').length < 2;
        }
      } catch (e) {
        const name = e && e.name || '';
        if (name === 'NotAllowedError' || name === 'SecurityError') showCamError('دسترسی دوربین رد شد', 'برای گرفتن عکس، اجازهٔ استفاده از دوربین را بده. یا از گالری عکس انتخاب کن.', true);
        else if (name === 'NotFoundError' || name === 'OverconstrainedError') showCamError('دوربین پیدا نشد', 'دوربینی روی این دستگاه detected نشد. می‌توانی از گالری عکس انتخاب کنی.', true);
        else if (e && e.message === 'unsupported') showCamError('دوربین پشتیبانی نمی‌شود', 'مرورگرت از دوربین زند پشتیبانی نمی‌کند. عکس را از گالری انتخاب کن.', true);
        else showCamError('خطای دوربین', 'باز شدن دوربین ناموفق بود. دوباره تلاش کن یا از گالری عکس انتخاب کن.', true);
      }
    };
    const openCamera = () => {
      if (!camDlg || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) { if (idFileCam) idFileCam.click(); return; }
      if (camDlg.open) return;
      camDlg.showModal();
      startCamera();
    };
    const captureShot = () => {
      if (!camVideo || !camStream) return;
      const w = camVideo.videoWidth, h = camVideo.videoHeight;
      if (!w || !h) { showCamError('عکس آماده نیست', 'دوربین هنوز آماده نشده. یک ثانیه صبر کن و دوباره بزن.', false); return; }
      // Draw the FULL-resolution video frame (not the small preview) — this is the accuracy win:
      // the old capture=environment input often returned a ~640px photo; this captures up to 1920×1440.
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      // Un-mirror: the preview is mirrored for natural feel, so flip the captured frame back.
      ctx.translate(w, 0); ctx.scale(-1, 1);
      ctx.drawImage(camVideo, 0, 0, w, h);
      c.toBlob(blob => {
        if (!blob) { showCamError('عکس گرفته نشد', 'تبدیل تصویر ناموفق بود. دوباره تلاش کن.', true); return; }
        const file = new File([blob], 'camera-capture.jpg', { type: 'image/jpeg', lastModified: Date.now() });
        closeCamera();
        showIdentifyPreview(file);
      }, 'image/jpeg', 0.92);
    };
    if (idCameraBtn) idCameraBtn.addEventListener('click', openCamera);
    if (camShot) camShot.addEventListener('click', captureShot);
    if (camClose) camClose.addEventListener('click', closeCamera);
    if (camSwitch) camSwitch.addEventListener('click', () => { camFacing = camFacing === 'environment' ? 'user' : 'environment'; startCamera(); });
    if (camDlg) camDlg.addEventListener('close', () => { stopCamStream(); if (camVideo) camVideo.srcObject = null; });
    if (camDlg) camDlg.addEventListener('cancel', e => { e.preventDefault(); closeCamera(); }); // Esc → stop camera, don't leave stream running
    // Both inputs reset their own value after picking so the SAME file can be re-selected later.
    if (idFile) idFile.addEventListener('change', e => { if (e.target.files[0]) showIdentifyPreview(e.target.files[0]); e.target.value = ''; });
    if (idFileCam) idFileCam.addEventListener('change', e => { if (e.target.files[0]) showIdentifyPreview(e.target.files[0]); e.target.value = ''; });
    if (idRun) idRun.addEventListener('click', () => runIdentify());
    if (idRetake) idRetake.addEventListener('click', resetIdentifyView);

    // global click delegation
    document.addEventListener('click', e => {
      const t = e.target;
      let x;
      if (t.closest('[data-retry]')) { location.reload(); return; }
      // v7.9.14: generic [data-go] delegation — covers hero buttons, bnav, side-nav, anywhere.
      if (x = t.closest('[data-go]')) { const v = x.dataset.go; if (v) { go(v); window.scrollTo({ top: 0, behavior: 'smooth' }); } return; }
      if (x = t.closest('[data-fav]')) { toggleFav(x.dataset.fav); return; }
      if (x = t.closest('[data-cmp]')) { toggleCompare(x.dataset.cmp); return; }
      if (x = t.closest('[data-dislike]')) { S.disliked.add(x.dataset.dislike); ST.saveDisliked(); const a = x.closest('.card'); if (a) a.remove(); toast('این پیشنهاد دیگر نمایش داده نمی‌شود'); return; }
      if (x = t.closest('[data-open]')) { openDetail(x.dataset.open); return; }
      if (x = t.closest('[data-mood]')) { const m = MOODS[+x.dataset.mood]; F.mood = m[1]; F.moodFamilies = new Set(m[2]); F.family = ''; F.famSet = null; F.q = ''; syncSearchInputs(); go('find'); render(); return; }
      if (x = t.closest('[data-fam]')) { F.family = x.dataset.fam; F.famSet = null; F.mood = null; F.moodFamilies = null; F.q = ''; syncSearchInputs(); go('find'); render(); return; }
      if (x = t.closest('#famChips [data-f]')) { F.family = x.dataset.f; F.famSet = null; F.mood = null; F.moodFamilies = null; render(); return; }
      if (x = t.closest('[data-brand]')) { F.brand = x.dataset.brand; F.famSet = null; go('find'); syncFilterUI(); render(); return; }
      if (x = t.closest('[data-country]')) { F.country = x.dataset.country; F.famSet = null; go('find'); syncFilterUI(); render(); return; }
      if (x = t.closest('[data-suggest-query]')) { commitSearch(x.dataset.suggestQuery); return; }
      if (x = t.closest('[data-unset]')) { const k = x.dataset.unset; if (k.startsWith('char:')) F.chars.delete(k.slice(5)); else if (k === 'famSet') F.famSet = null; else if (k === 'mood') { F.mood = null; F.moodFamilies = null; } else F[k] = ''; syncFilterUI(); render(); return; }
      if (t.closest('[data-reset]')) { resetFilters(); return; }
      if (x = t.closest('[data-wf]')) { dom.wardFilter = x.dataset.wf; renderWardrobe(); return; }
      if (x = t.closest('[data-lightbox]')) { const urls = $$('[data-lightbox]', dom.dbody).map(i => i.dataset.lightbox); openLightbox(urls, urls.indexOf(x.dataset.lightbox), `${current ? current.name + ' · ' + current.brand : ''}`); return; }
      if (t.closest('#dShare')) { shareCurrent(current); return; }
      if (t.closest('#dReport')) { reportDefect(current); return; }
      if (x = t.closest('[data-rate]')) { if (current) setRating(current.id, +x.dataset.rate); return; }
      if (t.closest('#dSave') && current) {
        const st = $('[data-status][aria-pressed="true"]', dom.dbody);
        const note = $('#dNote').value.trim();
        if (!st && !note) { toast('ابتدا یک وضعیت انتخاب کن یا یادداشت بنویس'); return; }
        // Preserve existing status when user deselects all chips — previously defaulted to 'owned', silently flipping wishlist→owned.
        const prev = S.wardrobe[current.id];
        const status = st ? st.dataset.status : (prev && prev.status) || 'wishlist';
        S.wardrobe[current.id] = { status, note, updatedAt: new Date().toISOString() };
        ST.saveWardrobe(); updateWardrobeBadge(); renderWardrobe(); toast('در کمد عطر ذخیره شد'); renderDetail(current); return;
      }
      if (t.closest('#dUnsave') && current) { delete S.wardrobe[current.id]; ST.saveWardrobe(); updateWardrobeBadge(); renderWardrobe(); toast('از کمد حذف شد'); renderDetail(current); return; }
      if (t.closest('#wExport')) { exportData(); return; }
      if (t.closest('#wImport')) { $('#importFile').click(); return; }
      if (t.closest('#wShare')) { shareWardrobe(); return; }
    });

    // wardrobe status chips inside the detail sheet (single-select)
    dom.dbody.addEventListener('click', e => {
      const st = e.target.closest('[data-status]'); if (!st || !current) return;
      const on = st.getAttribute('aria-pressed') === 'true';
      $$('[data-status]', dom.dbody).forEach(x2 => x2.setAttribute('aria-pressed', 'false'));
      if (!on) st.setAttribute('aria-pressed', 'true');
    });
    $('#importFile').onchange = e => { if (e.target.files[0]) importData(e.target.files[0]); e.target.value = ''; };

    // filters — v8.4: filter button opens the Bottom Sheet; <select>s retired → chip groups.
    $('#filterBtn').addEventListener('click', openFilterSheet);
    const filterClose = $('#filterClose'); if (filterClose) filterClose.addEventListener('click', closeFilterSheet);
    const filterApply = $('#filterApply'); if (filterApply) filterApply.addEventListener('click', closeFilterSheet);
    const filterResetEl = $('#filterReset'); if (filterResetEl) filterResetEl.addEventListener('click', resetFilters);
    $('#sortBtn').addEventListener('click', openSortSheet);
    const sortClose = $('#sortClose'); if (sortClose) sortClose.addEventListener('click', closeSortSheet);
    dom.favOnly.addEventListener('click', () => { F.fav = !F.fav; dom.favOnly.setAttribute('aria-pressed', String(F.fav)); render(); });
    dom.charChips.addEventListener('click', e => { const b = e.target.closest('[data-char]'); if (!b) return; const c = b.dataset.char; if (F.chars.has(c)) F.chars.delete(c); else F.chars.add(c); b.setAttribute('aria-pressed', String(F.chars.has(c))); render(); });
    // Sheet chip groups — single-select; tapping the active chip clears it. State → shared F → render().
    const dlgFilter = $('#dlgFilter');
    if (dlgFilter) {
      dlgFilter.addEventListener('click', e => {
        const b = e.target.closest('[data-sfam],[data-sconc],[data-sseason],[data-sbrand]');
        if (!b) return;
        if (b.hasAttribute('data-sfam'))        { F.family = (F.family === b.dataset.sfam) ? '' : b.dataset.sfam; F.famSet = null; setPressed($('#sheetFam'), 'data-sfam', F.family); }
        else if (b.hasAttribute('data-sconc'))   { F.conc = (F.conc === b.dataset.sconc) ? '' : b.dataset.sconc; setPressed($('#sheetConc'), 'data-sconc', F.conc); }
        else if (b.hasAttribute('data-sseason')) { F.season = (F.season === b.dataset.sseason) ? '' : b.dataset.sseason; setPressed($('#sheetSeason'), 'data-sseason', F.season); }
        else if (b.hasAttribute('data-sbrand'))  { F.brand = (F.brand === b.dataset.sbrand) ? '' : b.dataset.sbrand; setPressed($('#sheetBrand'), 'data-sbrand', F.brand); }
        render();
      });
    }
    const brandSearch = $('#sheetBrandSearch');
    if (brandSearch) brandSearch.addEventListener('input', () => renderSheetBrand(brandSearch.value));
    const brandMore = $('#sheetBrandMore');
    if (brandMore) brandMore.addEventListener('click', () => { _brandShown += 48; renderSheetBrand(brandSearch && brandSearch.value); });
    // Sort sheet: radio list. Tapping an option sets F.sort + closes + renders.
    const sortList = $('#sortList');
    if (sortList) sortList.addEventListener('click', e => { const b = e.target.closest('[data-sort]'); if (!b) return; F.sort = b.dataset.sort; renderSortList(); closeSortSheet(); render(); });
    // Dialog close cleanup — fires for backdrop / Esc / drag-close / explicit close.
    // Restores body scroll, aria-expanded, and focus to the trigger button.
    [['#dlgFilter', '#filterBtn'], ['#dlgSort', '#sortBtn']].forEach(([dSel, bSel]) => {
      const d = $(dSel); if (!d) return;
      d.addEventListener('close', () => { document.body.classList.remove('lock'); const btn = $(bSel); if (btn) { btn.setAttribute('aria-expanded', 'false'); btn.focus(); } });
    });
    dom.loadMore.addEventListener('click', appendMore);
    sentinelIO = new IntersectionObserver(es => { if (es.some(x2 => x2.isIntersecting) && shown < view.length && shown > 0) appendMore(); }, { rootMargin: '600px 0px' });
    sentinelIO.observe($('#sentinel'));

    // compare tray
    dom.trayClear.addEventListener('click', () => { compare.clear(); $$('[data-cmp]').forEach(b => b.setAttribute('aria-pressed', 'false')); updateTray(); });
    dom.trayOpen.addEventListener('click', () => { renderCompare(); if (!dom.dlgCmp.open) { dom.dlgCmp.showModal(); document.body.classList.add('lock'); } });

    // lightbox tools
    $('#lbClose').addEventListener('click', closeLightbox);
    // v8.2.1 audit (RTL): prev/next actions now match their labels — قبلی→previous
    // (lbGo(-1)), بعدی→next (lbGo(+1)). Previously both were swapped, so clicking
    // "تصویر قبلی" showed the NEXT image. Arrow icons fixed in index.html (.ic.flip).
    $('#lbPrev').addEventListener('click', () => lbGo(-1));
    $('#lbNext').addEventListener('click', () => lbGo(1));
    // On-image prev/next buttons (Instagram-style) — same handlers, hidden on narrow screens via CSS
    const lbNavPrev = $('#lbNavPrev'); if (lbNavPrev) lbNavPrev.addEventListener('click', () => lbGo(-1));
    const lbNavNext = $('#lbNavNext'); if (lbNavNext) lbNavNext.addEventListener('click', () => lbGo(1));
    // Close on backdrop click + Escape (extra cleanup of body.lock)
    dom.lb.addEventListener('click', e => { if (e.target === dom.lb) closeLightbox(); });
    dom.lb.addEventListener('cancel', closeLightbox);  // triggered by Escape on <dialog>
    bindLightboxSwipe();

    // v8.2.1 audit (a11y, item 11): keyboard support for the lightbox and gallery.
    // ArrowLeft/Right navigate images when the lightbox is open (RTL: ← = next, → = previous,
    // matching the corrected buttons + swipe). Enter/Space on a focused gallery thumbnail
    // opens the lightbox via the existing click handler (thumbs now have tabindex+role=button).
    document.addEventListener('keydown', e => {
      if (dom.lb.open) {
        if (e.key === 'ArrowLeft') { e.preventDefault(); lbGo(1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); lbGo(-1); }
      } else if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('[data-lightbox]')) {
        e.preventDefault(); e.target.click();
      }
    });

    // agent form
    const agentForm = $('#agentForm'), agentInput = $('#agentInput'), agentSend = agentForm && agentForm.querySelector('.icon-send');
    if (agentForm) agentForm.addEventListener('submit', e => { e.preventDefault(); const v = agentInput.value.trim(); if (!v) return; agentView(v); agentInput.value = ''; if (agentSend) agentSend.disabled = true; agentInput.focus(); });
    if (agentInput && agentSend) agentInput.addEventListener('input', () => { agentSend.disabled = !agentInput.value.trim(); });
    // v8.2.1 audit (item 5): hero search form submit — the "جستجو" button used to reload
    // the page because the inline onsubmit="return false" was CSP-blocked (script-src has
    // no 'unsafe-inline') and only the Enter-key path was wired. Enter is still handled by
    // the combobox keydown; this covers the explicit submit button.
    const heroSearchForm = $('#heroSearchForm');
    if (heroSearchForm) heroSearchForm.addEventListener('submit', e => { e.preventDefault(); commitSearch($('#hq').value); });

    // v7.9.15: AI smart search now reads from the unified #q search bar
    // (was a separate #aiFindInput — the two-bar duplication is removed).
    const aiFindBtn = $('#aiFindBtn'), aiFindInput = $('#q'), aiFindResults = $('#aiFindResults');
    if (aiFindBtn && aiFindInput) {
      const runAISearch = () => {
        const query = aiFindInput.value.trim();
        if (!query || query.length < 2) return;
        LPF.analytics.track('search', { query, results: 0 });
        // Show loading
        if (aiFindResults) {
          aiFindResults.hidden = false;
          aiFindResults.innerHTML = '<div class="ai-loading"><div class="dots"><i></i><i></i><i></i></div></div>';
        }
        // Use the agent's scoring engine (synchronous — no network)
        setTimeout(() => {
          const intent = LPF.agent.parseIntent(query);
          const results = LPF.agent.scoreAndRank(intent, 5);
          if (!results.length) {
            if (aiFindResults) aiFindResults.innerHTML = '<p class="muted" style="padding:14px;text-align:center">چیزی پیدا نشد. کلمات دیگری امتحان کن.</p>';
            return;
          }
          if (aiFindResults) {
            aiFindResults.innerHTML = results.map(({ p, reasons }) => `
              <div class="ai-result-card" role="button" tabindex="0" data-open="${esc(p.id)}">
                ${mediaHTML(p, 99, p.name)}
                <div class="info">
                  <b>${esc(p.name)}</b>
                  <small>${esc(p.brand)} · ${esc(reasons[0] || '')}</small>
                </div>
              </div>`).join('');
            markReadyImages(aiFindResults);
          }
        }, 300);
      };
      aiFindBtn.addEventListener('click', runAISearch);
      aiFindInput.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); runAISearch(); } });
    }

    // keyboard
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') closeAllComboboxes();
      const typing = /^(input|textarea|select)$/i.test((document.activeElement || {}).tagName || '');
      if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); go('find'); setTimeout(() => $('#q').focus(), 60); }
    });
    window.addEventListener('online', () => loadWeather(true));
    window.addEventListener('offline', () => { LPF.wx.ok = false; drawWeather(); });
  }

  /* ================= gift guide (three questions, no account) ================= */
  const GIFT_STEPS = [
    { key: 'who', q: 'هدیه برای کیست؟', opts: [['me', 'خودم'], ['partner', 'عزیزم'], ['formal', 'همکار / رسمی'], ['young', 'جوان']] },
    { key: 'vibe', q: 'چه حسی مدنظر است؟', opts: [['classic', 'کلاسیک و باوقار'], ['warm', 'گرم و شبانه'], ['sweet', 'شیرین'], ['fresh', 'تازه و شاداب']] },
    { key: 'season', q: 'برای چه فصلی؟', opts: [['spring', 'بهار'], ['summer', 'تابستان'], ['autumn', 'پاییز'], ['winter', 'زمستان'], ['any', 'هر وقت']] }
  ];
  // v10.2 fix: the map used the legacy fictional Larsi labels (Petal Garden, Wood & Root…) which
  // occur 0 times in the catalogue (real Fragrantica families only), so the family scoring in
  // giftGuide() never fired and the gift guide ignored the who/vibe answers entirely.
  // Rebuilt with real family names present in data/perfumes-*.json.
  const GIFT_MAP = {
    who: { me: null, partner: ['Floral', 'Floral Woody Musk', 'Oriental Vanilla'], formal: ['Woody Aromatic', 'Woody Spicy', 'Leather', 'Chypre'], young: ['Citrus Aromatic', 'Aromatic Fruity', 'Floral Fruity', 'Citrus'] },
    vibe: { classic: ['Chypre', 'Woody', 'Woody Chypre', 'Leather'], warm: ['Oriental Vanilla', 'Oriental Woody', 'Oriental', 'Oriental Spicy'], sweet: ['Gourmand', 'Oriental Vanilla', 'Citrus Gourmand', 'Floral Fruity Gourmand'], fresh: ['Citrus', 'Citrus Aromatic', 'Aromatic Aquatic', 'Aromatic Green'] }
  };
  function giftGuide() {
    LPF.analytics.track('gift');
    const answers = {};
    let step = 0;
    const dlg = document.createElement('dialog');
    dlg.className = 'wide'; dlg.style.maxWidth = '520px'; dlg.style.borderRadius = '24px';
    dlg.innerHTML = `<div class="sheet" style="padding:22px">
      <h3>راهنمای هدیه</h3>
      <p class="sub" id="ggStep" style="margin:6px 0 12px"></p>
      <div class="chips" id="ggChips"></div>
      <div id="ggResults"></div>
      <div class="acts"><button class="btn ghost" type="button" id="ggClose">بستن</button></div></div>`;
    document.body.append(dlg); dlg.showModal();
    const close = () => { dlg.close(); setTimeout(() => dlg.remove(), 300); };
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    $('#ggClose', dlg).onclick = close;
    function draw() {
      $('#ggResults', dlg).innerHTML = '';
      if (step < GIFT_STEPS.length) {
        const s = GIFT_STEPS[step];
        $('#ggStep', dlg).textContent = `پرسش ${fa(step + 1)} از ۳ — ${s.q}`;
        $('#ggChips', dlg).innerHTML = s.opts.map(([v, label]) => `<button class="chip" type="button" data-gg="${v}">${label}</button>`).join('');
      } else {
        $('#ggStep', dlg).textContent = 'این‌ها هدیه‌های خوبی از بانک ما هستند:';
        $('#ggChips', dlg).innerHTML = '';
        const fams = new Set([...(GIFT_MAP.who[answers.who] || []), ...(GIFT_MAP.vibe[answers.vibe] || [])]);
        const season = answers.season && answers.season !== 'any' ? answers.season : null;
        const scored = live.map(p => {
          if (p.deleted) return null;
          let score = 0; const why = [];
          if (fams.has(p.family)) { score += 3; why.push('خانواده‌ی ' + FA.family(p.family)); }
          else if ([...fams].some(f => p.family2 === f)) { score += 2; why.push('نزدیک به ' + FA.family(p.family2)); }
          if (season && (p.seasons || []).includes(season)) { score += 2; why.push('مناسب ' + FA.season(season)); }
          if (p.rank) score += Math.max(0, 3 - p.rank / 400);
          return score > 0 ? { p, score, why } : null;
        }).filter(Boolean).sort((a, b) => b.score - a.score).slice(0, 6);
        $('#ggResults', dlg).innerHTML = scored.length ? `<div class="grid" style="grid-template-columns:repeat(2,1fr)">${scored.map(({ p, why }) => `<article class="card" style="--liq:${famLiq(p.family)}"><button class="open" type="button" data-open="${esc(p.id)}" aria-label="${esc(p.brand + ' ' + p.name)}">${mediaHTML(p, 99)}<span class="brand-n">${esc(p.brand)}</span><span class="name">${esc(p.name)}</span>${why.length ? `<span class="mini">${esc(why.join('، '))}</span>` : ''}</button></article>`).join('')}</div>` : '<p class="muted">چیزی پیدا نشد؛ پرسش‌ها را دوباره امتحان کن.</p>';
      }
    }
    dlg.addEventListener('click', e => {
      const b = e.target.closest('[data-gg]');
      if (!b) return;
      const s = GIFT_STEPS[step];
      answers[s.key] = b.dataset.gg;
      step++; draw();
    });
    draw();
  }

  /* ================= shared wardrobe (no account) ================= */
  // Single source of truth for status letter mapping — fixes two bugs:
  //  (a) export used to default unknown statuses to 's' (sold); now defaults to 'w' (wishlist).
  //  (b) import/export round-trip is now symmetric and explicit.
  const STATUS_TO_LETTER = { owned: 'o', wishlist: 'w', tested: 't', sold: 's' };
  const LETTER_TO_STATUS = { o: 'owned', w: 'wishlist', t: 'tested', s: 'sold' };
  const b64url = { enc: s => btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''), dec: s => decodeURIComponent(escape(atob(s.replace(/-/g, '+').replace(/_/g, '/')))) };
  function shareWardrobe() {
    const ids = [...S.favs, ...Object.keys(S.wardrobe)];
    if (!ids.length) { toast('کمدت هنوز خالی است؛ چیزی برای اشتراک نیست'); return; }
    LPF.analytics.track('share');
    const payload = {
      f: [...S.favs],
      // Look up status letter via the shared map; unknown/missing → 'w' (wishlist), never 's' (sold).
      w: Object.entries(S.wardrobe).map(([id, v]) => [id, STATUS_TO_LETTER[v && v.status] || 'w', S.ratings[id] || 0]),
      at: new Date().toISOString().slice(0, 10)
    };
    const url = location.origin + location.pathname + '?w=' + b64url.enc(JSON.stringify(payload));
    if (url.length > 6000) { toast('کمد خیلی بزرگ است برای اشتراک با لینک؛ از خروجی پشتیبان استفاده کن'); return; }
    const data = { title: 'کمد عطر من — لارسی', text: `کمد عطر من با ${fa(ids.length)} عطر — با لارسی ببین:`, url };
    (async () => { try { if (navigator.share) await navigator.share(data); else { await navigator.clipboard.writeText(url); toast('لینک کمد کپی شد'); } } catch { /* cancelled */ } })();
  }
  function showSharedWardrobe(encoded) {
    let payload;
    try { payload = JSON.parse(b64url.dec(encoded)); } catch { toast('لینک کمد معتبر نیست'); return; }
    // Defensive shape validation: payload.f and payload.w must be arrays.
    // A crafted link like {"f":[],"w":[null]} used to throw an uncaught TypeError inside .map,
    // which propagated up through routeDeepLink → init and silently skipped registerSW().
    const fArr = Array.isArray(payload && payload.f) ? payload.f : [];
    const wArr = Array.isArray(payload && payload.w) ? payload.w : [];
    const rows = [
      ...fArr.map(id => ({ id, fav: true })),
      ...wArr.map(e => {
        if (!Array.isArray(e)) return null;            // non-array element → skip
        const [id, st, r] = e;
        if (id == null) return null;                    // missing id → skip
        return { id, st, r };
      }).filter(Boolean)
    ];
    const seen = new Map();
    for (const r of rows) {
      const prev = seen.get(r.id) || { id: r.id };
      if (r.fav) prev.fav = true;
      if (r.st) { prev.st = r.st; prev.r = r.r; }
      seen.set(r.id, prev);
    }
    const statusLetter = { o: 'دارم', w: 'می‌خواهم', t: 'تست کردم', s: 'فروختم' };
    const dlg = document.createElement('dialog');
    dlg.className = 'wide'; dlg.style.maxWidth = '560px'; dlg.style.borderRadius = '24px';
    dlg.innerHTML = `<div class="sheet" style="padding:22px">
      <h3>کمد عطر اشتراکی</h3>
      <p class="sub" style="margin:6px 0 12px">این کمد با لینک به اشتراک گذاشته شده — بدون حساب و بدون ارسال داده.</p>
      <div class="grid" style="grid-template-columns:repeat(2,1fr)">${[...seen.values()].map(r => {
        const p = getP(r.id);
        if (!p || p.deleted) return '';
        const badges = [r.fav ? 'علاقه‌مندی' : null, r.st ? statusLetter[r.st] : null, r.r ? `${fa(r.r)} ستاره` : null].filter(Boolean).join(' · ');
        return `<article class="card" style="--liq:${famLiq(p.family)}"><button class="open" type="button" data-open="${esc(p.id)}" aria-label="${esc(p.brand + ' ' + p.name)}">${mediaHTML(p, 99)}<span class="brand-n">${esc(p.brand)}</span><span class="name">${esc(p.name)}</span>${badges ? `<span class="mini">${esc(badges)}</span>` : ''}</button></article>`;
      }).join('')}</div>
      <div class="acts"><button class="btn pri" type="button" id="swSave">افزودن به کمد من</button><button class="btn ghost" type="button" id="swClose">بستن</button></div></div>`;
    document.body.append(dlg); dlg.showModal();
    const close = () => { dlg.close(); setTimeout(() => dlg.remove(), 300); };
    dlg.addEventListener('click', e => { if (e.target === dlg) close(); });
    $('#swClose', dlg).onclick = close;
    $('#swSave', dlg).onclick = () => {
      let n = 0;
      const now = new Date().toISOString();
      for (const r of seen.values()) {
        if (r.fav) S.favs.add(r.id);
        if (r.st) {
          // Merge, never overwrite: preserve the user's existing status AND note uniformly.
          // Previously the condition `prev.status !== 'wishlist'` treated wishlist as overridable,
          // which contradicted the "preserve existing status" promise. Now any existing status wins.
          const prev = S.wardrobe[r.id] || {};
          const incomingStatus = LETTER_TO_STATUS[r.st] || 'wishlist';
          S.wardrobe[r.id] = {
            status: prev && prev.status ? prev.status : incomingStatus,
            note: prev && prev.note ? prev.note : '',
            updatedAt: now
          };
        }
        // Rating: only set if the user has none — never overwrite an existing rating with a friend's.
        if (r.r && !S.ratings[r.id]) {
          const clamped = Math.min(5, Math.max(1, Number(r.r) || 0));
          if (Number.isFinite(clamped)) S.ratings[r.id] = clamped;
        }
        if (r.fav || r.st) n++;
      }
      ST.saveFavs(); ST.saveWardrobe(); ST.saveRatings();
      updateWardrobeBadge(); renderWardrobe();
      toast(`${fa(n)} عطر به کمد تو اضافه شد`);
      close();
    };
  }

  /* ================= service worker ================= */
  function registerSW() {
    if (!('serviceWorker' in navigator) || !/^https?:$/.test(location.protocol)) return;
    const hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('./sw.js').catch(() => { });
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadController) toast('نسخه جدید آماده است', { label: 'بارگذاری مجدد', run: () => location.reload() }); });
  }

  /* ================= boot ================= */
  function buildFilterOptions() {
    const count = key => { const m = new Map(); live.forEach(p => [].concat(p[key] || []).forEach(v => m.set(v, (m.get(v) || 0) + 1))); return m; };
    // v8.4: the old <select>s (fConc/fSeason/fBrand) are retired; the filter-sheet chip groups
    // are the source of truth now. Brand list is stored once + sliced with show-more.
    _brandAll = [...new Set(live.map(p => p.brand))].filter(b => b !== UNKNOWN_BRAND).sort((a, b) => a.localeCompare(b, 'en'));
    if (live.some(p => p.brand === UNKNOWN_BRAND)) _brandAll.push(UNKNOWN_BRAND);
    _brandShown = 24;
    renderSheetFam(); renderSheetConc(); renderSheetSeason(); renderSheetBrand('');
    dom.charChips.innerHTML = [...count('character')].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([c]) => `<button class="chip" type="button" data-char="${esc(c)}" aria-pressed="false">${esc(FA.char(c))}</button>`).join('');
  }

  /* ---- Speed optimization: store interval handles and clear them on pagehide (BUG-006 fix) ---- */
  let clockTimer = null, wxTimer = null;
  function startTimers() {
    clockTimer = setInterval(tickClock, 1000);
    wxTimer = setInterval(() => loadWeather(true), (cfg.weather.refreshMinutes || 30) * 60000);
    // Pause timers when tab is hidden, resume when visible (saves CPU + battery)
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (clockTimer) { clearInterval(clockTimer); clockTimer = null; }
        if (wxTimer) { clearInterval(wxTimer); wxTimer = null; }
      } else if (!clockTimer) {
        clockTimer = setInterval(tickClock, 1000);
        wxTimer = setInterval(() => loadWeather(true), (cfg.weather.refreshMinutes || 30) * 60000);
        // Also refresh the clock + weather immediately so the UI isn't stale when the user returns
        tickClock(); loadWeather(true);
      }
    });
    // Final cleanup
    window.addEventListener('pagehide', () => {
      if (clockTimer) clearInterval(clockTimer);
      if (wxTimer) clearInterval(wxTimer);
      if (heroPotdTimer) clearInterval(heroPotdTimer);
    });
  }

  async function init() {
    ['grid', 'loadMore', 'count', 'filterPanel', 'activeChips', 'favOnly', 'toast', 'tray', 'trayText', 'trayOpen', 'trayClear', 'dbody', 'wardGrid', 'wardChips', 'wardStats', 'charChips', 'wardBadge', 'famChips']
      .forEach(k => { dom[k] = $('#' + ({ count: 'resultCount', activeChips: 'activeChips', wardGrid: 'wardGrid', wardChips: 'wardChips', wardStats: 'wardStats' }[k] || k)); });
    dom.dlg = $('#dlg'); dom.dlgCmp = $('#dlgCmp'); dom.lb = $('#lb'); dom.lbImg = $('#lbImg');
    dom.fConc = $('#fConc'); dom.fSeason = $('#fSeason'); dom.fBrand = $('#fBrand'); dom.fNote = $('#fNote'); dom.sort = $('#sortSel');
    dom.wardFilter = 'all';
    // Speed: render skeletons BEFORE binding (so the user sees immediate feedback)
    dom.grid.innerHTML = skeletons(6);
    // Speed: bind in a microtask so the paint above happens first
    bindSheetSwipe(dom.dlg); bindSheetSwipe(dom.dlgCmp);
    bindSheetSwipe($('#dlgFilter')); bindSheetSwipe($('#dlgSort'));
    LPF.settings.init(toast);
    bind();

    // comboboxes: hero search, catalogue search, note filter
    attachCombobox('hq', 'hqSug', (q, state) => buildSuggestRows(q, state));
    attachCombobox('q', 'qSug', (q, state) => buildSuggestRows(q, state));
    // Phase 4: live debounced search. The combobox refresh (suggestions) fires immediately on
    // input; this debounced handler commits the query (F.q + render) 280ms after typing stops,
    // so the grid filters live as you type without re-rendering on every keystroke + without
    // clearing the mood/family filters or closing the suggestion panel (commitSearch does both,
    // which would interrupt typing).
    const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
    const liveCommit = debounce((val, switchView) => {
      const v = String(val || '').trim();
      if (F.q === v && !switchView) return;
      F.q = v; _qCache = { q: null, ids: null };   // invalidate the query-result cache
      const qc = $('#qClear'); if (qc) qc.hidden = !v;
      const hqc = $('#hqClear'); if (hqc) hqc.hidden = !v;
      if (switchView) { saveSearch(v); go('find'); syncSearchInputs(); }
      render();
    }, 280);
    const qEl = $('#q'); if (qEl) qEl.addEventListener('input', () => liveCommit(qEl.value, false));
    const hqEl = $('#hq'); if (hqEl) hqEl.addEventListener('input', () => liveCommit(hqEl.value, true));
    attachCombobox('fNote', 'fNoteSug', q => {
      const n = FA.norm(q); if (!n) return [];
      return noteOptions.filter(x2 => FA.norm(x2).includes(n)).slice(0, 7).map(x2 => ({ label: FA.note(x2) || x2, sub: x2, run: () => { F.note = x2; dom.fNote.value = x2; render(); } }));
    });
    function buildSuggestRows(q, state) {
      const query = String(q || '').trim();
      if (query.length < 2) {
        const rows = [];
        const recent = searchHistory.slice(0, 5);
        if (recent.length) {
          rows.push({ label: 'جستجوهای اخیر', head: true });
          recent.forEach(v => rows.push({ label: v, run: () => commitSearch(v), icon: icon('find') }));
          rows.push({ label: 'پاک کردن تاریخچه', run: () => { searchHistory = []; try { localStorage.removeItem(SEARCH_HISTORY_KEY); } catch { } state.refresh(); } });
        }
        // Empty state (no query + no recent): 6 popular perfumes as image thumbnails.
        if (!recent.length && live.length) {
          rows.push({ label: 'عطرهای پرطرفدار', head: true });
          live.filter(p => !p.deleted && repo.images.get(p)).sort((a, b) => (a.rank || 1e9) - (b.rank || 1e9)).slice(0, 6)
            .forEach(p => rows.push({ label: p.name, sub: `${p.brand} · ${FA.family(p.family) || 'عطر'}`, tag: p.rating ? fa(p.rating) + ' ★' : '', liq: famLiq(p.family), img: repo.images.get(p), run: () => openDetail(p.id) }));
        }
        return rows;
      }
      const r = suggestionRows(query);
      const rows = [];
      if (r.products.length) { rows.push({ label: 'عطرها', head: true }); r.products.forEach(p => rows.push({ label: p.name, sub: `${p.brand} · ${FA.family(p.family) || 'عطر'}`, tag: p.rating ? fa(p.rating) + ' ★' : '', liq: famLiq(p.family), img: repo.images.get(p), run: () => openDetail(p.id) })); }
      if (r.brands.length) { rows.push({ label: 'برندها', head: true }); r.brands.forEach(b => rows.push({ label: b, sub: 'برند', av: initials(b), run: () => { F.brand = b; F.q = ''; syncSearchInputs(); syncFilterUI(); go('find'); render(); } })); }
      if (r.notes.length) { rows.push({ label: 'نت‌ها', head: true }); r.notes.forEach(n => rows.push({ label: FA.note(n) || n, sub: 'نت', run: () => commitSearch(n) })); }
      rows.push({ label: `جستجوی همه نتایج برای «${query}»`, run: () => commitSearch(query) });
      return rows;
    }

    let list = null, cacheAge = Infinity;
    let usedCache = false;
    try {
      // Phase 6: instant-paint-from-cache. loadCache is synchronous-ish (IndexedDB only, no
      // network) — if it hits, render immediately WITHOUT waiting for the isCacheStale manifest
      // fetch (which used to block first paint behind a network round-trip). The freshness check
      // is deferred to AFTER the initial render (below) so the home paints from cache instantly,
      // then reloads in the background if the watermark changed.
      list = await repo.catalog.loadCache();
      if (list) { usedCache = true; if (repo.catalog.meta && repo.catalog.meta.updatedAt) cacheAge = Date.now() - repo.catalog.meta.updatedAt; }
      // Speed tier 2: Bundled JSON chunked files in the repo (served from GitHub Pages CDN).
      if (!list) {
        list = await repo.catalog.loadBundled();
        if (list) cacheAge = 0;
      }
      // (v9.0: Supabase removed. The catalogue is the bundled JSON in data/ — served from the
      // GitHub Pages CDN alongside the app. If both the IndexedDB cache + the bundled chunks are
      // unavailable, the app cannot boot; show a retry. Offline users always have the cache.)
    } catch (e) {
      dom.grid.innerHTML = `<div class="empty"><p>بارگذاری بانک عطرها ناموفق بود. اتصال اینترنت را بررسی کن و دوباره تلاش کن.</p><button class="btn pri" type="button" data-retry>تلاش دوباره</button></div>`;
      return;
    }
    items = list; buildIndex(); buildFilterOptions();
    // Speed: render home + grid in parallel using rAF to avoid blocking
    renderHome(); loadWeather(false);
    startTimers();
    syncFilterUI(); render(); updateTray(); updateWardrobeBadge();
    LPF.settings.setCatalog(items, byId, live.filter(p => repo.images.get(p)).length);
    LPF.agent.init(live, FA, S.disliked, openDetail, ST);

    // Phase 6: deferred freshness check. If we painted from the IndexedDB cache, verify the
    // manifest watermark in the background. If it changed (new products landed), clear + reload
    // fresh chunks + re-render — the user already sees the (slightly stale) home, this swaps in
    // the fresh data without blocking first paint.
    if (usedCache) {
      repo.catalog.isCacheStale().then(async stale => {
        if (!stale) return;
        console.log('[cache] watermark changed (deferred check) — reloading fresh catalogue');
        await repo.catalog.clearCache();
        const fresh = await repo.catalog.loadBundled();
        if (fresh && Array.isArray(fresh) && fresh.length) {
          items = fresh; buildIndex(); buildFilterOptions(); renderHome(); syncFilterUI(); render(); updateTray();
          LPF.settings.setCatalog(items, byId, live.filter(p => repo.images.get(p)).length);
          LPF.agent.init(live, FA, S.disliked, openDetail, ST);
        }
      }).catch(() => {});
    }

    // v9.0: Supabase delta-sync removed. Freshness is handled by the deferred isCacheStale check
    // above (manifest watermark → clearCache + loadBundled). The bundled chunks are the only source;
    // offline users keep their last IndexedDB cache.
    routeDeepLink();
    registerSW();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
