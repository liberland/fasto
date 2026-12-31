/* =====================================================================
   LIBERLIFE – ZEMĚ, PRODUKTY, CENY A PŘEKLADY
   countries      prodávající, měna a kontakty pro CZ / HR / RS
   products       sortiment; ceny v CZK a EUR, texty ve třech jazycích
   translations   všechny ostatní texty webu
   Prázdný telefon nebo e-mail se na webu nezobrazí.
   ===================================================================== */

const config = {
  // Odesílání poptávek. Dokud je endpoint prázdný, poptávka se jen zobrazí a nikam neodejde.
  //   Formspree:  endpoint: 'https://formspree.io/f/VAS_KOD',       extra: {}
  //   Web3Forms:  endpoint: 'https://api.web3forms.com/submit',     extra: { access_key: 'VAS_KLIC' }
  form: { endpoint: '', extra: {} },

  // Dokud jsou produkty a ceny jen vzorové, zobrazuje se u katalogu upozornění. Pak přepněte na false.
  sampleData: true,

  // Orientační kurz pro přepočet EUR na RSD (jen informativní zobrazení v Srbsku)
  rsdPerEur: 117.2,
};

// seller je firma, která v dané zemi prodává. Stránka ho ukazuje v patičce a jeho telefon a e-mail
// jsou odkazy, na které zákazník klikne; prázdný údaj se vynechá. Všechny země mají
// společný e-mail, i když v Srbsku prodává Liberland Group. Stejný je i v obchodě B2B (b2b/products.js)
// a na hlavním webu (EMAIL v build.py), při změně upravte všechna místa.
// Poptávky z formuláře na tento e-mail samy nechodí, jejich příjemce se nastavuje u služby v config.form.
const countries = {
  cz: {
    lang: 'cs', locale: 'cs-CZ', currency: 'CZK', flag: 'cz', timeZone: 'Europe/Prague',
    seller: {
      name: 'FASTO s.r.o.', address: 'Loretánské náměstí 109/3, 118 00 Praha 1, Česká republika',
      idLabel: 'IČO', id: '252 65 474', vatLabel: 'DIČ', vat: 'CZ25265474',
      phone: '+420 608 131 130', email: 'prodej@fasto.ll.land',
    },
    companyId: { label: 'IČO', digits: 8 },
  },
  hr: {
    lang: 'hr', locale: 'hr-HR', currency: 'EUR', flag: 'hr', timeZone: 'Europe/Zagreb',
    seller: {
      name: 'FASTO s.r.o.', address: 'Loretánské náměstí 109/3, 118 00 Prag 1, Češka',
      store: 'Prodavaonica: Trg slobode 2, 31300 Batina, Hrvatska',
      idLabel: 'OIB', id: '05012307694', vatLabel: 'PDV ID', vat: 'HR05012307694',
      phone: '+420 608 131 130', email: 'prodej@fasto.ll.land',
    },
    companyId: { label: 'OIB', digits: 11 },
  },
  rs: {
    lang: 'sr-Latn', locale: 'sr-Latn-RS', currency: 'EUR', flag: 'rs', timeZone: 'Europe/Belgrade',
    showRsd: true,
    seller: {
      name: 'Liberland Group d.o.o.', address: 'Čitaonička 3, 25000 Sombor, Srbija',
      idLabel: 'PIB', id: '111215384', vatLabel: 'Matični broj', vat: '21443298',
      phone: '', email: 'prodej@fasto.ll.land',
    },
    companyId: { label: 'PIB', digits: 9 },
  },
};

const categories = [
  { id: 'hbot',  tag: 'pond',   name: { cz: 'Hyperbarické komory (HBOT)', hr: 'Hiperbarične komore (HBOT)', rs: 'Hiperbarične komore (HBOT)' } },
  { id: 'red',   tag: 'glow',   name: { cz: 'Red Light Therapy', hr: 'Red Light Therapy', rs: 'Red Light Therapy' } },
  { id: 'cold',  tag: 'timber', name: { cz: 'Ochlazování a sauna', hr: 'Hlađenje i sauna', rs: 'Hlađenje i sauna' } },
  { id: 'extra', tag: 'leaf',   name: { cz: 'Příslušenství', hr: 'Dodatna oprema', rs: 'Dodatna oprema' } },
];

/* price: { CZK, EUR } – konečné ceny. HR a RS používají EUR.
   bullets a specs mají pro každý jazyk vlastní seznam. */
