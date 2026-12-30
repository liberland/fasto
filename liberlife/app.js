/* LiberLife – přepínač zemí, katalog, detail produktu a nezávazná poptávka.
   Běží v prohlížeči na stránce /liberlife/. Data, texty a nastavení (config, countries,
   categories, products, translations) jsou v data.js, společné funkce (Shop) v ../shop/ui.js;
   oba soubory se načítají před tímto.
   Země určuje jazyk, měnu i prodávajícího a pamatuje se v prohlížeči. Poptávku odešle na adresu
   config.form.endpoint; dokud je prázdná, ukáže jen přehled s upozorněním, že neodešla.
   Čísla v nadpisech odpovídají stromu v README.md, „How the program works: liberlife/app.js“. */
(function () {
  'use strict';
  const { esc, digits, mail, tel, field, summary, nb } = Shop;

  const STORAGE_KEY = 'liberlife-country';
  const DEFAULT_COUNTRY = 'cz';
  const ALL = 'all';        // filtr „Vše“, tedy žádná konkrétní kategorie

  // Co má návštěvník právě zvolené
  let code = initialCountry();  // kód země: cz, hr nebo rs; je to i klíč všech překladů
  let filter = ALL;             // kategorie v katalogu
  let current = null;           // produkt, na který se právě ptá

  // ---------- Společné funkce ----------

  const $ = id => document.getElementById(id);
  const productById = id => products.find(p => p.id === id);
  const categoryById = id => categories.find(c => c.id === id);
  // Zvolená země a její texty. Funkce, ne konstanty, protože se země za běhu mění.
  const country = () => countries[code];
  const texts = () => translations[code];

  // Cena v měně zvolené země
  const price = p => Shop.money(p.price[country().currency], country().currency, country().locale);
  // Orientační cena v dinárech, zaokrouhlená na stovky, aby nepůsobila jako závazná.
  // Mimo Srbsko je prázdná.
  const priceRsd = p => country().showRsd
    ? '≈ ' + Shop.money(Math.round(p.price.EUR * config.rsdPerEur / 100) * 100, 'RSD', country().locale)
    : '';

  // Opakované části karty, detailu, formuláře a patičky
  const priceHtml = p => `<p><span class="price">${price(p)}</span>${priceRsd(p) ? `<br><span class="text-[14px] text-muted">${priceRsd(p)}</span>` : ''}</p>`;
  const tagHtml = p => {
    const category = categoryById(p.category);
    return `<span class="tag tag--${category.tag}">${esc(category.name[code])}</span>`;
  };
  // Adresa prodávajícího; s ní i prodejna, pokud ji v dané zemi má
  const addressHtml = seller => `${esc(seller.address)}${seller.store ? `<br>${esc(seller.store)}` : ''}<br>${seller.idLabel}: ${esc(seller.id)}`;

  // ---------- 1. Země ----------

  // 1.1 Země při otevření stránky. Pořadí: odkaz ?zeme=hr, poslední volba, časové pásmo, jinak
  // Česko. Object.hasOwn propustí jen skutečné země, ne třeba „toString“, které má každý objekt.
  function initialCountry() {
    const fromUrl = new URLSearchParams(location.search).get('zeme');
    if (Object.hasOwn(countries, fromUrl || '')) return fromUrl;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (Object.hasOwn(countries, saved || '')) return saved;
    } catch (e) { /* prohlížeč úložiště zakazuje, pokračuje se časovým pásmem */ }
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return Object.keys(countries).find(c => countries[c].timeZone === zone) || DEFAULT_COUNTRY;
  }

  // 1.2 Tlačítka zemí v hlavičce
  function renderCountries() {
    $('zeme').innerHTML = Object.entries(countries).map(([c, { flag }]) =>
      `<button class="country" type="button" data-country="${c}" aria-pressed="false"><img src="../assets/flags/${flag}.svg" alt="" width="21" height="14">${c.toUpperCase()}</button>`).join('');
  }

  // 1.3 Přepnutí země. Zapamatuje se, a pokud je země v adrese, opraví se i tam. Jinak by
  // obnovení stránky nebo poslaný odkaz vrátily tu předchozí.
  function setCountry(next) {
    code = next;
    try { localStorage.setItem(STORAGE_KEY, code); } catch (e) { /* platí jen do zavření stránky */ }
    const url = new URL(location.href);
    if (url.searchParams.has('zeme')) {
      url.searchParams.set('zeme', code);
      history.replaceState(null, '', url);
    }
    renderPage();
  }

  // ---------- 2. Texty stránky ----------

  // Přepíše celou stránku do jazyka zvolené země.
  function renderPage() {
    const x = texts();
    document.documentElement.lang = country().lang;
    document.title = x.pageTitle;

    // 2.1 Pevné texty: atribut data-t v index.html říká, který text z překladů kam patří.
    document.querySelectorAll('[data-t]').forEach(el => { el.textContent = x[el.dataset.t]; });
    $('nav').setAttribute('aria-label', x.navLabel);
    $('zeme').setAttribute('aria-label', x.countryLabel);
    $('filtry').setAttribute('aria-label', x.filterLabel);
    $('vzorova').hidden = !config.sampleData;
    $('zeme').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.country === code)));

    // 2.2 Seznamy: sliby, postup a časté otázky (první je otevřená)
    $('sliby').innerHTML = x.promises
      .map(([title, text]) => `<li><b>${esc(title)}</b>${esc(text)}</li>`).join('');
    $('kroky').innerHTML = x.steps
      .map(([title, text], i) => `<li class="step in"><span class="k" aria-hidden="true">${i + 1}</span><h3>${esc(title)}</h3><p>${esc(text)}</p></li>`).join('');
    $('otazky').innerHTML = x.faq
      .map(([question, answer], i) => `<details class="faq__item"${i ? '' : ' open'}><summary><h3>${esc(question)}</h3><span class="faq__icon" aria-hidden="true"></span></summary><div class="faq__a">${esc(answer)}</div></details>`).join('');

    // 2.3 Prodávající v patičce
    $('prodavajici').innerHTML = sellerHtml();

    renderCatalog();
  }

  // Úplné údaje prodávajícího. Telefon a e-mail se vynechají, když v datech chybí.
  function sellerHtml() {
    const x = texts(), seller = country().seller;
    const phone = seller.phone ? `<br>${x.phone}: ${tel(seller.phone)}` : '';
    const email = seller.email ? `<br>${x.email}: ${mail(seller.email)}` : '';
    return `<b class="font-display text-[18px]">${esc(seller.name)}</b><br>${addressHtml(seller)} · ${seller.vatLabel}: ${esc(seller.vat)}${phone}${email}`;
  }

  // ---------- 3. Katalog ----------

  // Tlačítka kategorií, počet a karty produktů zvolené kategorie
  function renderCatalog() {
    const x = texts();
    $('filtry').innerHTML = [{ id: ALL, name: { [code]: x.all } }, ...categories]
      .map(c => `<button class="chip" type="button" data-category="${c.id}" aria-pressed="${c.id === filter}">${esc(c.name[code])}</button>`).join('');
    const shown = products.filter(p => filter === ALL || p.category === filter);
    // Skloňování počtu je v každém jazyce jiné, proto je count v překladech funkce.
    $('pocet').textContent = x.count(shown.length);
    $('produkty').innerHTML = shown.map(cardHtml).join('');
  }

  // Obrázek i název otevírají stejný detail. Obrázek je proto pro klávesnici a čtečky vynechaný,
  // jinak by na každé kartě narazily dvakrát na totéž.
  function cardHtml(p) {
    const x = texts();
    return `
      <li class="card">
        <button class="card__img" type="button" data-detail="${p.id}" tabindex="-1" aria-hidden="true"><img src="${esc(p.image)}" alt="" width="800" height="600" loading="lazy"></button>
        <div class="flex flex-1 flex-col gap-4 p-6">
          <span>${tagHtml(p)}</span>
          <h3><button class="card__name" type="button" data-detail="${p.id}">${esc(nb(p.name[code]))}</button></h3>
          <ul class="bullets">${p.bullets[code].map(b => `<li>${esc(b)}</li>`).join('')}</ul>
          <div class="mt-auto grid gap-3 pt-2">
            ${priceHtml(p)}
            <p class="stock">${esc(x.availability)}</p>
            <button class="btn btn--cta" type="button" data-order="${p.id}" aria-label="${esc(x.order)}: ${esc(p.name[code])}">${esc(x.order)}</button>
          </div>
        </div>
      </li>`;
  }

  // ---------- 4. Detail produktu ----------

  // Popis, cena, parametry, postup nákupu a upozornění, že nejde o zdravotnický prostředek
  function openDetail(p) {
    const x = texts();
    const steps = x.steps
      .map(([title, text], i) => `<li class="py-3"><span class="n" aria-hidden="true">${i + 1}</span><div class="text-[14px] leading-[21px] text-muted"><b class="mb-0 text-[15px] leading-6 text-ink">${esc(title)}</b>${esc(text)}</div></li>`).join('');
    Shop.openDialog($('detail'), `
      <div class="grid md:grid-cols-2">
        <div class="bg-ink"><img class="block aspect-4/3 h-auto w-full object-cover md:h-full" src="${esc(p.image)}" alt="${esc(p.name[code])}" width="800" height="600"></div>
        <div class="flex flex-col gap-4 p-5 md:p-8">
          <span>${tagHtml(p)}</span>
          <h2 id="detail-title" class="pr-10">${esc(nb(p.name[code]))}</h2>
          <p class="text-muted">${esc(p.description[code])}</p>
          ${priceHtml(p)}
          <p class="text-[14px] text-muted">${esc(x.priceNote)} ${esc(x.rsdNote)}</p>
          <p class="stock">${esc(x.availability)}</p>
          <button class="btn btn--cta" type="button" data-order="${p.id}">${esc(x.order)}</button>
        </div>
      </div>
      <div class="grid gap-8 p-5 md:grid-cols-2 md:p-8">
        <div><h3 class="mb-2">${esc(x.specsTitle)}</h3>${summary(p.specs[code])}</div>
        <div><h3 class="mb-2">${esc(x.processTitle)}</h3>
          <ol class="list">${steps}</ol>
        </div>
      </div>
      <p class="px-5 pb-8 text-[13px] leading-5 text-muted md:px-8">${esc(x.disclaimer)}</p>`, 'detail-title', x.close);
  }

  // ---------- 5. Poptávkový formulář ----------

  // Past na roboty: člověk pole _gotcha nevidí, robot ho vyplní a poptávka se zahodí.
  const BOT_TRAP = '<input class="trap" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true">';

  // Vlevo produkt s cenou a prodávajícím, vpravo údaje zájemce
  function openInquiry(p) {
    current = p;
    const x = texts(), seller = country().seller;
    // Poptat lze i z otevřeného detailu; ten by zůstal pod formulářem.
    $('detail').close();
    Shop.openDialog($('poptavka'), `
      <form novalidate id="formular" class="grid md:grid-cols-[1fr_1.5fr]">
        <div class="bg-sand p-5 md:p-8">
          <img class="block aspect-4/3 h-auto w-full rounded-lg object-cover max-md:hidden" src="${esc(p.image)}" alt="" width="800" height="600">
          <h3 class="mt-4 max-md:mt-0 max-md:pr-14">${esc(nb(p.name[code]))}</h3>
          <div class="mt-2">${priceHtml(p)}</div>
          <p class="mt-1 text-[13px] leading-5 text-muted">${esc(x.priceNote)} ${esc(x.rsdNote)}</p>
          <div class="mt-5 border-0 border-t border-solid border-line pt-4 text-[14px] leading-[22px]">
            <span class="text-muted">${esc(x.sellerLabel)}</span><br><b class="font-display text-[16px]">${esc(seller.name)}</b><br>${addressHtml(seller)}
          </div>
        </div>
        <div class="p-5 md:p-8">
          <h2 id="poptavka-title" class="pr-12">${esc(x.formTitle)}</h2>
          <p class="mt-2 text-[14px] text-muted">${esc(x.required)}</p>
          ${customerFieldsHtml()}
          ${BOT_TRAP}
          <button class="btn btn--cta mt-5 w-full" type="submit" id="odeslat">${esc(x.submit)}</button>
          <p class="err mt-3" id="chyba" role="alert"></p>
          <p class="mt-3 text-[14px] leading-[22px] text-muted">${esc(x.submitNote)}</p>
        </div>
      </form>`, 'poptavka-title', x.close);
  }

  // Pole formuláře. Pravidla pro jejich kontrolu jsou níže v inquiryRules pod stejnými názvy.
  // Firemní údaje (#firemni) jsou skryté, dokud zájemce nezvolí, že kupuje jako firma.
  function customerFieldsHtml() {
    const x = texts(), companyId = country().companyId;
    return `<div class="mt-5 grid gap-x-4 gap-y-3 sm:grid-cols-2">
            <fieldset class="sm:col-span-2"><legend class="legend mb-2">${esc(x.fType)}</legend>
              <div class="grid gap-3 sm:grid-cols-2">${optionHtml('typ', 'person', [x.person, ''], true)}${optionHtml('typ', 'business', [x.business, ''])}</div></fieldset>
            <div class="grid gap-x-4 gap-y-3 sm:col-span-2 sm:grid-cols-2" id="firemni" hidden>
              ${field({ name: 'firma', label: x.fCompany, required: true, autocomplete: 'organization' })}
              ${field({ name: 'idfirmy', label: companyId.label, required: true, inputmode: 'numeric' })}
            </div>
            ${field({ name: 'jmeno', label: x.fName, required: true, autocomplete: 'name' })}
            ${field({ name: 'mesto', label: x.fCity, required: true, autocomplete: 'address-level2' })}
            ${field({ name: 'email', label: x.fEmail, type: 'email', required: true, autocomplete: 'email' })}
            ${field({ name: 'telefon', label: x.fPhone, type: 'tel', required: true, autocomplete: 'tel' })}
            <fieldset class="sm:col-span-2"><legend class="legend mb-2">${esc(x.fShipping)}</legend>
              <div class="grid gap-3 sm:grid-cols-2">${optionHtml('doprava', 'air', x.air, true)}${optionHtml('doprava', 'sea', x.sea)}</div></fieldset>
            ${field({ name: 'poznamka', label: x.fNote, type: 'textarea', cls: 'sm:col-span-2' })}
          </div>`;
  }

  // Jedna volba z několika (přepínač) s krátkým vysvětlením
  function optionHtml(name, value, [label, note], checked) {
    return `<label class="option"><input type="radio" name="${name}" value="${value}"${checked ? ' checked' : ''}><span><b>${esc(label)}</b>${esc(note)}</span></label>`;
  }

  // ---------- 6. Odeslání poptávky ----------

  // 6.1 Kontrola polí: název pole -> funkce, která vrátí text chyby, nebo '' (viz Shop.validate).
  // Skrytá firemní pole Shop.validate přeskočí.
  function inquiryRules() {
    const x = texts(), companyId = country().companyId;
    const filled = error => v => v ? '' : error;
    // České IČO má kontrolní číslici, kterou umíme ověřit. U OIB a PIB se hlídá jen počet číslic.
    const isCompanyId = v => code === 'cz' ? Shop.validIco(v) : digits(v).length === companyId.digits;
    return {
      firma: filled(x.errCompany),
      idfirmy: v => isCompanyId(v) ? '' : x.errId(companyId.label, companyId.digits),
      jmeno: v => /\S+\s+\S+/.test(v) ? '' : x.errName,
      mesto: filled(x.errCity),
      email: v => Shop.isEmail(v) ? '' : x.errEmail,
      telefon: v => Shop.isPhone(v) ? '' : x.errPhone,
    };
  }

  // 6.2 Poptávka jako řádky [název, hodnota] v jazyce zájemce. Stejné řádky vidí v přehledu
  // a dostane je i prodávající. Nevyplněné údaje se vynechají.
  function inquiryRows(value) {
    const x = texts();
    const business = value('typ') === 'business';
    return [
      [x.rRef, Shop.reference('LL-' + code.toUpperCase())],
      [x.sellerLabel, country().seller.name],
      [x.rProduct, current.name[code]],
      [x.rPrice, [price(current), priceRsd(current)].filter(Boolean).join(' ')],
      [x.fType, business ? x.business : x.person],
      // Kdo přepnul zpět na soukromou osobu, může mít skrytá firemní pole stále vyplněná.
      [x.fCompany, business ? value('firma') : ''],
      [country().companyId.label, business ? digits(value('idfirmy')) : ''],
      [x.fName, value('jmeno')],
      [x.fEmail, value('email')],
      [x.fPhone, value('telefon')],
      [x.fCity, value('mesto')],
      [x.fShipping, value('doprava') === 'air' ? x.air[0] : x.sea[0]],
      [x.fNote, value('poznamka')],
    ].filter(([, text]) => text);
  }

  // 6.3 Zkontroluje a odešle formulář. Při chybě spojení zůstane otevřený i s vyplněnými údaji.
  async function submitInquiry(form) {
    const x = texts();
    $('chyba').textContent = '';
    if (!Shop.validate(form, inquiryRules())) return;
    // Vyplněná past znamená robota. Nic mu nehlásíme, aby se neměl čemu přizpůsobit.
    if (form.elements._gotcha.value) return;

    const value = name => form.elements[name].value.trim();
    const rows = inquiryRows(value);
    const [, inquiryNumber] = rows[0];

    // Zablokované tlačítko brání dvojímu odeslání.
    const button = $('odeslat');
    button.disabled = true;
    button.textContent = x.sending;
    try {
      const result = await Shop.send(config.form, {
        // Předmět je vždy s českým názvem produktu, ať zájemce píše odkudkoli.
        subject: `${inquiryNumber}: ${current.name.cz}`,
        email: value('email'),
        country: code.toUpperCase(),
        productId: current.id,
        ...Object.fromEntries(rows),
      });
      showRecap(rows, result, value('email'));
    } catch (err) {
      button.disabled = false;
      button.textContent = x.submit;
      $('chyba').textContent = x.errSend;
    }
  }

  // 6.4 Přehled nahradí formulář. result je z Shop.send: 'sent' = odesláno, 'demo' = není
  // nastavená adresa pro příjem, takže zájemce musí vědět, že poptávka nikam neodešla.
  function showRecap(rows, result, email) {
    const x = texts(), { phone } = country().seller;
    const text = rows.map(row => row.join(': ')).join('\n');
    const sent = result === 'sent';
    // Zavolat nabízíme jen tam, kde má prodávající telefon.
    const callUs = Shop.isPlaceholder(phone) ? '' : ` ${esc(x.demoCall)} ${tel(phone)}.`;
    Shop.openDialog($('poptavka'), `
      <div class="grid gap-6 p-5 md:p-10">
        <h2 id="poptavka-title" class="pr-12" tabindex="-1">${esc(sent ? x.sentTitle : x.demoTitle)}</h2>
        ${sent
          ? `<p class="callout">${esc(x.sentText)} <b>${esc(email)}</b>.</p>`
          : `<p class="callout callout--warn"><b>${esc(x.demoText)}</b> ${esc(x.demoMore)}${callUs}</p>`}
        ${summary(rows)}
        <div class="flex flex-wrap gap-3">
          <button class="btn" type="button" data-copy="${esc(text)}" data-done="${esc(x.copied)}" data-fail="${esc(x.copyFail)}">${esc(x.copy)}</button>
          <button class="btn btn--ghost" type="button" data-close>${esc(x.back)}</button>
        </div>
      </div>`, 'poptavka-title', x.close);
    // Odeslané tlačítko zmizelo; čtečka má pokračovat od nadpisu s výsledkem.
    $('poptavka-title').focus();
  }

  // ---------- 7. Události ----------

  function selectCategory(id) {
    filter = id;
    renderCatalog();
    // Překreslením zmizelo i zmáčknuté tlačítko, proto se fokus vrací na jeho nástupce.
    document.querySelector(`[data-category="${filter}"]`).focus();
  }

  // Tlačítka v katalogu a dialozích vznikají až za běhu, proto se klik zachytává na celé stránce.
  document.addEventListener('click', e => {
    const button = e.target.closest('[data-country],[data-category],[data-detail],[data-order]');
    if (!button) return;
    const { country: countryCode, category, detail, order } = button.dataset;
    if (countryCode) setCountry(countryCode);
    else if (category) selectCategory(category);
    else if (detail) openDetail(productById(detail));
    else openInquiry(productById(order));
  });

  // Firemní údaje se ukážou jen tomu, kdo kupuje jako firma.
  $('poptavka').addEventListener('change', e => {
    if (e.target.name === 'typ') $('firemni').hidden = e.target.value !== 'business';
  });
  $('poptavka').addEventListener('submit', e => { e.preventDefault(); submitInquiry(e.target); });

  // ---------- Spuštění ----------

  renderCountries();
  renderPage();
})();
