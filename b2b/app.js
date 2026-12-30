/* FASTO B2B – katalog, detail produktu a objednávka na IČO.
   Běží v prohlížeči na stránce /b2b/. Data a nastavení (config, categories, products) jsou
   v products.js, společné funkce (Shop) v ../shop/ui.js; oba soubory se načítají před tímto.
   Nic neukládá. Objednávku odešle na adresu config.form.endpoint; dokud je prázdná, ukáže
   zákazníkovi jen rekapitulaci s upozorněním, že objednávka neodešla.
   Čísla v nadpisech odpovídají stromu v README.md, „How the program works: b2b/app.js“. */
(function () {
  'use strict';
  const { esc, digits, plain, mail, tel, field, summary, nb } = Shop;
  const { company, vat } = config;

  const ALL = 'vse';         // filtr „Vše“, tedy žádná konkrétní kategorie
  const MAX_QUANTITY = 999;  // nejvyšší počet kusů v jedné objednávce

  // Co má návštěvník právě zvolené
  const state = { category: ALL, query: '' };
  let current = null;        // produkt, který se právě objednává

  // ---------- Společné funkce ----------

  const $ = id => document.getElementById(id);
  const productById = id => products.find(p => p.id === id);
  const categoryById = id => categories.find(c => c.id === id);

  // Ceny. Zaokrouhluje se na haléře, jinak by se u násobků objevily chyby typu 0,1 + 0,2.
  const round = n => Math.round(n * 100) / 100;
  const kc = n => Shop.money(n, 'CZK', 'cs-CZ');
  // Cena bez DPH; u neplátce DPH je to cena konečná.
  const net = (p, quantity) => round(p.price * quantity);
  // Cena s DPH: vlastní priceVat z dat, jinak dopočítaná ze sazby. Zaokrouhlí se nejdřív cena
  // za kus, aby celkem přesně odpovídalo násobku ceny, kterou zákazník vidí v katalogu.
  const gross = (p, quantity = 1) => round((p.priceVat ?? round(p.price * (1 + vat.rate))) * quantity);

  // Opakované části karty, detailu a objednávky
  const priceHtml = p => vat.payer
    ? `<p><span class="price">${kc(p.price)}</span> <span class="text-[13px] text-muted">bez DPH</span><br><span class="text-[14px] text-muted">${kc(gross(p))} s DPH</span></p>`
    : `<p><span class="price">${kc(p.price)}</span></p>`;
  const stockHtml = p => `<p class="stock">${esc(p.availability || config.availability)}</p>`;
  const tagHtml = p => {
    const category = categoryById(p.category);
    return `<span class="tag tag--${category.tag}">${esc(category.name)}</span>`;
  };

  // ---------- 1. Údaje o firmě ----------

  // Doplní kontakty a údaje o DPH na místa označená v index.html atributy data-….
  // Řádky s e-mailem skryje, když e-mail v datech chybí.
  function showCompany() {
    document.querySelectorAll('[data-company]').forEach(el => { el.textContent = company[el.dataset.company]; });
    document.querySelectorAll('[data-phone]').forEach(el => { el.innerHTML = tel(company.phone); });
    document.querySelectorAll('[data-email]').forEach(el => { el.innerHTML = mail(company.email); });
    document.querySelectorAll('[data-email-row]').forEach(el => { el.hidden = !company.email; });
    $('dph').textContent = vat.payer ? vat.textPayer : vat.textNonPayer;
    $('dph-pata').textContent = vat.payer ? 'Plátce DPH' : 'Neplátce DPH';
    $('vzorova').hidden = !config.sampleData;
  }

  // ---------- 2. Katalog ----------

  // 2.1 Tlačítka kategorií s počtem produktů
  function renderFilters() {
    const all = [{ id: ALL, name: 'Vše' }, ...categories];
    $('filtry').innerHTML = all.map(c => {
      const count = c.id === ALL ? products.length : products.filter(p => p.category === c.id).length;
      return `<button class="chip" type="button" data-category="${c.id}" aria-pressed="${c.id === state.category}">${esc(c.name)}<small>${count}</small></button>`;
    }).join('');
  }

  // 2.2 Produkty ze zvolené kategorie, které obsahují všechna hledaná slova. Hledá se ve všem,
  // co je u produktu vidět, bez ohledu na diakritiku, velikost písmen a pořadí slov.
  function findProducts() {
    const words = plain(state.query).split(/\s+/).filter(Boolean);
    return products.filter(p => {
      if (state.category !== ALL && p.category !== state.category) return false;
      const text = plain([p.name, p.description, categoryById(p.category).name, ...p.bullets, ...p.specs.flat()].join(' '));
      return words.every(word => text.includes(word));
    });
  }

  // Věta nad katalogem, třeba „3 produkty pro „nerez““. Když se nic nenašlo, zůstane prázdná,
  // protože to místo ní říká hláška v katalogu.
  function countText(count) {
    if (count === 0) return '';
    const noun = count === 1 ? 'produkt' : count < 5 ? 'produkty' : 'produktů';
    return `${count} ${noun}${state.query ? ` pro „${state.query}“` : ''}`;
  }

  // 2.3 Karty produktů
  function renderProducts() {
    const found = findProducts();
    $('pocet').textContent = countText(found.length);
    $('produkty').innerHTML = found.map(cardHtml).join('') || `
      <li class="callout col-span-full">Hledání neodpovídá žádný produkt. <button class="chip ml-2" type="button" data-reset>Zobrazit celý katalog</button></li>`;
  }

  // Obrázek i název otevírají stejný detail. Obrázek je proto pro klávesnici a čtečky vynechaný,
  // jinak by na každé kartě narazily dvakrát na totéž.
  function cardHtml(p) {
    return `
      <li class="card">
        <button class="card__img" type="button" data-detail="${p.id}" tabindex="-1" aria-hidden="true"><img src="${esc(p.image)}" alt="" width="800" height="600" loading="lazy"></button>
        <div class="flex flex-1 flex-col gap-4 p-5">
          <span>${tagHtml(p)}</span>
          <h3><button class="card__name" type="button" data-detail="${p.id}">${esc(nb(p.name))}</button></h3>
          <ul class="bullets">${p.bullets.map(b => `<li>${esc(b)}</li>`).join('')}</ul>
          <div class="mt-auto grid gap-3 pt-2">
            ${priceHtml(p)}
            ${stockHtml(p)}
            <button class="btn btn--cta" type="button" data-order="${p.id}" aria-label="Objednat na IČO: ${esc(p.name)}">Objednat na IČO</button>
          </div>
        </div>
      </li>`;
  }

  // ---------- 3. Detail produktu ----------

  // Podmínky stejné pro celý sortiment
  const DELIVERY_TERMS = [
    ['Záruka pro firmy', '12 měsíců'],
    ['Dodání', 'Po celé ČR, 3–5 pracovních dnů od připsání platby'],
    ['Platba', 'Převodem na základě zálohové faktury'],
    ['Doklad', 'Daňový doklad ke každé objednávce'],
    ['Reklamace', 'E-mailem, stačí krátké video nebo fotografie'],
  ];

  function openDetail(p) {
    Shop.openDialog($('detail'), `
      <div class="grid md:grid-cols-2">
        <div class="bg-sand"><img class="block aspect-4/3 h-auto w-full object-cover md:h-full" src="${esc(p.image)}" alt="${esc(p.name)}" width="800" height="600"></div>
        <div class="flex flex-col gap-4 p-5 md:p-8">
          <span>${tagHtml(p)}</span>
          <h2 id="detail-title" class="pr-10">${esc(nb(p.name))}</h2>
          <p class="text-muted">${esc(p.description)}</p>
          ${priceHtml(p)}
          ${stockHtml(p)}
          <button class="btn btn--cta" type="button" data-order="${p.id}">Objednat na IČO</button>
        </div>
      </div>
      <div class="grid gap-8 p-5 md:grid-cols-2 md:p-8">
        <div><h3 class="mb-2">Technické parametry</h3>${summary(p.specs)}</div>
        <div><h3 class="mb-2">Dodání a záruka</h3>${summary(DELIVERY_TERMS)}</div>
      </div>`, 'detail-title', 'Zavřít detail');
  }

  // ---------- 4. Objednávkový formulář ----------

  // Past na roboty: člověk pole _gotcha nevidí, robot ho vyplní a objednávka se zahodí.
  const BOT_TRAP = '<input class="trap" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true">';

  // 4.1 Otevře formulář: vlevo produkt, počet kusů a součet, vpravo údaje o firmě
  function openOrder(p) {
    current = p;
    // Objednat lze i z otevřeného detailu; ten by zůstal pod formulářem.
    $('detail').close();
    Shop.openDialog($('objednavka'), `
      <form novalidate id="formular" class="grid md:grid-cols-[1fr_1.5fr]">
        <div class="bg-sand p-5 md:p-8">
          <img class="block aspect-4/3 h-auto w-full rounded-lg object-cover max-md:hidden" src="${esc(p.image)}" alt="" width="800" height="600">
          <h3 class="mt-4 max-md:mt-0 max-md:pr-14">${esc(nb(p.name))}</h3>
          <div class="mt-4 grid gap-2">
            <label class="legend" for="f-pocet">Počet kusů</label>
            <div class="qty">
              <button type="button" data-step="-1" aria-label="Ubrat kus">−</button>
              <input id="f-pocet" name="pocet" type="number" inputmode="numeric" min="1" max="${MAX_QUANTITY}" value="1">
              <button type="button" data-step="1" aria-label="Přidat kus">+</button>
            </div>
          </div>
          <div class="mt-5 grid gap-2 border-0 border-t border-solid border-line pt-5 text-[15px]" id="soucet" aria-live="polite"></div>
        </div>
        <div class="p-5 md:p-8">
          <h2 id="objednavka-title" class="pr-12">Objednávka na IČO</h2>
          <p class="mt-2 text-[14px] text-muted">Pole označená * jsou povinná.</p>
          ${companyFieldsHtml()}
          ${BOT_TRAP}
          <div class="mt-4">
            <label class="check"><input type="checkbox" name="souhlas" id="f-souhlas" required aria-describedby="f-souhlas-err">
              <span>Potvrzuji, že nakupuji jako podnikatel (B2B) na IČO a beru na vědomí B2B obchodní podmínky (záruka 12 měsíců, závazná objednávka bez práva na odstoupení do 14 dnů).</span></label>
            <span class="err mt-1 block" id="f-souhlas-err"></span>
          </div>
          <button class="btn btn--cta mt-5 w-full" type="submit" id="odeslat">Odeslat závaznou objednávku</button>
          <p class="err mt-3" id="chyba" role="alert"></p>
          <p class="mt-3 text-[14px] leading-[22px] text-muted">Po odeslání objednávky vám obratem zašleme na e-mail zálohovou fakturu k úhradě převodem. Zboží expedujeme z EU skladu ihned po připsání platby.</p>
        </div>
      </form>`, 'objednavka-title', 'Zavřít objednávku');
    showTotals();
  }

  // Pole s údaji o firmě. Pravidla pro jejich kontrolu jsou níže v orderRules pod stejnými názvy.
  function companyFieldsHtml() {
    return `<div class="mt-5 grid gap-x-4 gap-y-3 sm:grid-cols-6">
            ${field({ name: 'ico', label: 'IČO', required: true, inputmode: 'numeric', cls: 'sm:col-span-3', hint: 'Nákup je určen pouze pro podnikatele.' })}
            ${field({ name: 'dic', label: 'DIČ (volitelné)', cls: 'sm:col-span-3' })}
            ${field({ name: 'firma', label: 'Název firmy / jméno podnikatele', required: true, autocomplete: 'organization', cls: 'sm:col-span-6' })}
            ${field({ name: 'osoba', label: 'Kontaktní osoba (jméno a příjmení)', required: true, autocomplete: 'name', cls: 'sm:col-span-6' })}
            ${field({ name: 'email', label: 'E-mail', type: 'email', required: true, autocomplete: 'email', cls: 'sm:col-span-3', hint: 'Sem zašleme zálohovou fakturu.' })}
            ${field({ name: 'telefon', label: 'Telefon', type: 'tel', required: true, autocomplete: 'tel', cls: 'sm:col-span-3' })}
            ${field({ name: 'adresa', label: 'Doručovací adresa (ulice a číslo)', required: true, autocomplete: 'street-address', cls: 'sm:col-span-6' })}
            ${field({ name: 'psc', label: 'PSČ', required: true, inputmode: 'numeric', autocomplete: 'postal-code', cls: 'sm:col-span-2' })}
            ${field({ name: 'mesto', label: 'Město', required: true, autocomplete: 'address-level2', cls: 'sm:col-span-4' })}
            ${field({ name: 'poznamka', label: 'Poznámka (volitelné)', type: 'textarea', cls: 'sm:col-span-6' })}
          </div>`;
  }

  // 4.2 Počet kusů z formuláře. Prázdné nebo nesmyslné pole platí za 1 kus, vyšší počet
  // se sníží na povolené maximum.
  const limitQuantity = n => Math.min(MAX_QUANTITY, Math.max(1, n));
  const readQuantity = () => limitQuantity(parseInt($('f-pocet').value, 10) || 1);

  // Součet pod počtem kusů. Plátce DPH ukazuje cenu bez DPH i s DPH, neplátce jen jednu.
  function showTotals() {
    const quantity = readQuantity();
    $('soucet').innerHTML = vat.payer ? `
      <div class="flex justify-between gap-4"><span>${quantity} × ${kc(current.price)}</span><span class="text-muted">bez DPH</span></div>
      <div class="flex flex-wrap items-baseline justify-between gap-x-4"><b class="font-display">Celkem bez DPH</b><span class="price">${kc(net(current, quantity))}</span></div>
      <div class="flex justify-between gap-4 text-muted"><span>Celkem s DPH</span><span>${kc(gross(current, quantity))}</span></div>` : `
      <div class="flex flex-wrap items-baseline justify-between gap-x-4"><b class="font-display">Celkem</b><span class="price">${kc(net(current, quantity))}</span></div>`;
  }

  // ---------- 5. Odeslání objednávky ----------

  // 5.1 Kontrola polí: název pole -> funkce, která vrátí text chyby, nebo '' (viz Shop.validate)
  const filled = error => v => v ? '' : error;
  const orderRules = {
    ico: v => Shop.validIco(v) ? '' : 'Zadejte platné IČO (8 číslic).',
    dic: v => !v || /^CZ\d{8,10}$/i.test(v.replace(/\s/g, '')) ? '' : 'DIČ má tvar CZ a 8 až 10 číslic.',
    firma: filled('Vyplňte název firmy nebo jméno podnikatele.'),
    osoba: v => /\S+\s+\S+/.test(v) ? '' : 'Vyplňte jméno a příjmení.',
    email: v => Shop.isEmail(v) ? '' : 'Zadejte platný e-mail.',
    telefon: v => Shop.isPhone(v) ? '' : 'Zadejte platné telefonní číslo.',
    adresa: filled('Vyplňte ulici a číslo.'),
    psc: v => digits(v).length === 5 ? '' : 'PSČ má 5 číslic.',
    mesto: filled('Vyplňte město.'),
    souhlas: v => v ? '' : 'Bez potvrzení nelze objednávku odeslat.',
  };

  // 5.2 Objednávka jako řádky [název, hodnota]. Stejné řádky vidí zákazník v rekapitulaci
  // a dostane je i firma. Nevyplněné nepovinné údaje se vynechají.
  function orderRows(value, quantity) {
    const netTotal = kc(net(current, quantity));
    return [
      ['Číslo objednávky', Shop.reference('B2B')],
      ['Produkt', current.name],
      ['Počet kusů', String(quantity)],
      [vat.payer ? 'Celkem bez DPH' : 'Celkem', netTotal],
      ['Celkem s DPH', vat.payer ? kc(gross(current, quantity)) : ''],
      ['IČO', digits(value('ico'))],
      ['DIČ', value('dic').replace(/\s/g, '').toUpperCase()],
      ['Firma', value('firma')],
      ['Kontaktní osoba', value('osoba')],
      ['E-mail', value('email')],
      ['Telefon', value('telefon')],
      ['Doručovací adresa', `${value('adresa')}, ${value('psc')} ${value('mesto')}`],
      ['Poznámka', value('poznamka')],
    ].filter(([, text]) => text);
  }

  // 5.3 Zkontroluje a odešle formulář. Při chybě spojení zůstane otevřený i s vyplněnými údaji.
  async function submitOrder(form) {
    $('chyba').textContent = '';
    if (!Shop.validate(form, orderRules)) return;
    // Vyplněná past znamená robota. Nic mu nehlásíme, aby se neměl čemu přizpůsobit.
    if (form.elements._gotcha.value) return;

    const value = name => form.elements[name].value.trim();
    const quantity = readQuantity();
    const rows = orderRows(value, quantity);
    const [, orderNumber] = rows[0];

    // Zablokované tlačítko brání tomu, aby netrpělivý zákazník objednal dvakrát.
    const button = $('odeslat');
    button.disabled = true;
    button.textContent = 'Odesíláme…';
    try {
      const result = await Shop.send(config.form, {
        subject: `${orderNumber}: ${current.name}, ${quantity} ks`,
        email: value('email'),
        ...Object.fromEntries(rows),
        'ID produktu': current.id,
        'Potvrzení B2B podmínek': 'ano',
      });
      showRecap(rows, result, value('email'));
    } catch (err) {
      button.disabled = false;
      button.textContent = 'Odeslat závaznou objednávku';
      $('chyba').textContent = `Objednávku se nepodařilo odeslat. Zkuste to znovu, nebo nám zavolejte na ${company.phone}. Vyplněné údaje zůstaly zachované.`;
    }
  }

  // 5.4 Rekapitulace nahradí formulář. result je z Shop.send: 'sent' = odesláno, 'demo' = není
  // nastavená adresa pro příjem, takže zákazník musí vědět, že objednávka nikam neodešla.
  function showRecap(rows, result, email) {
    const text = rows.map(row => row.join(': ')).join('\n');
    const sent = result === 'sent';
    Shop.openDialog($('objednavka'), `
      <div class="grid gap-6 p-5 md:p-10">
        <h2 id="objednavka-title" class="pr-12" tabindex="-1">${sent ? 'Objednávku jsme přijali' : 'Rekapitulace objednávky'}</h2>
        ${sent
          ? `<p class="callout">Zálohovou fakturu zašleme na <b>${esc(email)}</b>. Zboží expedujeme z EU skladu ihned po připsání platby.</p>`
          : `<p class="callout callout--warn"><b>Objednávka zatím nebyla odeslána.</b> Online příjem objednávek právě připravujeme. Zkopírujte si prosím rekapitulaci a objednejte telefonicky na ${tel(company.phone)}.</p>`}
        ${summary(rows)}
        <div class="flex flex-wrap gap-3">
          <button class="btn" type="button" data-copy="${esc(text)}" data-done="Zkopírováno" data-fail="Kopírování se nezdařilo">Zkopírovat rekapitulaci</button>
          <button class="btn btn--ghost" type="button" data-close>Zpět do katalogu</button>
        </div>
      </div>`, 'objednavka-title', 'Zavřít rekapitulaci');
    // Odeslané tlačítko zmizelo; čtečka má pokračovat od nadpisu s výsledkem.
    $('objednavka-title').focus();
  }

  // ---------- 6. Události ----------

  function selectCategory(button) {
    state.category = button.dataset.category;
    // Tlačítka se nepřekreslují, jen přepnou stav. Zmáčknuté by jinak přišlo o fokus.
    document.querySelectorAll('[data-category]').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    renderProducts();
  }

  function resetFilters() {
    state.category = ALL;
    state.query = $('q').value = '';
    renderFilters();
    renderProducts();
  }

  function changeQuantity(step) {
    $('f-pocet').value = limitQuantity(readQuantity() + step);
    showTotals();
  }

  // Tlačítka v katalogu a dialozích vznikají až za běhu, proto se klik zachytává na celé stránce.
  document.addEventListener('click', e => {
    // Rozbalený kontakt v hlavičce zavře klik kamkoli mimo něj.
    const quick = document.querySelector('.quick');
    if (quick.open && !e.target.closest('.quick')) quick.open = false;

    const button = e.target.closest('[data-category],[data-detail],[data-order],[data-reset],[data-step]');
    if (!button) return;
    const { category, detail, order, step } = button.dataset;
    if (category) selectCategory(button);
    else if (detail) openDetail(productById(detail));
    else if (order) openOrder(productById(order));
    else if (step) changeQuantity(Number(step));
    else resetFilters();
  });

  // Hledání filtruje už při psaní, Enter proto jen odroluje ke katalogu.
  $('q').addEventListener('input', e => { state.query = e.target.value.trim(); renderProducts(); });
  $('hledani').addEventListener('submit', e => { e.preventDefault(); $('katalog').scrollIntoView(); });

  $('objednavka').addEventListener('submit', e => { e.preventDefault(); submitOrder(e.target); });
  // Při psaní se přepočítá jen součet. Samotné číslo se opraví až po opuštění pole, jinak by
  // nešlo smazat a napsat nové.
  $('objednavka').addEventListener('input', e => { if (e.target.id === 'f-pocet') showTotals(); });
  $('objednavka').addEventListener('change', e => {
    if (e.target.id !== 'f-pocet') return;
    e.target.value = readQuantity();
    showTotals();
  });

  // ---------- Spuštění ----------

  showCompany();
  renderFilters();
  renderProducts();
})();
