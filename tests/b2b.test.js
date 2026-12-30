/* Tests of b2b/app.js and of the data in b2b/products.js.
   Run from the root of the repository:  node --test tests/*.test.js

   Faked: the browser and the server that receives orders (see fake-page.js). The behaviour is
   tested on three products made up below, so a change of the real offer does not break it. */
'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ROOT, FakeElement, makePage, makeForm, reply, shownProducts, summaryRows, spaces } = require('./fake-page.js');

const PRODUCTS = [
  { id: 'stul', name: 'Nerezový stůl', category: 'gastro', price: 100, image: 'a.svg', bullets: ['Police'], description: 'Pevný', specs: [['Nosnost', '200 kg']] },
  { id: 'regal', name: 'Regál <velký>', category: 'sklad', price: 33.33, image: 'b.svg', bullets: ['Kovový'], description: 'Do skladu', specs: [['Nosnost', '500 kg']] },
  { id: 'vozik', name: 'Vozík', category: 'sklad', price: 200, priceVat: 199, availability: 'Na dotaz', image: 'c.svg', bullets: [], description: '', specs: [] },
];

/* The shop as it is right after loading. change(config) can adjust the settings before that. */
function openShop(change = () => {}) {
  const page = makePage();
  page.quick = new FakeElement();
  page.document.inside['.quick'] = page.quick;
  page.emailRow = new FakeElement();
  page.document.inside['[data-email-row]'] = [page.emailRow];
  page.run('shop/ui.js');
  page.run('b2b/products.js');
  page.get('products').splice(0, Infinity, ...structuredClone(PRODUCTS));
  change(page.get('config'));
  page.run('b2b/app.js');
  return page;
}
const search = (page, text) => page.byId('q').fire('input', { target: { value: text } });

/* Opens the order form, fills it in correctly except for the changes, and sends it. */
async function sendOrder(page, { quantity = '1', product = 'stul', ...changes } = {}) {
  await page.click({ order: product });
  page.byId('f-pocet').value = quantity;
  const form = makeForm({
    ico: '252 65 474', dic: 'cz 25265474', firma: 'A & B', osoba: 'Jan Novák', email: 'jan@firma.cz',
    telefon: '+420 608 131 130', adresa: 'Dlouhá 5', psc: '118 00', mesto: 'Praha', poznamka: '',
    souhlas: true, _gotcha: '', ...changes,
  });
  await page.byId('objednavka').fire('submit', { target: form });
  return form;
}

describe('1. Company details', () => {
  test('the row with the e-mail is hidden when there is none', () => {
    assert.equal(openShop().emailRow.hidden, false);
    assert.equal(openShop(config => { config.company.email = ''; }).emailRow.hidden, true);
  });

  test('the notice about sample products disappears with real data', () => {
    assert.equal(openShop(config => { config.sampleData = true; }).byId('vzorova').hidden, false);
    assert.equal(openShop(config => { config.sampleData = false; }).byId('vzorova').hidden, true);
  });

  test('the page says whether the seller pays VAT', () => {
    assert.equal(openShop(config => { config.vat.payer = true; }).byId('dph-pata').textContent, 'Plátce DPH');
    assert.equal(openShop(config => { config.vat.payer = false; }).byId('dph-pata').textContent, 'Neplátce DPH');
  });
});

