/* Tests of liberlife/app.js and of the data in liberlife/data.js.
   Run from the root of the repository:  node --test tests/*.test.js

   Faked: the browser and the server that receives inquiries (see fake-page.js). Texts,
   sellers and prices that a test depends on are set in the test, not taken from the offer. */
'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, FakeElement, makePage, makeForm, reply, shownProducts, summaryRows, spaces } = require('./fake-page.js');

const inThreeLanguages = text => ({ cz: `${text} cz`, hr: `${text} hr`, rs: `${text} rs` });
const makeProduct = (id, category, price) => ({
  id, category, price, image: 'a.svg', name: inThreeLanguages(id), description: inThreeLanguages('popis'),
  bullets: { cz: ['b cz'], hr: ['b hr'], rs: ['b rs'] }, specs: { cz: [['Tlak', '2']], hr: [['Radni tlak', '2']], rs: [['Pritisak', '2']] },
});
const PRODUCTS = [makeProduct('komora', 'hbot', { CZK: 25000, EUR: 1000 }), makeProduct('sauna', 'cold', { CZK: 50000, EUR: 2000 })];

/* The shop as it is right after loading. options are those of makePage; change(page) can
   adjust the data before the start. */
function openShop(options = {}, change = () => {}) {
  const page = makePage(options);
  page.focusedFilter = new FakeElement();
  for (const id of ['all', 'hbot', 'red', 'cold', 'extra']) page.document.inside[`[data-category="${id}"]`] = page.focusedFilter;
  page.run('shop/ui.js');
  page.run('liberlife/data.js');
  page.get('products').splice(0, Infinity, ...structuredClone(PRODUCTS));
  page.get('config').rsdPerEur = 117.2;
  change(page);
  page.run('liberlife/app.js');
  page.lang = () => page.document.documentElement.lang;
  return page;
}
const inCountry = (code, change) => openShop({ search: '?zeme=' + code }, change);
const withEndpoint = page => { page.get('config').form.endpoint = 'https://form.test'; };

/* Opens the inquiry form, fills it in correctly except for the changes, and sends it. */
async function sendInquiry(page, changes = {}) {
  await page.click({ order: 'komora' });
  const form = makeForm({
    typ: 'person', firma: '', idfirmy: '', jmeno: 'Ana Horvat', mesto: 'Osijek', email: 'ana@firma.hr',
    telefon: '+385 31 123 456', doprava: 'air', poznamka: '', _gotcha: '', ...changes,
  });
  // The browser shows the company fields only to companies.
  if (form.elements.typ.value === 'person') {
    for (const name of ['firma', 'idfirmy']) form.elements[name].inside['[hidden]'] = new FakeElement();
  }
  await page.byId('poptavka').fire('submit', { target: form });
  return form;
}

describe('1. Country', () => {
  test('a link to a country wins over the last choice', () => {
    // Somebody who sends the link ?zeme=hr wants the other person to see the same page.
    const page = openShop({ search: '?zeme=hr', storage: { 'liberlife-country': 'rs' } });

    assert.equal(page.lang(), 'hr');
  });

  test('the last choice wins over the time zone', () => {
    assert.equal(openShop({ timeZone: 'Europe/Zagreb', storage: { 'liberlife-country': 'cz' } }).lang(), 'cs');
  });

  test('a new visitor gets the country of the time zone, others Czechia', () => {
    assert.equal(openShop({ timeZone: 'Europe/Zagreb' }).lang(), 'hr');
    assert.equal(openShop({ timeZone: 'Europe/Belgrade' }).lang(), 'sr-Latn');
    assert.equal(openShop({ timeZone: 'Asia/Tokyo' }).lang(), 'cs');
  });

  test('nonsense in the address or in the storage is ignored', () => {
    // "toString" exists in every object, so a careless check would take it for a country.
    assert.equal(openShop({ search: '?zeme=toString', storage: { 'liberlife-country': 'xx' } }).lang(), 'cs');
  });

  test('the page works in a browser that blocks storage', async () => {
    const page = openShop({ storage: null });

    await page.click({ country: 'hr' });

    assert.equal(page.lang(), 'hr');
  });

  test('switching the country changes the language, currency and seller, and is remembered', async () => {
    const storage = {};
    const page = openShop({ storage });

    await page.click({ country: 'hr' });

    assert.equal(page.lang(), 'hr');
    assert.match(page.byId('produkty').innerHTML, /komora hr/);
    assert.match(spaces(page.byId('produkty').innerHTML), /1\.000 €/);
    assert.match(page.byId('prodavajici').innerHTML, /OIB: /);
    assert.equal(storage['liberlife-country'], 'hr');
  });

  test('the country in the address follows the switch', async () => {
    // Otherwise reloading the page would return the previous country.
    const page = openShop({ search: '?zeme=hr&a=1' });

    await page.click({ country: 'rs' });

    assert.equal(page.address, 'https://fasto.ll.land/shop/?zeme=rs&a=1');
  });

  test('an address without the country stays as it is', async () => {
    const page = openShop();

    await page.click({ country: 'rs' });

    assert.equal(page.address, undefined);
  });
});

