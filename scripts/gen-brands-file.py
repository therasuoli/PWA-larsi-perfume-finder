#!/usr/bin/env python3
"""Generate data/extraction-brands.txt from the owner's curated brand list.

The list is the full set of brands the owner wants the Fragrantica extractor to cover
(Middle Eastern houses + French/Italian luxury + designer + niche + indie). It's stored
one-slug-per-line so the extractor's --brands-file flag can read it directly. Duplicates are
removed; the order is preserved (owner's grouping: Middle East first, then European luxury,
designer, niche, indie, mass-market).
"""
import re
from pathlib import Path

RAW = """Amouage,Lattafa,Rasasi,Ajmal,Swiss-Arabian,Afnan,Armaf,Nabeel,Al-Rehab,Ahmed-Al-Maghribi,Ard-Al-Zaafaran,Fragrance-World,Paris-Corner,Maison-Alhambra,Emper,Zimaya,Orientica,Khalis,Dumont,Hind-Al-Oud,Oud-Elite,Kayali,Gulf-Orchid,Al-Fares,Bait-Al-Bakhoor,Amaali,Arabiyat-Prestige,Junaid-Perfumes,Ghawali,Arcadia,Enliven,Widian,Perfumes-Capital,Arabian-Oud,Al-Haramain,Khadlaj,Abdul-Samad-Al-Qurashi,Ibraheem-Al-Qurashi,Rave,Al-Majed-Oud,Banafa-For-Oud,Hamidi-Oud,Assaf,Gissah,Dar-Hamad,Dior,Chanel,Guerlain,Creed,Parfums-de-Marly,Frederic-Malle,Byredo,Tom-Ford,Maison-Francis-Kurkdjian,Xerjoff,Initio,Roja-Parfums,Nishane,Montale,Mancera,Tiziana-Terenzi,Kilian,Le-Labo,Diptyque,Serge-Lutens,Maison-Margiela,Penhaligons,Clive-Christian,Acqua-di-Parma,Orto-Parisi,Memo-Paris,Atelier-Cologne,Maison-Crivelli,Ex-Nihilo,Nasomatto,Profumum-Roma,Floris,Houbigant,Jo-Malone,Bond-No-9,Escentric-Molecules,Argos,Marc-Antoine-Barrois,Matiere-Premiere,Goldfield-and-Banks,Zoologist,Hermes,Yves-Saint-Laurent,Givenchy,Lancome,Giorgio-Armani,Dolce-and-Gabbana,Versace,Gucci,Prada,Bvlgari,Cartier,Van-Cleef-and-Arpels,Boucheron,Chloe,Valentino,Burberry,Mugler,Paco-Rabanne,Jean-Paul-Gaultier,Carolina-Herrera,Narciso-Rodriguez,Viktor-and-Rolf,Azzaro,Calvin-Klein,Ralph-Lauren,Davidoff,Hugo-Boss,Issey-Miyake,Montblanc,Salvatore-Ferragamo,Loewe,Jimmy-Choo,Bottega-Veneta,Balenciaga,Louis-Vuitton,Fendi,Elie-Saab,Rochas,Nina-Ricci,Kenzo,Lacoste,Moschino,Trussardi,Chopard,Tiffany,Marc-Jacobs,Michael-Kors,Tommy-Hilfiger,Dunhill,Caron,Lalique,Annick-Goutal,Etat-Libre-d-Orange,L-Artisan-Parfumeur,Jovoy-Paris,Frapin,Parfums-de-Nicolai,Liquides-Imaginaires,Olfactive-Studio,Maison-Violet,Isabey,Jean-Patou,Lubin,Fragonard,Molinard,Galimard,Sisley,Cacharel,Courreges,Balmain,Guy-Laroche,Lanvin,Roger-Gallet,Mizensir,Parfums-Dusita,Amouroud,Eris-Parfums,Atelier-des-Ors,Franck-Boclet,Parfums-de-Rosine,Maison-Tahite,Gres,Lolita-Lempicka,Ted-Lapidus,Cerruti,Yves-Rocher,L-Occitane,Nuxe,Heeley,Naomi-Goodsir,Parfum-d-Empire,Pierre-Guillaume-Paris,Parfums-MDCI,Maitre-Parfumeur-et-Gantier,Juliette-Has-a-Gun,Histoires-de-Parfums,Comme-des-Garcons,Bois-1920,Lorenzo-Villoresi,Eau-d-Italie,Carthusia,Santa-Maria-Novella,Masque-Milano,Nobile-1942,Giardini-di-Toscana,Laboratorio-Olfattivo,Antonio-Alessandria,Meo-Fusciuni,Roberto-Cavalli,Missoni,Max-Mara,Gianfranco-Ferre,Laura-Biagiotti,Etro,Diesel,Miu-Miu,Acqua-dell-Elba,Mazzolari,Xinu,Bogue-Profumo,Sospiro,Aquolina,Acqua-di-Gioia,Naj-Oleari,Cesare-Paciotti,Estee-Lauder,Clinique,Elizabeth-Arden,Coach,Kate-Spade,DKNY,Oscar-de-la-Renta,Vera-Wang,Tory-Burch,Juicy-Couture,Aerin,Imaginary-Authors,D-S-and-Durga,Arquiste,Phlur,Ellis-Brooklyn,Commodity,Maison-Louis-Marie,Henry-Rose,Perry-Ellis,Guess,Nautica,Anna-Sui,Halston,Ariana-Grande,Billie-Eilish,Jennifer-Lopez,Britney-Spears,Tommy-Bahama,Abercrombie-and-Fitch,Bath-and-Body-Works,Victorias-Secret,Mary-Kay,Avon,Revlon,Coty,Glossier,Sol-de-Janeiro,Dedcool,KKW-Fragrance,Fenty,Atkinsons,Molton-Brown,Ormonde-Jayne,Miller-Harris,Jo-Loves,Illuminum,Bentley,Lush,The-Body-Shop,Vivienne-Westwood,Alexander-McQueen,Stella-McCartney,Paul-Smith,Ted-Baker,Vilhelm-Parfumerie,4711,Maurer-and-Wirtz,Escada,Joop,Jil-Sander,Aigner,Strenesse,Puig,Adolfo-Dominguez,Antonio-Banderas,Tous,Zara,Mango,Bershka,Massimo-Dutti,Salvador-Dali,Agatha-Ruiz-de-la-Prada,Armand-Basi,Victorio-and-Lucchino,Rituals,Agonist,Humiecki-and-Graef,Brocard,Novaya-Zarya,Rebul,Eyup-Sabri-Tuncer,Shiseido,Shiro,J-Scent,Hanae-Mori,Nonfiction,Tamburins,Scent-Library,To-Summer,Documents,Fogg,Wild-Stone,Skinn,Kama-Ayurveda,Aesop,Glasshouse,Natura,O-Boticario,Granado,Junaid-Jamshed"""

