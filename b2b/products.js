/* =====================================================================
   FASTO B2B – NASTAVENÍ A PRODUKTY
   Tady se upravuje vše běžné: kontakty, DPH, formulář, sortiment, ceny.
   Po úpravě stačí soubor uložit a nahrát, nic se nesestavuje.
   ===================================================================== */

const config = {
  brand: 'FASTO B2B',

  company: {
    name: 'FASTO s.r.o.',
    address: 'Loretánské náměstí 109/3, Hradčany, 118 00 Praha 1',
    registry: 'Zapsána v obchodním rejstříku vedeném Městským soudem v Praze, oddíl C, vložka 353965.',
    ico: '252 65 474',
    dic: 'CZ25265474',
    phone: '+420 608 131 130',

    // Na tento e-mail píší zákazníci. Stránka ho ukazuje jako odkaz v horní liště, v okénku
    // s kontaktem a v patičce; když zůstane prázdný, řádky s e-mailem se skryjí.
    // Objednávky z formuláře sem samy nechodí, jejich příjemce se nastavuje u služby ve form níže.
    // Stejnou adresu má LiberLife (liberlife/data.js) a hlavní web (EMAIL v build.py), při změně
    // upravte všechna místa.
    email: 'prodej@fasto.ll.land',
  },

  // DPH: payer = true zobrazuje ceny bez DPH i s DPH, false jen jednu konečnou cenu.
  vat: {
    payer: true,
    rate: 0.21,
    textPayer: 'Jsme plátci DPH. Uvedené ceny jsou bez DPH, sazba 21 %.',
    textNonPayer: 'Nejsme plátci DPH. Uvedené ceny jsou konečné.',
  },

  // Odesílání objednávek. Dokud je endpoint prázdný, objednávka se jen zobrazí a nikam neodejde.
  //   Formspree:  endpoint: 'https://formspree.io/f/VAS_KOD',       extra: {}
  //   Web3Forms:  endpoint: 'https://api.web3forms.com/submit',     extra: { access_key: 'VAS_KLIC' }
  form: { endpoint: '', extra: {} },

  // Dokud jsou produkty a ceny jen vzorové, zobrazuje se u katalogu upozornění. Pak přepněte na false.
  sampleData: true,

  availability: 'Skladem v EU – dodání 3–5 pracovních dnů',
};

const categories = [
  { id: 'gastro',    name: 'Gastro vybavení',        tag: 'timber' },
  { id: 'dilna',     name: 'Dílna a nářadí',         tag: 'pond' },
  { id: 'klima',     name: 'Vytápění a chlazení',    tag: 'pond' },
  { id: 'sklad',     name: 'Sklad a manipulace',     tag: 'leaf' },
];

/* Produkt:
   price      cena za kus BEZ DPH v Kč; cena s DPH se dopočítá ze sazby výše
   priceVat   (nepovinné) vlastní cena s DPH, pokud nechcete automatický výpočet
   image      cesta k obrázku nebo celá URL adresa fotky (ideálně poměr stran 4 : 3)
   bullets    2–3 klíčové parametry na kartě
   specs      tabulka v detailu: ['název', 'hodnota']
   availability (nepovinné) vlastní text dostupnosti */
