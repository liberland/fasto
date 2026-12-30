/* LiberLife – přepínač zemí, katalog, detail a poptávka. Data a texty jsou v data.js. */
(function () {
  'use strict';
  const { esc, digits, mail, tel, field, summary, nb } = Shop;
  const $ = id => document.getElementById(id);
  const byId = id => products.find(p => p.id === id);
  let code = initialCountry();
  let filter = 'all';

  const country = () => countries[code];
  const t = () => translations[code];
  const category = id => categories.find(c => c.id === id);

  /* Pořadí: odkaz ?zeme=hr, poslední volba, časové pásmo, jinak Česko */
  function initialCountry() {
    const fromUrl = new URLSearchParams(location.search).get('zeme');
    if (Object.hasOwn(countries, fromUrl || '')) return fromUrl;
    try {
      const saved = localStorage.getItem('liberlife-country');
      if (Object.hasOwn(countries, saved || '')) return saved;
    } catch (e) { /* úložiště není dostupné */ }
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    return Object.keys(countries).find(c => countries[c].timeZone === zone) || 'cz';
  }

  function setCountry(next) {
    code = next;
    try { localStorage.setItem('liberlife-country', code); } catch (e) { /* bez uložení */ }
    const url = new URL(location.href);
    if (url.searchParams.has('zeme')) { url.searchParams.set('zeme', code); history.replaceState(null, '', url); }
    render();
  }

  const price = p => Shop.money(p.price[country().currency], country().currency, country().locale);
  const rsd = p => country().showRsd
    ? '≈ ' + Shop.money(Math.round(p.price.EUR * config.rsdPerEur / 100) * 100, 'RSD', country().locale) : '';
  const priceHtml = p => `<p><span class="price">${price(p)}</span>${rsd(p) ? `<br><span class="text-[14px] text-muted">${rsd(p)}</span>` : ''}</p>`;
  const tagHtml = p => { const c = category(p.category); return `<span class="tag tag--${c.tag}">${esc(c.name[code])}</span>`; };

  function render() {
    const x = t(), s = country().seller;
    document.documentElement.lang = country().lang;
    document.title = x.pageTitle;
    document.querySelectorAll('[data-t]').forEach(el => { el.textContent = x[el.dataset.t]; });
    $('nav').setAttribute('aria-label', x.navLabel);
    $('zeme').setAttribute('aria-label', x.countryLabel);
    $('filtry').setAttribute('aria-label', x.filterLabel);
    $('vzorova').hidden = !config.sampleData;
    $('zeme').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.country === code)));
    $('sliby').innerHTML = x.promises.map(([a, b]) => `<li><b>${esc(a)}</b>${esc(b)}</li>`).join('');
    $('kroky').innerHTML = x.steps.map(([a, b], i) => `<li class="step in"><span class="k" aria-hidden="true">${i + 1}</span><h3>${esc(a)}</h3><p>${esc(b)}</p></li>`).join('');
    $('otazky').innerHTML = x.faq.map(([q, a], i) => `<details class="faq__item"${i ? '' : ' open'}><summary><h3>${esc(q)}</h3><span class="faq__icon" aria-hidden="true"></span></summary><div class="faq__a">${esc(a)}</div></details>`).join('');
    $('prodavajici').innerHTML = `<b class="font-display text-[18px]">${esc(s.name)}</b><br>${esc(s.address)}${s.store ? `<br>${esc(s.store)}` : ''}<br>${s.idLabel}: ${esc(s.id)} · ${s.vatLabel}: ${esc(s.vat)}${s.phone ? `<br>${x.phone}: ${tel(s.phone)}` : ''}${s.email ? `<br>${x.email}: ${mail(s.email)}` : ''}`;
    renderCatalog();
  }

  function renderCatalog() {
    const x = t();
    $('filtry').innerHTML = [{ id: 'all', name: { [code]: x.all } }, ...categories]
      .map(c => `<button class="chip" type="button" data-category="${c.id}" aria-pressed="${c.id === filter}">${esc(c.name[code])}</button>`).join('');
    const list = products.filter(p => filter === 'all' || p.category === filter);
    $('pocet').textContent = x.count(list.length);
    $('produkty').innerHTML = list.map(p => `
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
      </li>`).join('');
  }

  function openDetail(p) {
    const x = t();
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
          <ol class="list">${x.steps.map(([a, b], i) => `<li class="py-3"><span class="n" aria-hidden="true">${i + 1}</span><div class="text-[14px] leading-[21px] text-muted"><b class="mb-0 text-[15px] leading-6 text-ink">${esc(a)}</b>${esc(b)}</div></li>`).join('')}</ol>
        </div>
      </div>
      <p class="px-5 pb-8 text-[13px] leading-5 text-muted md:px-8">${esc(x.disclaimer)}</p>`, 'detail-title', x.close);
  }

  let current = null;
  function openInquiry(p) {
    current = p;
    const x = t(), s = country().seller, id = country().companyId;
    const option = (name, value, label, note, checked) =>
      `<label class="option"><input type="radio" name="${name}" value="${value}"${checked ? ' checked' : ''}><span><b>${esc(label)}</b>${note ? esc(note) : ''}</span></label>`;
    $('detail').close();
    Shop.openDialog($('poptavka'), `
      <form novalidate id="formular" class="grid md:grid-cols-[1fr_1.5fr]">
        <div class="bg-sand p-5 md:p-8">
          <img class="block aspect-4/3 h-auto w-full rounded-lg object-cover max-md:hidden" src="${esc(p.image)}" alt="" width="800" height="600">
          <h3 class="mt-4 max-md:mt-0 max-md:pr-14">${esc(nb(p.name[code]))}</h3>
          <div class="mt-2">${priceHtml(p)}</div>
          <p class="mt-1 text-[13px] leading-5 text-muted">${esc(x.priceNote)} ${esc(x.rsdNote)}</p>
          <div class="mt-5 border-0 border-t border-solid border-line pt-4 text-[14px] leading-[22px]">
            <span class="text-muted">${esc(x.sellerLabel)}</span><br><b class="font-display text-[16px]">${esc(s.name)}</b><br>${esc(s.address)}${s.store ? `<br>${esc(s.store)}` : ''}<br>${s.idLabel}: ${esc(s.id)}
          </div>
        </div>
        <div class="p-5 md:p-8">
          <h2 id="poptavka-title" class="pr-12">${esc(x.formTitle)}</h2>
          <p class="mt-2 text-[14px] text-muted">${esc(x.required)}</p>
          <div class="mt-5 grid gap-x-4 gap-y-3 sm:grid-cols-2">
            <fieldset class="sm:col-span-2"><legend class="legend mb-2">${esc(x.fType)}</legend>
              <div class="grid gap-3 sm:grid-cols-2">${option('typ', 'person', x.person, '', true)}${option('typ', 'business', x.business, '')}</div></fieldset>
            <div class="grid gap-x-4 gap-y-3 sm:col-span-2 sm:grid-cols-2" id="firemni" hidden>
              ${field({ name: 'firma', label: x.fCompany, required: true, autocomplete: 'organization' })}
              ${field({ name: 'idfirmy', label: id.label, required: true, inputmode: 'numeric' })}
            </div>
            ${field({ name: 'jmeno', label: x.fName, required: true, autocomplete: 'name' })}
            ${field({ name: 'mesto', label: x.fCity, required: true, autocomplete: 'address-level2' })}
            ${field({ name: 'email', label: x.fEmail, type: 'email', required: true, autocomplete: 'email' })}
            ${field({ name: 'telefon', label: x.fPhone, type: 'tel', required: true, autocomplete: 'tel' })}
            <fieldset class="sm:col-span-2"><legend class="legend mb-2">${esc(x.fShipping)}</legend>
              <div class="grid gap-3 sm:grid-cols-2">${option('doprava', 'air', x.air[0], x.air[1], true)}${option('doprava', 'sea', x.sea[0], x.sea[1])}</div></fieldset>
            ${field({ name: 'poznamka', label: x.fNote, type: 'textarea', cls: 'sm:col-span-2' })}
          </div>
          <input class="trap" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true">
          <button class="btn btn--cta mt-5 w-full" type="submit" id="odeslat">${esc(x.submit)}</button>
          <p class="err mt-3" id="chyba" role="alert"></p>
          <p class="mt-3 text-[14px] leading-[22px] text-muted">${esc(x.submitNote)}</p>
        </div>
      </form>`, 'poptavka-title', x.close);
  }

  async function submit(form) {
    const x = t(), s = country().seller, id = country().companyId;
    const need = text => v => v ? '' : text;
    $('chyba').textContent = '';
    const valid = Shop.validate(form, {
      firma: need(x.errCompany),
      idfirmy: v => (code === 'cz' ? Shop.validIco(v) : digits(v).length === id.digits) ? '' : x.errId(id.label, id.digits),
      jmeno: v => /\S+\s+\S+/.test(v) ? '' : x.errName,
      mesto: need(x.errCity),
      email: v => Shop.isEmail(v) ? '' : x.errEmail,
      telefon: v => Shop.isPhone(v) ? '' : x.errPhone,
    });
    if (!valid || form.elements._gotcha.value) return;
    const v = name => form.elements[name].value.trim();
    const business = v('typ') === 'business';
    const rows = [
      [x.rRef, Shop.reference('LL-' + code.toUpperCase())],
      [x.sellerLabel, s.name],
      [x.rProduct, current.name[code]],
      [x.rPrice, [price(current), rsd(current)].filter(Boolean).join(' ')],
      [x.fType, business ? x.business : x.person],
      [x.fCompany, business ? v('firma') : ''],
      [id.label, business ? digits(v('idfirmy')) : ''],
      [x.fName, v('jmeno')],
      [x.fEmail, v('email')],
      [x.fPhone, v('telefon')],
      [x.fCity, v('mesto')],
      [x.fShipping, v('doprava') === 'air' ? x.air[0] : x.sea[0]],
      [x.fNote, v('poznamka')],
    ].filter(r => r[1]);
    const button = $('odeslat');
    button.disabled = true;
    button.textContent = x.sending;
    try {
      const result = await Shop.send(config.form, {
        subject: `${rows[0][1]}: ${current.name.cz}`,
        email: v('email'),
        country: code.toUpperCase(),
        productId: current.id,
        ...Object.fromEntries(rows),
      });
      showRecap(rows, result, v('email'));
    } catch (err) {
      button.disabled = false;
      button.textContent = x.submit;
      $('chyba').textContent = x.errSend;
    }
  }

  function showRecap(rows, result, email) {
    const x = t(), s = country().seller, sent = result === 'sent';
    Shop.openDialog($('poptavka'), `
      <div class="grid gap-6 p-5 md:p-10">
        <h2 id="poptavka-title" class="pr-12" tabindex="-1">${esc(sent ? x.sentTitle : x.demoTitle)}</h2>
        ${sent
          ? `<p class="callout">${esc(x.sentText)} <b>${esc(email)}</b>.</p>`
          : `<p class="callout callout--warn"><b>${esc(x.demoText)}</b> ${esc(x.demoMore)}${Shop.isPlaceholder(s.phone) ? '' : ` ${esc(x.demoCall)} ${tel(s.phone)}.`}</p>`}
        ${summary(rows)}
        <div class="flex flex-wrap gap-3">
          <button class="btn" type="button" data-copy="${esc(rows.map(r => r.join(': ')).join('\n'))}" data-done="${esc(x.copied)}" data-fail="${esc(x.copyFail)}">${esc(x.copy)}</button>
          <button class="btn btn--ghost" type="button" data-close>${esc(x.back)}</button>
        </div>
      </div>`, 'poptavka-title', x.close);
    $('poptavka-title').focus();
  }

  $('zeme').innerHTML = Object.entries(countries).map(([c, d]) =>
    `<button class="country" type="button" data-country="${c}" aria-pressed="false"><img src="../assets/flags/${d.flag}.svg" alt="" width="21" height="14">${c.toUpperCase()}</button>`).join('');

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-country],[data-category],[data-detail],[data-order]');
    if (!b) return;
    const d = b.dataset;
    if (d.country) setCountry(d.country);
    else if (d.category) {
      filter = d.category;
      renderCatalog();
      document.querySelector(`[data-category="${filter}"]`).focus();
    } else if (d.detail) openDetail(byId(d.detail));
    else openInquiry(byId(d.order));
  });
  $('poptavka').addEventListener('change', e => { if (e.target.name === 'typ') $('firemni').hidden = e.target.value !== 'business'; });
  $('poptavka').addEventListener('submit', e => { e.preventDefault(); submit(e.target); });

  render();
})();