def main():
    brands = []
    seen = set()
    for raw in RAW.split(','):
        b = raw.strip()
        if not b:
            continue
        # Normalise: keep the owner's hyphenated slug form (matches Fragrantica URL slugs).
        key = b.lower()
        if key in seen:
            continue
        seen.add(key)
        brands.append(b)
    out = Path(__file__).resolve().parent.parent / 'data' / 'extraction-brands.txt'
    out.write_text('\n'.join(brands) + '\n', encoding='utf-8')
    print(f'Wrote {len(brands)} unique brands → {out}')
    # Group summary for the report
    me = ['Amouage','Lattafa','Rasasi','Ajmal','Swiss-Arabian','Afnan','Armaf','Nabeel','Al-Rehab','Ahmed-Al-Maghribi','Ard-Al-Zaafaran','Fragrance-World','Paris-Corner','Maison-Alhambra','Emper','Zimaya','Orientica','Khalis','Dumont','Hind-Al-Oud','Oud-Elite','Kayali','Gulf-Orchid','Al-Fares','Bait-Al-Bakhoor','Amaali','Arabiyat-Prestige','Junaid-Perfumes','Ghawali','Arcadia','Enliven','Widian','Perfumes-Capital','Arabian-Oud','Al-Haramain','Khadlaj','Abdul-Samad-Al-Qurashi','Ibraheem-Al-Qurashi','Rave','Al-Majed-Oud','Banafa-For-Oud','Hamidi-Oud','Assaf','Gissah','Dar-Hamad']
    me_present = [b for b in me if b.lower() in seen]
    print(f'  Middle Eastern houses: {len(me_present)}')
    print(f'  Total (all regions): {len(brands)}')

if __name__ == '__main__':
    main()