describe('2. Texts of the page', () => {
  test('marked places get the text of the language', () => {
    const place = new FakeElement({ dataset: { t: 'navCatalog' } });

    openShop({}, page => {
      page.document.inside['[data-t]'] = [place];
      page.get('translations').cz.navCatalog = 'Náš katalog';
    });

    assert.equal(place.textContent, 'Náš katalog');
  });

  test('only the first question is open', () => {
    const html = openShop().byId('otazky').innerHTML;

    assert.equal(html.match(/<details[^>]* open>/g).length, 1);
    assert.match(html, /^<details class="faq__item" open>/);
  });

  test('phone and e-mail of the seller are left out when they are not known', () => {
    const seller = change => inCountry('rs', page => Object.assign(page.get('countries').rs.seller, change)).byId('prodavajici').innerHTML;

    assert.doesNotMatch(seller({ phone: '', email: '' }), /Telefon|E-mail/);
    assert.match(seller({ phone: '+381 11 123', email: '' }), /Telefon: <a href="tel:\+38111123">/);
    assert.match(seller({ phone: '', email: 'a@b.rs' }), /E-mail: <a href="mailto:a@b.rs">/);
  });

  test('the shop of a seller is shown where there is one', () => {
    const page = inCountry('hr', page => { page.get('countries').hr.seller.store = 'Prodavaonica: Batina'; });

    assert.match(page.byId('prodavajici').innerHTML, /<br>Prodavaonica: Batina<br>OIB/);
  });

  test('the notice about sample products disappears with real data', () => {
    assert.equal(openShop({}, page => { page.get('config').sampleData = true; }).byId('vzorova').hidden, false);
    assert.equal(openShop({}, page => { page.get('config').sampleData = false; }).byId('vzorova').hidden, true);
  });
});

describe('3. Catalogue', () => {
  test('a category shows only its products and keeps the focus on its button', async () => {
    // The buttons are drawn again, so without returning the focus a keyboard user would start over.
    const page = openShop();

    await page.click({ category: 'cold' });

    assert.deepEqual(shownProducts(page), ['sauna']);
    assert.match(page.byId('filtry').innerHTML, /data-category="cold" aria-pressed="true"/);
    assert.equal(page.focusedFilter.focused, true);
  });

  test('switching the country keeps the chosen category', async () => {
    const page = openShop();
    await page.click({ category: 'cold' });

    await page.click({ country: 'hr' });

    assert.deepEqual(shownProducts(page), ['sauna']);
  });

  test('only Serbia shows an approximate price in dinars, rounded to hundreds', () => {
    // 1000 EUR × 117.2 = 117 200; for 1003 EUR it is 117 551.6, shown as 117 600.
    const serbia = inCountry('rs', page => { page.get('products')[1].price.EUR = 1003; });

    const html = spaces(serbia.byId('produkty').innerHTML);
    assert.match(html, /≈ 117\.200 RSD/);
    assert.match(html, /≈ 117\.600 RSD/);
    for (const code of ['cz', 'hr']) assert.doesNotMatch(inCountry(code).byId('produkty').innerHTML, /RSD/);
  });
});

