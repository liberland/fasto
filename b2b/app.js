/* FASTO B2B – katalog, detail a objednávka. Data a nastavení jsou v products.js. */
(function () {
  'use strict';
  const { esc, digits, plain, mail, tel, field, summary, nb } = Shop;
  const $ = id => document.getElementById(id);
  const { company, vat } = config;
  const kc = n => Shop.money(n, 'CZK', 'cs-CZ');
  const round = n => Math.round(n * 100) / 100;
  const gross = (p, qty = 1) => round((p.priceVat ?? round(p.price * (1 + vat.rate))) * qty);
  const byId = id => products.find(p => p.id === id);
  const category = id => categories.find(c => c.id === id);
  const state = { category: 'vse', query: '' };

  // Kontakty a údaje o firmě
  document.querySelectorAll('[data-company]').forEach(el => { el.textContent = company[el.dataset.company]; });
  document.querySelectorAll('[data-phone]').forEach(el => { el.innerHTML = tel(company.phone); });
  document.querySelectorAll('[data-email]').forEach(el => { el.innerHTML = mail(company.email); });
  document.querySelectorAll('[data-email-row]').forEach(el => { el.hidden = !company.email; });
  $('dph').textContent = vat.payer ? vat.textPayer : vat.textNonPayer;
  $('dph-pata').textContent = vat.payer ? 'Plátce DPH' : 'Neplátce DPH';
  $('vzorova').hidden = !config.sampleData;

  const priceHtml = p => vat.payer
    ? `<p><span class="price">${kc(p.price)}</span> <span class="text-[13px] text-muted">bez DPH</span><br><span class="text-[14px] text-muted">${kc(gross(p))} s DPH</span></p>`
    : `<p><span class="price">${kc(p.price)}</span></p>`;
  const stockHtml = p => `<p class="stock">${esc(p.availability || config.availability)}</p>`;
  const tagHtml = p => { const c = category(p.category); return `<span class="tag tag--${c.tag}">${esc(c.name)}</span>`; };

  // Katalog
  function renderFilters() {
    const all = [{ id: 'vse', name: 'Vše' }, ...categories];
    $('filtry').innerHTML = all.map(c => {
      const n = c.id === 'vse' ? products.length : products.filter(p => p.category === c.id).length;
      return `<button class="chip" type="button" data-category="${c.id}" aria-pressed="${c.id === state.category}">${esc(c.name)}<small>${n}</small></button>`;
    }).join('');
  }

  function renderProducts() {
    const words = plain(state.query).split(/\s+/).filter(Boolean);
    const list = products.filter(p => {
      if (state.category !== 'vse' && p.category !== state.category) return false;
      const text = plain([p.name, p.description, category(p.category).name, ...p.bullets, ...p.specs.flat()].join(' '));
      return words.every(w => text.includes(w));
    });
    const n = list.length;
    $('pocet').textContent = n === 0 ? '' : `${n} ${n === 1 ? 'produkt' : n < 5 ? 'produkty' : 'produktů'}${state.query ? ` pro „${state.query}“` : ''}`;
    $('produkty').innerHTML = list.map(p => `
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
      </li>`).join('') || `
      <li class="callout col-span-full">Hledání neodpovídá žádný produkt. <button class="chip ml-2" type="button" data-reset>Zobrazit celý katalog</button></li>`;
  }

  // Detail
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
        <div><h3 class="mb-2">Dodání a záruka</h3>${summary([
          ['Záruka pro firmy', '12 měsíců'],
          ['Dodání', 'Po celé ČR, 3–5 pracovních dnů od připsání platby'],
          ['Platba', 'Převodem na základě zálohové faktury'],
          ['Doklad', 'Daňový doklad ke každé objednávce'],
          ['Reklamace', 'E-mailem, stačí krátké video nebo fotografie'],
        ])}</div>
      </div>`, 'detail-title', 'Zavřít detail');
  }

  // Objednávka
  let current = null;
  const MAX = 999;
  const quantity = () => Math.min(MAX, Math.max(1, parseInt($('f-pocet').value, 10) || 1));

  function totals() {
    const q = quantity();
    $('soucet').innerHTML = (vat.payer ? `
      <div class="flex justify-between gap-4"><span>${q} × ${kc(current.price)}</span><span class="text-muted">bez DPH</span></div>
      <div class="flex flex-wrap items-baseline justify-between gap-x-4"><b class="font-display">Celkem bez DPH</b><span class="price">${kc(round(current.price * q))}</span></div>
      <div class="flex justify-between gap-4 text-muted"><span>Celkem s DPH</span><span>${kc(gross(current, q))}</span></div>` : `
      <div class="flex flex-wrap items-baseline justify-between gap-x-4"><b class="font-display">Celkem</b><span class="price">${kc(round(current.price * q))}</span></div>`);
  }

  function openOrder(p) {
    current = p;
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
              <input id="f-pocet" name="pocet" type="number" inputmode="numeric" min="1" max="${MAX}" value="1">
              <button type="button" data-step="1" aria-label="Přidat kus">+</button>
            </div>
          </div>
          <div class="mt-5 grid gap-2 border-0 border-t border-solid border-line pt-5 text-[15px]" id="soucet" aria-live="polite"></div>
        </div>
        <div class="p-5 md:p-8">
          <h2 id="objednavka-title" class="pr-12">Objednávka na IČO</h2>
          <p class="mt-2 text-[14px] text-muted">Pole označená * jsou povinná.</p>
          <div class="mt-5 grid gap-x-4 gap-y-3 sm:grid-cols-6">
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
          </div>
          <input class="trap" name="_gotcha" tabindex="-1" autocomplete="off" aria-hidden="true">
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
    totals();
  }

  const need = text => v => v ? '' : text;
  const rules = {
    ico: v => Shop.validIco(v) ? '' : 'Zadejte platné IČO (8 číslic).',
    dic: v => !v || /^CZ\d{8,10}$/i.test(v.replace(/\s/g, '')) ? '' : 'DIČ má tvar CZ a 8 až 10 číslic.',
    firma: need('Vyplňte název firmy nebo jméno podnikatele.'),
    osoba: v => /\S+\s+\S+/.test(v) ? '' : 'Vyplňte jméno a příjmení.',
    email: v => Shop.isEmail(v) ? '' : 'Zadejte platný e-mail.',
    telefon: v => Shop.isPhone(v) ? '' : 'Zadejte platné telefonní číslo.',
    adresa: need('Vyplňte ulici a číslo.'),
    psc: v => digits(v).length === 5 ? '' : 'PSČ má 5 číslic.',
    mesto: need('Vyplňte město.'),
    souhlas: v => v ? '' : 'Bez potvrzení nelze objednávku odeslat.',
  };

  async function submit(form) {
    $('chyba').textContent = '';
    if (!Shop.validate(form, rules)) return;
    if (form.elements._gotcha.value) return;
    const v = name => form.elements[name].value.trim();
    const q = quantity();
    const rows = [
      ['Číslo objednávky', Shop.reference('B2B')],
      ['Produkt', current.name],
      ['Počet kusů', String(q)],
      vat.payer ? ['Celkem bez DPH', kc(round(current.price * q))] : ['Celkem', kc(round(current.price * q))],
      vat.payer ? ['Celkem s DPH', kc(gross(current, q))] : ['', ''],
      ['IČO', digits(v('ico'))],
      ['DIČ', v('dic').replace(/\s/g, '').toUpperCase()],
      ['Firma', v('firma')],
      ['Kontaktní osoba', v('osoba')],
      ['E-mail', v('email')],
      ['Telefon', v('telefon')],
      ['Doručovací adresa', `${v('adresa')}, ${v('psc')} ${v('mesto')}`],
      ['Poznámka', v('poznamka')],
    ].filter(r => r[1]);
    const button = $('odeslat');
    button.disabled = true;
    button.textContent = 'Odesíláme…';
    try {
      const result = await Shop.send(config.form, {
        subject: `${rows[0][1]}: ${current.name}, ${q} ks`,
        email: v('email'),
        ...Object.fromEntries(rows),
        'ID produktu': current.id,
        'Potvrzení B2B podmínek': 'ano',
      });
      showRecap(rows, result, v('email'));
    } catch (err) {
      button.disabled = false;
      button.textContent = 'Odeslat závaznou objednávku';
      $('chyba').textContent = `Objednávku se nepodařilo odeslat. Zkuste to znovu, nebo nám zavolejte na ${company.phone}. Vyplněné údaje zůstaly zachované.`;
    }
  }

  function showRecap(rows, result, email) {
    const text = rows.map(r => r.join(': ')).join('\n');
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
    $('objednavka-title').focus();
  }

  // Události
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-category],[data-detail],[data-order],[data-reset],[data-step]');
    const quick = document.querySelector('.quick');
    if (quick.open && !e.target.closest('.quick')) quick.open = false;
    if (!t) return;
    if (t.dataset.category) {
      state.category = t.dataset.category;
      document.querySelectorAll('[data-category]').forEach(b => b.setAttribute('aria-pressed', String(b === t)));
      renderProducts();
    } else if (t.dataset.detail) openDetail(byId(t.dataset.detail));
    else if (t.dataset.order) openOrder(byId(t.dataset.order));
    else if (t.dataset.step) { $('f-pocet').value = Math.min(MAX, Math.max(1, quantity() + Number(t.dataset.step))); totals(); }
    else { state.category = 'vse'; state.query = $('q').value = ''; renderFilters(); renderProducts(); }
  });
  $('q').addEventListener('input', e => { state.query = e.target.value.trim(); renderProducts(); });
  $('hledani').addEventListener('submit', e => { e.preventDefault(); $('katalog').scrollIntoView(); });
  $('objednavka').addEventListener('submit', e => { e.preventDefault(); submit(e.target); });
  $('objednavka').addEventListener('input', e => { if (e.target.id === 'f-pocet') totals(); });
  $('objednavka').addEventListener('change', e => { if (e.target.id === 'f-pocet') { e.target.value = quantity(); totals(); } });

  renderFilters();
  renderProducts();
})();