const products = [
  {
    id: 'hbot-hard-20', category: 'hbot', image: 'img/pevna-komora.svg', price: { CZK: 489000, EUR: 19500 },
    name: { cz: 'Pevná hyperbarická komora 2,0 ATA', hr: 'Čvrsta hiperbarična komora 2,0 ATA', rs: 'Čvrsta hiperbarična komora 2,0 ATA' },
    description: {
      cz: 'Komora s pevným pláštěm pro jednu osobu. Prostorné lůžko, velké průhledné dveře a ovládání zevnitř i zvenku.',
      hr: 'Komora s čvrstim kućištem za jednu osobu. Prostran ležaj, velika prozirna vrata te upravljanje iznutra i izvana.',
      rs: 'Komora sa čvrstim kućištem za jednu osobu. Prostran ležaj, velika providna vrata i upravljanje iznutra i spolja.',
    },
    bullets: {
      cz: ['Pracovní tlak 1,9–2,0 ATA', 'Vnitřní průměr 80 cm', 'Ovládání zevnitř i zvenku'],
      hr: ['Radni tlak 1,9–2,0 ATA', 'Unutarnji promjer 80 cm', 'Upravljanje iznutra i izvana'],
      rs: ['Radni pritisak 1,9–2,0 ATA', 'Unutrašnji prečnik 80 cm', 'Upravljanje iznutra i spolja'],
    },
    specs: {
      cz: [['Pracovní tlak', '1,9–2,0 ATA'], ['Konstrukce', 'Ocelový plášť, akrylátové okno'], ['Vnitřní rozměry', 'Ø 80 × 215 cm'], ['Počet osob', '1'], ['Napájení', '230 V, 1,5 kW'], ['Hmotnost', '330 kg'], ['Instalace', 'Odborná, rovná a nosná podlaha']],
      hr: [['Radni tlak', '1,9–2,0 ATA'], ['Konstrukcija', 'Čelično kućište, akrilni prozor'], ['Unutarnje dimenzije', 'Ø 80 × 215 cm'], ['Broj osoba', '1'], ['Napajanje', '230 V, 1,5 kW'], ['Masa', '330 kg'], ['Instalacija', 'Stručna, ravan i nosiv pod']],
      rs: [['Radni pritisak', '1,9–2,0 ATA'], ['Konstrukcija', 'Čelično kućište, akrilni prozor'], ['Unutrašnje dimenzije', 'Ø 80 × 215 cm'], ['Broj osoba', '1'], ['Napajanje', '230 V, 1,5 kW'], ['Masa', '330 kg'], ['Instalacija', 'Stručna, ravan i nosiv pod']],
    },
  },
  {
    id: 'hbot-soft-15', category: 'hbot', image: 'img/mekka-komora.svg', price: { CZK: 129000, EUR: 5200 },
    name: { cz: 'Měkká přenosná komora 1,3–1,5 ATA', hr: 'Mekana prijenosna komora 1,3–1,5 ATA', rs: 'Mekana prenosiva komora 1,3–1,5 ATA' },
    description: {
      cz: 'Nafukovací komora, kterou složíte a převezete v autě. Rozložení zvládnou dva lidé během půl hodiny.',
      hr: 'Komora na napuhavanje koju možete složiti i prevesti automobilom. Dvije osobe postavljaju je za pola sata.',
      rs: 'Komora na naduvavanje koju možete da složite i prevezete automobilom. Dve osobe je postavljaju za pola sata.',
    },
    bullets: {
      cz: ['Pracovní tlak 1,3–1,5 ATA', 'Přenosná, hmotnost 18 kg', 'Kompresor v ceně'],
      hr: ['Radni tlak 1,3–1,5 ATA', 'Prijenosna, masa 18 kg', 'Kompresor u cijeni'],
      rs: ['Radni pritisak 1,3–1,5 ATA', 'Prenosiva, masa 18 kg', 'Kompresor u ceni'],
    },
    specs: {
      cz: [['Pracovní tlak', '1,3–1,5 ATA'], ['Materiál', 'Zesílené TPU'], ['Rozměry', 'Ø 80 × 220 cm'], ['Počet osob', '1'], ['Kompresor', '230 V, 400 W'], ['Hmotnost', '18 kg bez kompresoru'], ['Instalace', 'Svépomocí podle návodu']],
      hr: [['Radni tlak', '1,3–1,5 ATA'], ['Materijal', 'Ojačani TPU'], ['Dimenzije', 'Ø 80 × 220 cm'], ['Broj osoba', '1'], ['Kompresor', '230 V, 400 W'], ['Masa', '18 kg bez kompresora'], ['Instalacija', 'Samostalno prema uputama']],
      rs: [['Radni pritisak', '1,3–1,5 ATA'], ['Materijal', 'Ojačani TPU'], ['Dimenzije', 'Ø 80 × 220 cm'], ['Broj osoba', '1'], ['Kompresor', '230 V, 400 W'], ['Masa', '18 kg bez kompresora'], ['Instalacija', 'Samostalno prema uputstvu']],
    },
  },
  {
    id: 'red-panel-1500', category: 'red', image: 'img/red-light-panel.svg', price: { CZK: 34900, EUR: 1390 },
    name: { cz: 'Celotělový red light panel', hr: 'Red light panel za cijelo tijelo', rs: 'Red light panel za celo telo' },
    description: {
      cz: 'Panel na výšku postavy s červeným a blízkým infračerveným světlem. Obě vlnové délky lze zapnout zvlášť i společně.',
      hr: 'Panel u visini tijela s crvenim i bliskim infracrvenim svjetlom. Obje valne duljine rade zasebno ili zajedno.',
      rs: 'Panel u visini tela sa crvenim i bliskim infracrvenim svetlom. Obe talasne dužine rade odvojeno ili zajedno.',
    },
    bullets: {
      cz: ['Vlnové délky 660 nm + 850 nm', '300 LED, příkon 600 W', 'Stojan a časovač v ceně'],
      hr: ['Valne duljine 660 nm + 850 nm', '300 LED, snaga 600 W', 'Stalak i tajmer u cijeni'],
      rs: ['Talasne dužine 660 nm + 850 nm', '300 LED, snaga 600 W', 'Stalak i tajmer u ceni'],
    },
    specs: {
      cz: [['Vlnové délky', '660 nm a 850 nm'], ['Počet LED', '300'], ['Příkon', '600 W, 230 V'], ['Rozměry', '180 × 40 × 7 cm'], ['Ovládání', 'Dotykový displej, časovač'], ['Hmotnost', '22 kg'], ['V balení', 'Stojan, závěsná sada, ochranné brýle']],
      hr: [['Valne duljine', '660 nm i 850 nm'], ['Broj LED', '300'], ['Snaga', '600 W, 230 V'], ['Dimenzije', '180 × 40 × 7 cm'], ['Upravljanje', 'Zaslon na dodir, tajmer'], ['Masa', '22 kg'], ['U paketu', 'Stalak, set za vješanje, zaštitne naočale']],
      rs: [['Talasne dužine', '660 nm i 850 nm'], ['Broj LED', '300'], ['Snaga', '600 W, 230 V'], ['Dimenzije', '180 × 40 × 7 cm'], ['Upravljanje', 'Ekran na dodir, tajmer'], ['Masa', '22 kg'], ['U paketu', 'Stalak, set za kačenje, zaštitne naočare']],
    },
  },
  {
    id: 'ice-bath-chiller', category: 'cold', image: 'img/ochlazovaci-vana.svg', price: { CZK: 89900, EUR: 3590 },
    name: { cz: 'Ochlazovací vana s chladičem', hr: 'Ledena kada s rashladnim uređajem', rs: 'Ledena kada sa rashladnim uređajem' },
    description: {
      cz: 'Izolovaná vana s aktivním chladičem, který drží zvolenou teplotu a vodu průběžně filtruje. Bez dosypávání ledu.',
      hr: 'Izolirana kada s aktivnim hlađenjem koje održava odabranu temperaturu i stalno filtrira vodu. Bez dodavanja leda.',
      rs: 'Izolovana kada sa aktivnim hlađenjem koje održava izabranu temperaturu i stalno filtrira vodu. Bez dodavanja leda.',
    },
    bullets: {
      cz: ['Chlazení až na 3 °C', 'Objem 400 l', 'Filtrace a ozonizace vody'],
      hr: ['Hlađenje do 3 °C', 'Volumen 400 l', 'Filtracija i ozonizacija vode'],
      rs: ['Hlađenje do 3 °C', 'Zapremina 400 l', 'Filtracija i ozonizacija vode'],
    },
    specs: {
      cz: [['Teplota vody', '3–40 °C'], ['Objem', '400 l'], ['Chladič', '1 HP, 230 V, 900 W'], ['Filtrace', 'Filtr 20 μm, ozon'], ['Rozměry vany', '160 × 80 × 70 cm'], ['Umístění', 'Interiér i krytý exteriér'], ['Hmotnost', '75 kg + chladič 35 kg']],
      hr: [['Temperatura vode', '3–40 °C'], ['Volumen', '400 l'], ['Rashladni uređaj', '1 HP, 230 V, 900 W'], ['Filtracija', 'Filtar 20 μm, ozon'], ['Dimenzije kade', '160 × 80 × 70 cm'], ['Smještaj', 'Unutarnji i natkriveni vanjski prostor'], ['Masa', '75 kg + uređaj 35 kg']],
      rs: [['Temperatura vode', '3–40 °C'], ['Zapremina', '400 l'], ['Rashladni uređaj', '1 HP, 230 V, 900 W'], ['Filtracija', 'Filter 20 μm, ozon'], ['Dimenzije kade', '160 × 80 × 70 cm'], ['Smeštaj', 'Unutrašnji i natkriveni spoljni prostor'], ['Masa', '75 kg + uređaj 35 kg']],
    },
  },
  {
    id: 'ir-sauna-2', category: 'cold', image: 'img/infrasauna.svg', price: { CZK: 64900, EUR: 2590 },
    name: { cz: 'Infračervená sauna pro 1–2 osoby', hr: 'Infracrvena sauna za 1–2 osobe', rs: 'Infracrvena sauna za 1–2 osobe' },
    description: {
      cz: 'Kabina z cedrového dřeva s prosklenými dveřmi. Panely se smontují bez nářadí a stačí běžná zásuvka.',
      hr: 'Kabina od cedrovine sa staklenim vratima. Paneli se sastavljaju bez alata, a dovoljna je obična utičnica.',
      rs: 'Kabina od kedrovine sa staklenim vratima. Paneli se sklapaju bez alata, a dovoljna je obična utičnica.',
    },
    bullets: {
      cz: ['Teplota až 65 °C', 'Příkon 1 750 W, 230 V', 'Cedrové dřevo, montáž bez nářadí'],
      hr: ['Temperatura do 65 °C', 'Snaga 1.750 W, 230 V', 'Cedrovina, montaža bez alata'],
      rs: ['Temperatura do 65 °C', 'Snaga 1.750 W, 230 V', 'Kedrovina, montaža bez alata'],
    },
    specs: {
      cz: [['Počet osob', '1–2'], ['Teplota', 'až 65 °C'], ['Topné panely', '6 karbonových panelů'], ['Příkon', '1 750 W, 230 V'], ['Materiál', 'Kanadský cedr, tvrzené sklo'], ['Rozměry (š × h × v)', '120 × 100 × 190 cm'], ['Hmotnost', '145 kg']],
      hr: [['Broj osoba', '1–2'], ['Temperatura', 'do 65 °C'], ['Grijaći paneli', '6 karbonskih panela'], ['Snaga', '1.750 W, 230 V'], ['Materijal', 'Kanadski cedar, kaljeno staklo'], ['Dimenzije (š × d × v)', '120 × 100 × 190 cm'], ['Masa', '145 kg']],
      rs: [['Broj osoba', '1–2'], ['Temperatura', 'do 65 °C'], ['Grejni paneli', '6 karbonskih panela'], ['Snaga', '1.750 W, 230 V'], ['Materijal', 'Kanadski kedar, kaljeno staklo'], ['Dimenzije (š × d × v)', '120 × 100 × 190 cm'], ['Masa', '145 kg']],
    },
  },
  {
    id: 'body-analyzer', category: 'extra', image: 'img/analyza-tela.svg', price: { CZK: 39900, EUR: 1590 },
    name: { cz: 'Analyzátor složení těla', hr: 'Analizator sastava tijela', rs: 'Analizator sastava tela' },
    description: {
      cz: 'Stojanový analyzátor pro wellness studia a fitness. Za minutu ukáže podíl svalů, tuku a vody a uloží vývoj v čase.',
      hr: 'Samostojeći analizator za wellness studije i fitness. U minuti prikazuje udio mišića, masti i vode te sprema napredak.',
      rs: 'Samostojeći analizator za velnes studije i fitnes. Za minut prikazuje udeo mišića, masti i vode i čuva napredak.',
    },
    bullets: {
      cz: ['8 elektrod, metoda BIA', 'Měření do 60 sekund', 'Barevný displej, export dat'],
      hr: ['8 elektroda, metoda BIA', 'Mjerenje do 60 sekundi', 'Zaslon u boji, izvoz podataka'],
      rs: ['8 elektroda, metoda BIA', 'Merenje do 60 sekundi', 'Ekran u boji, izvoz podataka'],
    },
    specs: {
      cz: [['Metoda', 'Bioelektrická impedance (BIA)'], ['Elektrody', '8'], ['Doba měření', 'do 60 s'], ['Nosnost', '200 kg'], ['Displej', '10" barevný'], ['Napájení', '230 V'], ['Určení', 'Orientační wellness měření']],
      hr: [['Metoda', 'Bioelektrična impedancija (BIA)'], ['Elektrode', '8'], ['Trajanje mjerenja', 'do 60 s'], ['Nosivost', '200 kg'], ['Zaslon', '10" u boji'], ['Napajanje', '230 V'], ['Namjena', 'Okvirno wellness mjerenje']],
      rs: [['Metoda', 'Bioelektrična impedansa (BIA)'], ['Elektrode', '8'], ['Trajanje merenja', 'do 60 s'], ['Nosivost', '200 kg'], ['Ekran', '10" u boji'], ['Napajanje', '230 V'], ['Namena', 'Okvirno velnes merenje']],
    },
  },
];