describe('2. Catalogue', () => {
  test('buttons show how many products each category has', () => {
    const html = openShop().byId('filtry').innerHTML;

    assert.match(html, /data-category="vse" aria-pressed="true">Vše<small>3</);
    assert.match(html, /data-category="sklad" aria-pressed="false">.*?<small>2</);
    assert.match(html, /data-category="klima" aria-pressed="false">.*?<small>0</);
  });

  test('a category shows only its products', async () => {
    const page = openShop();

    await page.click({ category: 'sklad' });

    assert.deepEqual(shownProducts(page), ['regal', 'vozik']);
  });

  test('the chosen button is marked and the others are not', async () => {
    // The buttons only switch their state. Drawing them again would take the focus away.
    const page = openShop();
    const other = new FakeElement();
    const chosen = new FakeElement({ dataset: { category: 'sklad' } });
    chosen.closest = () => chosen;
    page.document.inside['[data-category]'] = [other, chosen];
    const drawn = page.byId('filtry').innerHTML;

    await page.document.fire('click', { target: chosen });

    assert.equal(chosen.attributes['aria-pressed'], 'true');
    assert.equal(other.attributes['aria-pressed'], 'false');
    assert.equal(page.byId('filtry').innerHTML, drawn);
  });

  test('search ignores accents, capitals and the order of words', async () => {
    const page = openShop();

    await search(page, 'STUL nerez');

    assert.deepEqual(shownProducts(page), ['stul']);
  });

  test('search finds parameters and category names, not only product names', async () => {
    const page = openShop();

    await search(page, '500 kg');
    assert.deepEqual(shownProducts(page), ['regal']);

    await search(page, 'manipulace');
    assert.deepEqual(shownProducts(page), ['regal', 'vozik']);
  });

  test('all the words must match', async () => {
    const page = openShop();

    await search(page, 'nerezový regál');

    assert.deepEqual(shownProducts(page), []);
  });

  test('search and category work together', async () => {
    const page = openShop();
    await page.click({ category: 'gastro' });

    await search(page, 'nosnost');

    assert.deepEqual(shownProducts(page), ['stul']);
  });

  test('the count is in correct Czech', async () => {
    // Limits of the Czech plural: 1 produkt, 2 to 4 produkty, 5 and more produktů.
    const counts = { 1: '1 produkt', 2: '2 produkty', 4: '4 produkty', 5: '5 produktů' };
    for (const [count, text] of Object.entries(counts)) {
      const page = openShop();
      page.get('products').splice(0, Infinity, ...Array.from({ length: count }, () => PRODUCTS[0]));

      await search(page, '');

      assert.equal(page.byId('pocet').textContent, text);
    }
  });

  test('when nothing is found, the whole catalogue is one click away', async () => {
    const page = openShop();
    await page.click({ category: 'gastro' });
    page.byId('q').value = 'xyz';
    await search(page, 'xyz');
    assert.match(page.byId('produkty').innerHTML, /neodpovídá žádný produkt.*data-reset/);
    assert.equal(page.byId('pocet').textContent, '');
    page.byId('filtry').innerHTML = '';   // so that only newly drawn buttons can pass below

    await page.click({ reset: '' });

    assert.deepEqual(shownProducts(page), ['stul', 'regal', 'vozik']);
    assert.equal(page.byId('q').value, '');
    assert.match(page.byId('filtry').innerHTML, /data-category="vse" aria-pressed="true"/);
  });

  test('a VAT payer shows both prices, others only one', () => {
    const both = spaces(openShop().byId('produkty').innerHTML);
    const one = spaces(openShop(config => { config.vat.payer = false; }).byId('produkty').innerHTML);

    assert.match(both, /100 Kč<\/span>.*bez DPH.*121 Kč s DPH/);
    assert.match(one, /100 Kč/);
    assert.doesNotMatch(one, /DPH/);
  });

  test('own price with VAT and own availability win over the general ones', () => {
    const html = spaces(openShop().byId('produkty').innerHTML);

    assert.match(html, /199 Kč s DPH/);
    assert.match(html, /<p class="stock">Na dotaz</);
  });

  test('HTML in a product name is shown as text', () => {
    const html = openShop().byId('produkty').innerHTML;

    assert.match(html, /Regál &lt;velký&gt;/);
    assert.doesNotMatch(html, /<velký>/);
  });
});

describe('3. Product detail', () => {
  test('a click on a product opens its detail with parameters and terms', async () => {
    const page = openShop();

    await page.click({ detail: 'stul' });

    const rows = summaryRows(page.byId('detail').innerHTML);
    assert.equal(page.byId('detail').open, true);
    assert.equal(rows.Nosnost, '200 kg');
    assert.equal(rows['Záruka pro firmy'], '12 měsíců');
  });
});