describe('4. Product detail', () => {
  test('the detail is in the language of the country', async () => {
    const page = inCountry('hr');

    await page.click({ detail: 'komora' });

    const html = page.byId('detail').innerHTML;
    assert.equal(page.byId('detail').open, true);
    assert.match(html, /popis hr/);
    assert.equal(summaryRows(html)['Radni tlak'], '2');
  });

  test('the detail says that it is not a medical device', async () => {
    // Whoever decides from the detail may never see the same sentence in the footer.
    const page = openShop({}, page => { page.get('translations').cz.disclaimer = 'Není zdravotnický prostředek'; });

    await page.click({ detail: 'komora' });

    assert.match(page.byId('detail').innerHTML, /Není zdravotnický prostředek/);
  });
});

describe('5. Inquiry form', () => {
  test('ordering from the detail closes the detail', async () => {
    const page = openShop();
    await page.click({ detail: 'komora' });

    await page.click({ order: 'komora' });

    assert.equal(page.byId('detail').open, false);
    assert.equal(page.byId('poptavka').open, true);
  });

  test('company fields are shown only to companies', async () => {
    const page = openShop();
    await page.click({ order: 'komora' });
    const choose = value => page.byId('poptavka').fire('change', { target: { name: 'typ', value } });

    await choose('business');
    assert.equal(page.byId('firemni').hidden, false);

    await choose('person');
    assert.equal(page.byId('firemni').hidden, true);
  });

  test('changing the transport does not touch the company fields', async () => {
    const page = openShop();
    await page.click({ order: 'komora' });
    page.byId('firemni').hidden = false;

    await page.byId('poptavka').fire('change', { target: { name: 'doprava', value: 'sea' } });

    assert.equal(page.byId('firemni').hidden, false);
  });
});

describe('6. Send the inquiry', () => {
  test('wrong fields have messages and nothing is sent', async () => {
    const page = openShop({}, withEndpoint);

    const form = await sendInquiry(page, { jmeno: 'Ana', mesto: '', email: 'ana', telefon: '1' });

    assert.deepEqual(Object.keys(form.errors()), ['jmeno', 'mesto', 'email', 'telefon']);
    assert.equal(page.requests.length, 0);
  });

  test('a company number is checked by the rules of its country', async () => {
    // Czechia by the check digit, the others by the number of digits.
    const cases = [
      ['cz', '252 65 474', true], ['cz', '25265475', false], ['cz', '05012307694', false],
      ['hr', '05012307694', true], ['hr', '0501230769', false],
      ['rs', '111215384', true], ['rs', '1112153840', false],
    ];
    for (const [code, idfirmy, valid] of cases) {
      const form = await sendInquiry(inCountry(code), { typ: 'business', firma: 'A', idfirmy });

      assert.equal('idfirmy' in form.errors(), !valid, `${code} ${idfirmy}`);
    }
  });

  test('a robot that fills in the hidden field sends nothing', async () => {
    const page = openShop({}, withEndpoint);

    await sendInquiry(page, { _gotcha: 'spam' });

    assert.equal(page.requests.length, 0);
  });

  test('the inquiry has the seller and the names in the language of the country', async () => {
    const page = inCountry('hr', page => { withEndpoint(page); page.get('countries').hr.seller.name = 'Prodavatelj d.o.o.'; });
    page.replies.push(reply(200, { success: true }));

    await sendInquiry(page, { typ: 'business', firma: 'Wellness d.o.o.', idfirmy: '050 123 07694', doprava: 'sea' });

    const { data } = page.requests[0];
    assert.match(data['Broj upita'], /^LL-HR-\d{8}-\d{4}$/);
    // The subject has the Czech name for every country.
    assert.equal(data.subject, `${data['Broj upita']}: komora cz`);
    assert.equal(data.country, 'HR');
    assert.equal(data.productId, 'komora');
    assert.equal(data.Prodavatelj, 'Prodavatelj d.o.o.');
    assert.equal(data.Proizvod, 'komora hr');
    assert.equal(spaces(data['Okvirna cijena']), '1.000 €');
    assert.equal(data['Naziv tvrtke'], 'Wellness d.o.o.');
    assert.equal(data.OIB, '05012307694');
    assert.equal(data['Željeni prijevoz'], 'Brodom');
  });

  test('company data of somebody who changed to a private person are not sent', async () => {
    // The fields are only hidden and still hold what was typed into them.
    const page = inCountry('hr', withEndpoint);
    page.replies.push(reply(200, {}));

    await sendInquiry(page, { typ: 'person', firma: 'Zapomenutá firma', idfirmy: '123' });

    const { data } = page.requests[0];
    assert.equal('Naziv tvrtke' in data, false);
    assert.equal('OIB' in data, false);
  });

  test('without an address for inquiries the customer is told that nothing was sent', async () => {
    const page = openShop({}, page => { page.get('config').form.endpoint = ''; });

    await sendInquiry(page);

    const { demoText, sentTitle } = page.get('translations').cz;
    assert.ok(page.byId('poptavka').innerHTML.includes(demoText));
    assert.ok(!page.byId('poptavka').innerHTML.includes(sentTitle));
  });

  test('calling is offered only where the seller has a phone', async () => {
    for (const [phone, offered] of [['+381 11 123', true], ['', false]]) {
      const page = inCountry('rs', page => { page.get('countries').rs.seller.phone = phone; });

      await sendInquiry(page);

      assert.equal(page.byId('poptavka').innerHTML.includes(page.get('translations').rs.demoCall), offered);
    }
  });

  test('after sending the customer sees that the inquiry was received', async () => {
    const page = openShop({}, withEndpoint);
    page.replies.push(reply(200, { success: true }));

    await sendInquiry(page);

    assert.ok(page.byId('poptavka').innerHTML.includes(page.get('translations').cz.sentTitle));
  });

  test('when sending fails, the form stays and can be sent again', async () => {
    const page = openShop({}, withEndpoint);
    page.replies.push(reply(500, {}));

    await sendInquiry(page);

    assert.match(page.byId('poptavka').innerHTML, /id="formular"/);
    assert.equal(page.byId('chyba').textContent, page.get('translations').cz.errSend);
    assert.equal(page.byId('odeslat').disabled, false);
  });
});