const products = [
  {
    id: 'pracovni-stul-180',
    name: 'Nerezový pracovní stůl 180 × 70 cm',
    category: 'gastro',
    price: 5490,
    image: 'img/pracovni-stul.svg',
    bullets: ['Nerez AISI 304, deska 1,2 mm', 'Spodní police, zadní lem 10 cm', 'Nosnost desky 200 kg'],
    description: 'Pracovní stůl do kuchyní, výdejen a výroben. Stavitelné nohy vyrovnají nerovnou podlahu, zadní lem chrání stěnu před zatékáním.',
    specs: [['Rozměry (š × h × v)', '180 × 70 × 85 cm'], ['Materiál', 'Nerezová ocel AISI 304'], ['Tloušťka desky', '1,2 mm'], ['Zadní lem', '10 cm'], ['Nosnost desky / police', '200 kg / 100 kg'], ['Nohy', 'Stavitelné, 0–40 mm'], ['Hmotnost', '38 kg']],
  },
  {
    id: 'vyrobnik-ledu-45',
    name: 'Výrobník ledu 45 kg / 24 h',
    category: 'gastro',
    price: 14900,
    image: 'img/vyrobnik-ledu.svg',
    bullets: ['Výkon až 45 kg ledu za den', 'Zásobník 12 kg', '230 V, příkon 280 W'],
    description: 'Samostatně stojící výrobník kostkového ledu pro bary, bistra a hotely. Po naplnění zásobníku se výroba sama zastaví.',
    specs: [['Výkon', '45 kg / 24 h'], ['Zásobník', '12 kg'], ['Typ ledu', 'Kostky, 22 × 22 × 22 mm'], ['Chlazení', 'Vzduchem'], ['Napájení', '230 V / 50 Hz, 280 W'], ['Připojení vody', '3/4", odpad gravitační'], ['Rozměry (š × h × v)', '45 × 41 × 80 cm'], ['Hmotnost', '29 kg']],
  },
  {
    id: 'naftove-topeni-8kw',
    name: 'Naftové nezávislé topení 8 kW',
    category: 'klima',
    price: 3290,
    image: 'img/naftove-topeni.svg',
    bullets: ['Tepelný výkon až 8 kW', 'Spotřeba 0,2–0,6 l/h', 'Napájení 12 V, dálkové ovládání'],
    description: 'Kompaktní topení se vším v jedné skříni pro dílny, dodávky a stavební buňky. Spaliny je nutné odvádět výfukem mimo vytápěný prostor.',
    specs: [['Tepelný výkon', 'až 8 kW'], ['Palivo', 'Motorová nafta'], ['Spotřeba', '0,2–0,6 l/h'], ['Nádrž', '5 l'], ['Napájení', '12 V DC'], ['Ovládání', 'Displej a dálkový ovladač'], ['Rozměry (š × h × v)', '40 × 15 × 40 cm'], ['Hmotnost', '10 kg']],
  },
  {
    id: 'kompresorova-lednice-45',
    name: 'Kompresorová lednice 12 V / 230 V, 45 l',
    category: 'klima',
    price: 7890,
    image: 'img/kompresorova-lednice.svg',
    bullets: ['Objem 45 l', 'Rozsah −20 až +20 °C', 'Napájení 12/24 V i 230 V'],
    description: 'Přenosná lednice i mraznička do servisních vozů, na stavby a pro cateringové výjezdy. Ochrana baterie hlídá podpětí.',
    specs: [['Objem', '45 l'], ['Teplotní rozsah', '−20 až +20 °C'], ['Napájení', '12/24 V DC, 230 V AC'], ['Příkon', '60 W'], ['Ochrana baterie', '3 stupně'], ['Hlučnost', 'do 45 dB'], ['Rozměry (š × h × v)', '64 × 37 × 45 cm'], ['Hmotnost', '14 kg']],
  },
  {
    id: 'svarecka-mig-200',
    name: 'Svářečka MIG/MAG 200 A',
    category: 'dilna',
    price: 8990,
    image: 'img/svarecka-mig-mag.svg',
    bullets: ['Svařovací proud 30–200 A', 'Metody MIG/MAG, MMA, FLUX', 'Drát 0,6–1,0 mm, cívka 5 kg'],
    description: 'Invertorová svářečka pro zámečnické dílny a servisy. Svařuje v ochranné atmosféře, trubičkovým drátem i obalenou elektrodou.',
    specs: [['Svařovací proud', '30–200 A'], ['Metody', 'MIG/MAG, MMA, FLUX'], ['Zatěžovatel', '60 % při 200 A'], ['Průměr drátu', '0,6–1,0 mm'], ['Cívka', 'do 5 kg'], ['Napájení', '230 V, jištění 25 A'], ['Krytí', 'IP21S'], ['Hmotnost', '13 kg']],
  },
  {
    id: 'hydraulicky-lis-20t',
    name: 'Dílenský hydraulický lis 20 t',
    category: 'dilna',
    price: 6490,
    image: 'img/hydraulicky-lis.svg',
    bullets: ['Lisovací síla 20 t', 'Tlakoměr a ruční pumpa', 'Pracovní výška 0–94 cm'],
    description: 'Rámový lis na lisování ložisek, čepů a pouzder. Výšku pracovního stolu lze přestavit pomocí čepů v rámu.',
    specs: [['Lisovací síla', '20 t'], ['Zdvih pístu', '185 mm'], ['Pracovní výška', '0–94 cm'], ['Pracovní šířka', '51 cm'], ['Pohon', 'Ruční hydraulická pumpa'], ['Rozměry (š × h × v)', '73 × 60 × 151 cm'], ['Hmotnost', '62 kg']],
  },
  {
    id: 'paletovy-vozik-2500',
    name: 'Ruční paletový vozík 2 500 kg',
    category: 'sklad',
    price: 6990,
    image: 'img/paletovy-vozik.svg',
    bullets: ['Nosnost 2 500 kg', 'Vidlice 1 150 × 540 mm', 'Tandemová polyuretanová kola'],
    description: 'Vozík na europalety pro sklady a prodejny. Polyuretanová kola jsou tichá a nezanechávají stopy na podlaze.',
    specs: [['Nosnost', '2 500 kg'], ['Délka vidlic', '1 150 mm'], ['Šířka přes vidlice', '540 mm'], ['Výška zdvihu', '85–200 mm'], ['Kola', 'Polyuretan, tandem'], ['Hmotnost', '68 kg']],
  },
  {
    id: 'kovovy-regal-875',
    name: 'Kovový policový regál, 5 polic',
    category: 'sklad',
    price: 1690,
    image: 'img/kovovy-regal.svg',
    bullets: ['Rozměry 180 × 90 × 40 cm', 'Nosnost 175 kg na polici', 'Bezšroubová montáž'],
    description: 'Regál do skladu, archivu i dílny. Police lze výškově přestavit a regál rozdělit na dva ponky.',
    specs: [['Rozměry (v × š × h)', '180 × 90 × 40 cm'], ['Počet polic', '5'], ['Nosnost', '175 kg na polici, 875 kg celkem'], ['Konstrukce', 'Lakovaná ocel, police MDF'], ['Montáž', 'Bezšroubová'], ['Hmotnost', '22 kg']],
  },
];