const translations = {
  cz: {
    pageTitle: 'LiberLife – longevity a wellness vybavení',
    skip: 'Přeskočit na obsah', countryLabel: 'Země a jazyk', navLabel: 'Hlavní', menu: 'Menu',
    navCatalog: 'Katalog', navProcess: 'Jak to probíhá', navFaq: 'Časté otázky',
    heroEyebrow: 'Longevity a regenerace',
    heroTitle: 'Longevity technologie nové generace přímo pro váš domov a wellness.',
    heroLead: 'Hyperbarické komory, red light panely, ochlazovací vany a sauny za dostupné ceny. Dovážíme přímo od výrobců a staráme se o vás v Česku, Chorvatsku i Srbsku.',
    heroCta: 'Zobrazit vybavení', heroCta2: 'Jak to probíhá',
    promises: [['Přímý dovoz', 'Bez zbytečných mezičlánků od výrobce až k vám.'], ['Záruka', 'Za zařízení ručí prodávající přímo ve vaší zemi.'], ['Lokální podpora', 'Poradíme s výběrem i instalací v CZ, HR a RS.']],
    catalogEyebrow: 'Katalog', catalogTitle: 'Vybavení pro domov i studio', filterLabel: 'Kategorie', all: 'Vše',
    count: n => `${n} ${n === 1 ? 'produkt' : n < 5 ? 'produkty' : 'produktů'}`,
    sample: 'Ukázková nabídka: produkty, parametry a ceny jsou vzorové, obrázky ilustrační. Konečnou cenu potvrdíme v nabídce.',
    availability: 'Na objednávku – dodání 14–45 dní dle zvolené dopravy',
    priceNote: 'Cena včetně DPH, bez dopravy a instalace.', rsdNote: '',
    order: 'Nezávazně poptat / Objednat', close: 'Zavřít',
    specsTitle: 'Technické parametry', processTitle: 'Od poptávky k instalaci',
    steps: [['Nezávazná poptávka', 'Vyberete zařízení a dopravu. Ozveme se s přesnou nabídkou.'], ['Záloha 50 %', 'Na základě faktury, při objednání z výroby.'], ['Výroba a doprava', 'Letecky rychleji, nebo lodí ekonomicky. Celkem 14–45 dní.'], ['Doplatek 50 %', 'Uhradíte před dodáním. Pak zařízení dovezeme a pomůžeme s instalací.']],
    disclaimerTitle: 'Wellness, ne zdravotnictví',
    disclaimer: 'Veškeré produkty nabízíme jako wellness, regenerační a longevity vybavení. Nejsou to zdravotnické prostředky a neslouží k diagnostice, léčbě ani prevenci nemocí. Pokud máte zdravotní potíže nebo jste těhotná, poraďte se před použitím s lékařem.',
    faqTitle: 'Časté otázky',
    faq: [
      ['Jak dlouho trvá doprava?', 'Letecky je rychlejší, lodí ekonomičtější. Podle zvolené dopravy počítejte se 14–45 dny od přijetí zálohy.'],
      ['Jak funguje zálohová platba?', '50 % zaplatíte na zálohovou fakturu při objednání z výroby, zbylých 50 % před dodáním.'],
      ['Pomůžete s instalací?', 'Ano. Sauny, vany a panely zvládnete podle návodu sami, u pevných komor předem ověříme podlahu, přístup a elektřinu a domluvíme odbornou instalaci.'],
      ['Jak je to se zárukou?', 'Záruku a servis zajišťuje prodávající pro vaši zemi. Soukromým osobám náleží všechna práva spotřebitele ze zákona, firmám podle kupní smlouvy.'],
    ],
    formTitle: 'Nezávazná poptávka', sellerLabel: 'Prodávající', required: 'Pole označená * jsou povinná.',
    fName: 'Jméno a příjmení', fEmail: 'E-mail', fPhone: 'Telefon / WhatsApp', fCity: 'Město', fNote: 'Poznámka (volitelné)',
    fType: 'Nakupuji jako', person: 'Soukromá osoba', business: 'Firma / wellness', fCompany: 'Název firmy',
    fShipping: 'Preferovaná doprava', air: ['Letecky', 'Rychlejší dodání'], sea: ['Lodí', 'Ekonomická cena'],
    submit: 'Odeslat nezávaznou poptávku', sending: 'Odesíláme…',
    submitNote: 'Poptávka vás k ničemu nezavazuje. Údaje použijeme jen k jejímu vyřízení.',
    errName: 'Vyplňte jméno a příjmení.', errEmail: 'Zadejte platný e-mail.', errPhone: 'Zadejte platné telefonní číslo.', errCity: 'Vyplňte město.', errCompany: 'Vyplňte název firmy.', errId: (l, n) => `${l} má ${n} číslic. Zkontrolujte prosím zadání.`,
    errSend: 'Poptávku se nepodařilo odeslat. Zkuste to prosím znovu, vyplněné údaje zůstaly zachované.',
    sentTitle: 'Poptávku jsme přijali', sentText: 'Brzy se vám ozveme s nabídkou na adresu',
    demoTitle: 'Rekapitulace poptávky', demoText: 'Poptávka zatím nebyla odeslána.', demoMore: 'Online příjem poptávek právě připravujeme. Zkopírujte si prosím rekapitulaci.', demoCall: 'Zavolat nám můžete na',
    rRef: 'Číslo poptávky', rProduct: 'Produkt', rPrice: 'Orientační cena', copy: 'Zkopírovat rekapitulaci', copied: 'Zkopírováno', copyFail: 'Kopírování se nezdařilo', back: 'Zpět do katalogu',
    footSeller: 'Prodávající pro Českou republiku', phone: 'Telefon', email: 'E-mail',
  },

  hr: {
    pageTitle: 'LiberLife – longevity i wellness oprema',
    skip: 'Preskoči na sadržaj', countryLabel: 'Država i jezik', navLabel: 'Glavni izbornik', menu: 'Izbornik',
    navCatalog: 'Katalog', navProcess: 'Kako naručiti', navFaq: 'Česta pitanja',
    heroEyebrow: 'Longevity i regeneracija',
    heroTitle: 'Longevity tehnologije nove generacije za vaš dom i wellness.',
    heroLead: 'Hiperbarične komore, red light paneli, ledene kade i saune po pristupačnim cijenama. Uvozimo izravno od proizvođača i brinemo se o vama u Hrvatskoj, Češkoj i Srbiji.',
    heroCta: 'Pogledajte opremu', heroCta2: 'Kako naručiti',
    promises: [['Izravan uvoz', 'Bez nepotrebnih posrednika, od proizvođača do vas.'], ['Jamstvo', 'Za uređaj odgovara FASTO s.r.o., s prodavaonicom u Batini.'], ['Lokalna podrška', 'Pomažemo pri odabiru i instalaciji u CZ, HR i RS.']],
    catalogEyebrow: 'Katalog', catalogTitle: 'Oprema za dom i studio', filterLabel: 'Kategorije', all: 'Sve',
    count: n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'proizvod' : 'proizvoda'}`,
    sample: 'Ogledna ponuda: proizvodi, parametri i cijene su primjeri, a slike ilustrativne. Konačnu cijenu potvrđujemo u ponudi.',
    availability: 'Po narudžbi – isporuka 14–45 dana, ovisno o odabranom prijevozu',
    priceNote: 'Cijena s PDV-om, bez dostave i instalacije.', rsdNote: '',
    order: 'Neobvezujući upit / Narudžba', close: 'Zatvori',
    specsTitle: 'Tehnički podaci', processTitle: 'Od upita do instalacije',
    steps: [['Neobvezujući upit', 'Odaberete uređaj i prijevoz. Javljamo se s točnom ponudom.'], ['Predujam 50 %', 'Na temelju računa, pri narudžbi iz proizvodnje.'], ['Proizvodnja i prijevoz', 'Brže zrakoplovom ili povoljnije brodom. Ukupno 14–45 dana.'], ['Ostatak 50 %', 'Plaćate prije isporuke. Zatim dovozimo uređaj i pomažemo s instalacijom.']],
    disclaimerTitle: 'Wellness, a ne medicina',
    disclaimer: 'Sve proizvode nudimo kao wellness, regeneracijsku i longevity opremu. Nisu medicinski proizvodi i ne služe za dijagnostiku, liječenje ni sprječavanje bolesti. Ako imate zdravstvenih tegoba ili ste trudni, prije uporabe posavjetujte se s liječnikom.',
    faqTitle: 'Česta pitanja',
    faq: [
      ['Koliko traje dostava?', 'Zračni prijevoz je brži, brodski povoljniji. Ovisno o odabranom prijevozu računajte na 14–45 dana od primitka predujma.'],
      ['Kako funkcionira plaćanje predujma?', '50 % plaćate prema računu za predujam pri narudžbi iz proizvodnje, preostalih 50 % prije isporuke.'],
      ['Pomažete li s instalacijom?', 'Da. Saune, kade i panele možete postaviti sami prema uputama, a kod čvrstih komora unaprijed provjeravamo pod, pristup i struju te dogovaramo stručnu instalaciju.'],
      ['Kako je s jamstvom?', 'Jamstvo i servis osigurava prodavatelj za vašu državu. Privatne osobe imaju sva zakonska prava potrošača, a tvrtke prava prema kupoprodajnom ugovoru.'],
    ],
    formTitle: 'Neobvezujući upit', sellerLabel: 'Prodavatelj', required: 'Polja označena * su obvezna.',
    fName: 'Ime i prezime', fEmail: 'E-mail', fPhone: 'Telefon / WhatsApp', fCity: 'Grad', fNote: 'Napomena (neobvezno)',
    fType: 'Kupujem kao', person: 'Privatna osoba', business: 'Tvrtka / wellness', fCompany: 'Naziv tvrtke',
    fShipping: 'Željeni prijevoz', air: ['Zrakoplovom', 'Brža isporuka'], sea: ['Brodom', 'Povoljnija cijena'],
    submit: 'Pošalji neobvezujući upit', sending: 'Šaljemo…',
    submitNote: 'Upit vas ni na što ne obvezuje. Podatke koristimo samo za njegovu obradu.',
    errName: 'Upišite ime i prezime.', errEmail: 'Upišite ispravnu e-mail adresu.', errPhone: 'Upišite ispravan broj telefona.', errCity: 'Upišite grad.', errCompany: 'Upišite naziv tvrtke.', errId: (l, n) => `${l} ima ${n} znamenki. Provjerite unos.`,
    errSend: 'Upit nije poslan. Pokušajte ponovno, uneseni podaci su sačuvani.',
    sentTitle: 'Zaprimili smo vaš upit', sentText: 'Uskoro ćemo vam poslati ponudu na adresu',
    demoTitle: 'Pregled upita', demoText: 'Upit još nije poslan.', demoMore: 'Online zaprimanje upita upravo pripremamo. Kopirajte pregled za kasnije.', demoCall: 'Možete nas nazvati na',
    rRef: 'Broj upita', rProduct: 'Proizvod', rPrice: 'Okvirna cijena', copy: 'Kopiraj pregled', copied: 'Kopirano', copyFail: 'Kopiranje nije uspjelo', back: 'Natrag na katalog',
    footSeller: 'Prodavatelj za Hrvatsku', phone: 'Telefon', email: 'E-mail',
  },

  rs: {
    pageTitle: 'LiberLife – longevity i velnes oprema',
    skip: 'Pređi na sadržaj', countryLabel: 'Država i jezik', navLabel: 'Glavni meni', menu: 'Meni',
    navCatalog: 'Katalog', navProcess: 'Kako naručiti', navFaq: 'Česta pitanja',
    heroEyebrow: 'Longevity i regeneracija',
    heroTitle: 'Longevity tehnologije nove generacije za vaš dom i velnes.',
    heroLead: 'Hiperbarične komore, red light paneli, ledene kade i saune po pristupačnim cenama. Uvozimo direktno od proizvođača i brinemo o vama u Srbiji, Hrvatskoj i Češkoj.',
    heroCta: 'Pogledajte opremu', heroCta2: 'Kako naručiti',
    promises: [['Direktan uvoz', 'Bez nepotrebnih posrednika, od proizvođača do vas.'], ['Garancija', 'Za uređaj odgovara prodavac direktno u vašoj zemlji.'], ['Lokalna podrška', 'Pomažemo pri izboru i instalaciji u CZ, HR i RS.']],
    catalogEyebrow: 'Katalog', catalogTitle: 'Oprema za dom i studio', filterLabel: 'Kategorije', all: 'Sve',
    count: n => `${n} ${n % 10 === 1 && n % 100 !== 11 ? 'proizvod' : 'proizvoda'}`,
    sample: 'Ogledna ponuda: proizvodi, parametri i cene su primeri, a slike ilustrativne. Konačnu cenu potvrđujemo u ponudi.',
    availability: 'Po porudžbini – isporuka 14–45 dana, u zavisnosti od izabranog prevoza',
    priceNote: 'Cena sa PDV-om, bez dostave i instalacije.', rsdNote: 'Cene su u evrima, a plaćanje je u dinarima (RSD) prema kursu na dan uplate. Iznos u RSD je okviran.',
    order: 'Neobavezujući upit / Porudžbina', close: 'Zatvori',
    specsTitle: 'Tehnički podaci', processTitle: 'Od upita do instalacije',
    steps: [['Neobavezujući upit', 'Izaberete uređaj i prevoz. Javljamo se sa tačnom ponudom.'], ['Avans 50%', 'Na osnovu fakture, pri poručivanju iz proizvodnje.'], ['Proizvodnja i prevoz', 'Brže avionom ili povoljnije brodom. Ukupno 14–45 dana.'], ['Ostatak 50%', 'Plaćate pre isporuke. Zatim dovozimo uređaj i pomažemo oko instalacije.']],
    disclaimerTitle: 'Velnes, a ne medicina',
    disclaimer: 'Sve proizvode nudimo kao velnes, regeneracionu i longevity opremu. Nisu medicinska sredstva i ne služe za dijagnostiku, lečenje ni sprečavanje bolesti. Ako imate zdravstvene tegobe ili ste trudni, pre upotrebe se posavetujte sa lekarom.',
    faqTitle: 'Česta pitanja',
    faq: [
      ['Koliko traje dostava?', 'Avionski prevoz je brži, brodski povoljniji. U zavisnosti od izabranog prevoza računajte na 14–45 dana od prijema avansa.'],
      ['Kako funkcioniše plaćanje avansa?', '50% plaćate po avansnoj fakturi pri poručivanju iz proizvodnje, preostalih 50% pre isporuke. Plaćanje je u dinarima prema kursu na dan uplate.'],
      ['Da li pomažete oko instalacije?', 'Da. Saune, kade i panele možete postaviti sami prema uputstvu, a kod čvrstih komora unapred proveravamo pod, pristup i struju i dogovaramo stručnu instalaciju.'],
      ['Kako je sa garancijom?', 'Garanciju i servis obezbeđuje prodavac za vašu zemlju. Privatna lica imaju sva zakonska prava potrošača, a firme prava prema kupoprodajnom ugovoru.'],
    ],
    formTitle: 'Neobavezujući upit', sellerLabel: 'Prodavac', required: 'Polja označena sa * su obavezna.',
    fName: 'Ime i prezime', fEmail: 'E-mail', fPhone: 'Telefon / WhatsApp', fCity: 'Grad', fNote: 'Napomena (opciono)',
    fType: 'Kupujem kao', person: 'Privatno lice', business: 'Firma / velnes', fCompany: 'Naziv firme',
    fShipping: 'Željeni prevoz', air: ['Avionom', 'Brža isporuka'], sea: ['Brodom', 'Povoljnija cena'],
    submit: 'Pošalji neobavezujući upit', sending: 'Šaljemo…',
    submitNote: 'Upit vas ni na šta ne obavezuje. Podatke koristimo samo za njegovu obradu.',
    errName: 'Upišite ime i prezime.', errEmail: 'Upišite ispravnu e-mail adresu.', errPhone: 'Upišite ispravan broj telefona.', errCity: 'Upišite grad.', errCompany: 'Upišite naziv firme.', errId: (l, n) => `${l} ima ${n} cifara. Proverite unos.`,
    errSend: 'Upit nije poslat. Pokušajte ponovo, uneti podaci su sačuvani.',
    sentTitle: 'Primili smo vaš upit', sentText: 'Uskoro ćemo vam poslati ponudu na adresu',
    demoTitle: 'Pregled upita', demoText: 'Upit još nije poslat.', demoMore: 'Onlajn prijem upita upravo pripremamo. Kopirajte pregled za kasnije.', demoCall: 'Možete nas pozvati na',
    rRef: 'Broj upita', rProduct: 'Proizvod', rPrice: 'Okvirna cena', copy: 'Kopiraj pregled', copied: 'Kopirano', copyFail: 'Kopiranje nije uspelo', back: 'Nazad na katalog',
    footSeller: 'Prodavac za Srbiju', phone: 'Telefon', email: 'E-mail',
  },
};