describe('4. Order form', () => {
  test('ordering from the detail closes the detail', async () => {
    const page = openShop();
    await page.click({ detail: 'stul' });

    await page.click({ order: 'stul' });

    assert.equal(page.byId('detail').open, false);
    assert.equal(page.byId('objednavka').open, true);
  });

  test('quantity always stays between 1 and 999', async () => {
    const page = openShop();
    await page.click({ order: 'stul' });
    const input = page.byId('f-pocet');
    const corrected = { '': 1, '0': 1, '-3': 1, '1': 1, '7': 7, '999': 999, '1000': 999 };

    for (const [typed, expected] of Object.entries(corrected)) {
      input.value = typed;
      await page.byId('objednavka').fire('change', { target: input });
      assert.equal(input.value, expected, `typed "${typed}"`);
    }
  });

  test('buttons − and + stop at the limits', async () => {
    const page = openShop();
    await page.click({ order: 'stul' });
    const input = page.byId('f-pocet');

    input.value = '1';
    await page.click({ step: '-1' });
    assert.equal(input.value, 1);

    input.value = '998';
    await page.click({ step: '1' });
    await page.click({ step: '1' });
    assert.equal(input.value, 999);
  });

  test('the typed number is not rewritten while typing, only the total is', async () => {
    // Correcting an empty field at once would make it impossible to delete "1" and write "25".
    const page = openShop();
    await page.click({ order: 'stul' });
    const input = page.byId('f-pocet');
    input.value = '';

    await page.byId('objednavka').fire('input', { target: input });

    assert.equal(input.value, '');
    assert.match(page.byId('soucet').innerHTML, /1 × /);
  });

  test('the total with VAT is a multiple of the price of one piece', async () => {
    // 33.33 with 21 % is 40.3293, so 40.33 for one piece and 403.30 for ten, which is what the
    // customer counts from the catalogue. Adding VAT only to the total would give 403.29.
    const page = openShop();
    await page.click({ order: 'regal' });
    page.byId('f-pocet').value = '10';

    await page.byId('objednavka').fire('input', { target: page.byId('f-pocet') });

    const total = spaces(page.byId('soucet').innerHTML);
    assert.match(total, /333,30 Kč/);
    assert.match(total, /403,30 Kč/);
  });
});