describe('Data in data.js', () => {
  const page = makePage();
  page.run('liberlife/data.js');
  const codes = Object.keys(page.get('countries'));
  const translations = page.get('translations');

  test('every product has texts for all countries and both prices', () => {
    // One missing translation stops the catalogue of that country.
    const categories = page.get('categories').map(category => category.id);
    for (const product of page.get('products')) {
      assert.ok(categories.includes(product.category), product.id);
      assert.ok(product.price.CZK > 0 && product.price.EUR > 0, product.id);
      for (const code of codes) {
        assert.ok(product.name[code] && product.description[code], `${product.id} ${code}`);
        assert.ok(product.bullets[code].length && product.specs[code].length, `${product.id} ${code}`);
      }
    }
  });

  test('all languages have the same texts', () => {
    for (const code of codes) assert.deepEqual(Object.keys(translations[code]).sort(), Object.keys(translations.cz).sort(), code);
  });

  test('every text the page asks for exists', () => {
    const html = fs.readFileSync(path.join(ROOT, 'liberlife/index.html'), 'utf8');

    for (const [, name] of html.matchAll(/data-t="(\w+)"/g)) assert.equal(typeof translations.cz[name], 'string', name);
  });

  test('the count is grammatically correct in every language', () => {
    // Each language has its own rules, and 11 to 14 are exceptions in Croatian and Serbian.
    const expected = {
      cz: { 1: '1 produkt', 2: '2 produkty', 4: '4 produkty', 5: '5 produktů' },
      hr: { 1: '1 proizvod', 2: '2 proizvoda', 5: '5 proizvoda', 11: '11 proizvoda', 21: '21 proizvod' },
      rs: { 1: '1 proizvod', 2: '2 proizvoda', 5: '5 proizvoda', 11: '11 proizvoda', 21: '21 proizvod' },
    };
    for (const [code, counts] of Object.entries(expected)) {
      for (const [n, text] of Object.entries(counts)) assert.equal(translations[code].count(Number(n)), text, code);
    }
  });

  test('every picture and flag exists', () => {
    for (const { id, image } of page.get('products')) {
      if (!image.startsWith('http')) assert.ok(fs.existsSync(path.join(ROOT, 'liberlife', image)), `${id}: ${image}`);
    }
    for (const { flag } of Object.values(page.get('countries'))) assert.ok(fs.existsSync(path.join(ROOT, `assets/flags/${flag}.svg`)), flag);
  });
});