describe('5. Send the order', () => {
  test('each wrong field has its own message and nothing is sent', async () => {
    const page = openShop(config => { config.form.endpoint = 'https://form.test'; });

    const form = await sendOrder(page, {
      ico: '12345678', dic: 'SK123', firma: '', osoba: 'Jan', email: 'jan@', telefon: '12', adresa: '', psc: '1180', mesto: '', souhlas: false,
    });

    assert.deepEqual(Object.keys(form.errors()), ['ico', 'dic', 'firma', 'osoba', 'email', 'telefon', 'adresa', 'psc', 'mesto', 'souhlas']);
    assert.equal(page.requests.length, 0);
  });

  test('VAT number is optional and may have 8 to 10 digits', async () => {
    for (const [dic, wrong] of [['', false], ['CZ12345678', false], ['CZ1234567890', false], ['CZ1234567', true], ['CZ12345678901', true]]) {
      const form = await sendOrder(openShop(), { dic });

      assert.equal('dic' in form.errors(), wrong, dic);
    }
  });

  test('a robot that fills in the hidden field sends nothing and learns nothing', async () => {
    const page = openShop(config => { config.form.endpoint = 'https://form.test'; });

    const form = await sendOrder(page, { _gotcha: 'spam' });

    assert.equal(page.requests.length, 0);
    assert.deepEqual(form.errors(), {});
    assert.equal(page.byId('chyba').textContent, '');
  });

  test('the order contains everything needed for an invoice', async () => {
    const page = openShop(config => { config.form.endpoint = 'https://form.test'; });
    page.replies.push(reply(200, { success: true }));

    await sendOrder(page, { quantity: '3', poznamka: 'Zvonit' });

    const { subject, 'Číslo objednávky': number, ...data } = page.requests[0].data;
    assert.match(number, /^B2B-\d{8}-\d{4}$/);
    assert.equal(subject, `${number}: Nerezový stůl, 3 ks`);
    assert.deepEqual(Object.fromEntries(Object.entries(data).map(([name, value]) => [name, spaces(value)])), {
      email: 'jan@firma.cz', Produkt: 'Nerezový stůl', 'Počet kusů': '3', 'Celkem bez DPH': '300 Kč', 'Celkem s DPH': '363 Kč',
      IČO: '25265474', DIČ: 'CZ25265474', Firma: 'A & B', 'Kontaktní osoba': 'Jan Novák', 'E-mail': 'jan@firma.cz',
      Telefon: '+420 608 131 130', 'Doručovací adresa': 'Dlouhá 5, 118 00 Praha', Poznámka: 'Zvonit',
      'ID produktu': 'stul', 'Potvrzení B2B podmínek': 'ano',
    });
  });

  test('fields left empty are not in the order', async () => {
    const page = openShop(config => { config.form.endpoint = 'https://form.test'; });
    page.replies.push(reply(200, { success: true }));

    await sendOrder(page, { dic: '', poznamka: '' });

    assert.equal('DIČ' in page.requests[0].data, false);
    assert.equal('Poznámka' in page.requests[0].data, false);
  });

  test('a seller who does not pay VAT has only one total', async () => {
    const page = openShop(config => { config.vat.payer = false; });

    await sendOrder(page, { quantity: '2' });

    const rows = summaryRows(page.byId('objednavka').innerHTML);
    assert.equal(spaces(rows.Celkem), '200 Kč');
    assert.equal('Celkem s DPH' in rows, false);
  });

  test('after sending the customer sees that the order was received', async () => {
    const page = openShop(config => { config.form.endpoint = 'https://form.test'; });
    page.replies.push(reply(200, { success: true }));

    await sendOrder(page);

    assert.match(page.byId('objednavka').innerHTML, /Objednávku jsme přijali/);
    assert.doesNotMatch(page.byId('objednavka').innerHTML, /nebyla odeslána/);
    assert.equal(page.byId('objednavka-title').focused, true);
  });

  test('without an address for orders the customer is told that nothing was sent', async () => {
    // Otherwise the customer would wait for an invoice that nobody is preparing.
    const page = openShop(config => { config.form.endpoint = ''; });

    await sendOrder(page);

    assert.match(page.byId('objednavka').innerHTML, /Objednávka zatím nebyla odeslána/);
    assert.doesNotMatch(page.byId('objednavka').innerHTML, /jsme přijali/);
  });

  test('when sending fails, the form stays and can be sent again', async () => {
    const page = openShop(config => { config.form.endpoint = 'https://form.test'; });
    page.replies.push(new Error('offline'));

    await sendOrder(page);

    assert.match(page.byId('objednavka').innerHTML, /id="formular"/);
    assert.match(page.byId('chyba').textContent, /nepodařilo odeslat.*\+420 608 131 130/);
    assert.equal(page.byId('odeslat').disabled, false);
  });
});

describe('6. Events', () => {
  test('the opened contact closes after a click elsewhere', async () => {
    const page = openShop();
    page.quick.open = true;

    await page.document.fire('click', { target: new FakeElement() });

    assert.equal(page.quick.open, false);
  });

  test('the opened contact stays after a click inside, e.g. to copy the number', async () => {
    const page = openShop();
    page.quick.open = true;

    await page.document.fire('click', { target: new FakeElement({ inside: { '.quick': page.quick } }) });

    assert.equal(page.quick.open, true);
  });
});

describe('Data in products.js', () => {
  const page = makePage();
  page.run('b2b/products.js');
  const products = page.get('products');

  test('every product has all that the page shows', () => {
    // One missing item stops the whole catalogue, not just its own card.
    const categories = page.get('categories').map(category => category.id);
    for (const product of products) {
      assert.ok(product.name && product.description, product.id);
      assert.ok(product.price > 0, product.id);
      assert.ok(categories.includes(product.category), `${product.id}: category ${product.category}`);
      assert.ok(product.bullets.length > 0, product.id);
      assert.ok(product.specs.every(row => row.length === 2), product.id);
    }
  });

  test('no id is used twice', () => {
    // The second product would open the detail of the first one.
    assert.equal(new Set(products.map(product => product.id)).size, products.length);
  });

  test('every picture exists', () => {
    for (const { id, image } of products) {
      if (!image.startsWith('http')) assert.ok(fs.existsSync(path.join(ROOT, 'b2b', image)), `${id}: ${image}`);
    }
  });
});
