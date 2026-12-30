/* Tests of shop/ui.js: helpers shared by both shops.
   Run from the root of the repository:  node --test tests/*.test.js
   Faked: the browser and the server that receives orders (see fake-page.js). */
'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { FakeElement, makePage, makeForm, reply, spaces } = require('./fake-page.js');

function loadShop() {
  const page = makePage();
  page.run('shop/ui.js');
  return { page, Shop: page.context.Shop };
}
const { Shop } = loadShop();

describe('Texts and prices', () => {
  test('HTML in a text is shown, not run', () => {
    // Company names contain "&", and nobody may slip a tag into the page through a form.
    assert.equal(Shop.esc(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });

  test('a missing text is empty, but zero stays', () => {
    assert.equal(Shop.esc(undefined), '');
    assert.equal(Shop.esc(null), '');
    assert.equal(Shop.esc(0), '0');
  });

  test('only digits are left of a number written with spaces', () => {
    assert.equal(Shop.digits('252 65 474'), '25265474');
    assert.equal(Shop.digits(undefined), '');
  });

  test('accents and capitals do not matter when searching', () => {
    // People often type without accents. "đ" does not split into d + accent like the others.
    assert.equal(Shop.plain('Nerezový STŮL đuro'), 'nerezovy stul duro');
  });

  test('a number stays on one line with its unit', () => {
    assert.equal(Shop.nb('45 kg / 24 h'), '45\u00a0kg / 24\u00a0h');
    assert.equal(Shop.nb('2 500 kg'), '2\u00a0500\u00a0kg');
  });

  test('an ordinary word after a number may go to the next line', () => {
    // Gluing whole sentences together would make a name overflow the card.
    assert.equal(Shop.nb('180 centimetrů'), '180 centimetrů');
  });

  test('whole prices have no decimals, others have two', () => {
    assert.equal(spaces(Shop.money(5490, 'CZK', 'cs-CZ')), '5 490 Kč');
    assert.equal(spaces(Shop.money(6642.9, 'CZK', 'cs-CZ')), '6 642,90 Kč');
  });

  test('rows without a value are left out of the summary', () => {
    const html = Shop.summary([['Firma', 'A & B'], ['DIČ', '']]);

    assert.equal(html, '<table class="specs"><tbody><tr><th scope="row">Firma</th><td>A &amp; B</td></tr></tbody></table>');
  });
});

describe('Contacts', () => {
  test('a real contact is a link', () => {
    assert.equal(Shop.tel('+420 608 131 130'), '<a href="tel:+420608131130">+420 608 131 130</a>');
    assert.equal(Shop.mail('a@b.cz'), '<a href="mailto:a@b.cz">a@b.cz</a>');
  });

  test('a contact that is not known yet is not a link', () => {
    // A link to "[telefon]" would open the phone app with nonsense.
    assert.equal(Shop.tel('[telefon]'), '[telefon]');
    assert.equal(Shop.mail(' [e-mail]'), ' [e-mail]');
    assert.equal(Shop.tel(''), '');
  });
});

describe('Dialogs', () => {
  test('a dialog opens at the top with its content and a close button', () => {
    const dialog = new FakeElement({ scrollTop: 300 });

    Shop.openDialog(dialog, '<h2 id="t">Detail</h2>', 't', 'Zavřít "vše"');

    assert.equal(dialog.open, true);
    assert.equal(dialog.scrollTop, 0);
    assert.equal(dialog.attributes['aria-labelledby'], 't');
    assert.match(dialog.innerHTML, /data-close aria-label="Zavřít &quot;vše&quot;".*<h2 id="t">Detail<\/h2>/);
  });

  test('an open dialog only changes its content', () => {
    // The browser throws an error when an open dialog is opened again.
    const dialog = new FakeElement({ open: true, showModal() { throw new Error('already open'); } });

    Shop.openDialog(dialog, 'Rekapitulace', 't', 'Zavřít');

    assert.match(dialog.innerHTML, /Rekapitulace/);
  });

  test('the close button closes the dialog it is in', async () => {
    const { page } = loadShop();
    const dialog = new FakeElement({ open: true });
    const cross = new FakeElement({ inside: { '[data-close]': true, dialog } });

    await page.document.fire('click', { target: cross });

    assert.equal(dialog.open, false);
  });

  test('a click next to the detail closes it, next to a form does not', async () => {
    // Somebody halfway through a form must not lose it by one wrong click.
    const { page } = loadShop();
    const detail = new FakeElement({ id: 'detail', open: true });
    const order = new FakeElement({ id: 'objednavka', open: true });

    await page.document.fire('click', { target: detail });
    await page.document.fire('click', { target: order });

    assert.equal(detail.open, false);
    assert.equal(order.open, true);
  });
});

describe('Forms', () => {
  test('a field has its label, hint and place for an error joined by ids', () => {
    // Screen readers find the hint and the error only through these ids.
    const html = Shop.field({ name: 'ico', label: 'IČO', required: true, hint: 'Osm číslic', inputmode: 'numeric' });

    assert.match(html, /<label for="f-ico">IČO <span aria-hidden="true">\*<\/span>/);
    assert.match(html, /<input id="f-ico" name="ico" aria-describedby="f-ico-hint f-ico-err" required type="text" inputmode="numeric">/);
    assert.match(html, /id="f-ico-hint">Osm číslic</);
    assert.match(html, /id="f-ico-err"></);
  });

  test('an optional field is not marked and a long one is a text area', () => {
    const html = Shop.field({ name: 'poznamka', label: 'Poznámka', type: 'textarea' });

    assert.match(html, /<textarea [^>]*name="poznamka"/);
    assert.doesNotMatch(html, /required|\*/);
  });

  test('all errors are shown at once and the first wrong field gets the focus', () => {
    // Otherwise the visitor would discover the mistakes one by one.
    const form = makeForm({ a: 'ok', b: '', c: '' });
    const need = value => (value ? '' : 'Chybí');

    const valid = Shop.validate(form, { a: need, b: need, c: need });

    assert.equal(valid, false);
    assert.deepEqual(form.errors(), { b: 'Chybí', c: 'Chybí' });
    assert.equal(form.elements.b.focused, true);
    assert.equal(form.elements.c.focused, false);
    assert.equal(form.elements.b.attributes['aria-invalid'], 'true');
    assert.equal(form.elements.a.attributes['aria-invalid'], 'false');
  });

  test('an old error disappears after the mistake is corrected', () => {
    const form = makeForm({ a: '' });
    const rules = { a: value => (value ? '' : 'Chybí') };
    Shop.validate(form, rules);
    form.elements.a.value = 'doplněno';

    assert.equal(Shop.validate(form, rules), true);
    assert.deepEqual(form.errors(), {});
  });

  test('hidden fields are not checked', () => {
    // A private person cannot see the company fields, so could never correct an error in them.
    const form = makeForm({ firma: '' });
    form.elements.firma.inside['[hidden]'] = new FakeElement();

    assert.equal(Shop.validate(form, { firma: () => 'Chybí', neexistuje: () => 'Chybí' }), true);
  });

  test('a rule gets text without outer spaces, or the state of a checkbox', () => {
    const seen = [];
    const form = makeForm({ text: '  x ', souhlas: true });
    const remember = value => { seen.push(value); return ''; };

    Shop.validate(form, { text: remember, souhlas: remember });

    assert.deepEqual(seen, ['x', true]);
  });

  test('company numbers with a correct check digit are accepted', () => {
    // FASTO, then numbers whose remainder is 0 and 1: the two exceptions of the calculation.
    for (const ico of ['25265474', '252 65 474', '00000001', '00000060']) assert.equal(Shop.validIco(ico), true, ico);
  });

  test('company numbers with a typing error are refused', () => {
    for (const ico of ['25265475', '25625474', '2526547', '252654740', '', 'abc']) assert.equal(Shop.validIco(ico), false, ico);
  });

  test('e-mail needs a name, a domain and an ending', () => {
    assert.equal(Shop.isEmail('jan.novak+x@firma.co.uk'), true);
    for (const email of ['', 'jan', 'jan@firma', 'jan@firma.c', '@firma.cz', 'jan novak@firma.cz', 'a@b@c.cz']) assert.equal(Shop.isEmail(email), false, email);
  });

  test('phone has 8 to 15 digits and no letters', () => {
    for (const phone of ['+420 608 131 130', '(031) 123-456/7', '12345678', '123456789012345']) assert.equal(Shop.isPhone(phone), true, phone);
    for (const phone of ['', '1234567', '1234567890123456', '608 131 130 domů']) assert.equal(Shop.isPhone(phone), false, phone);
  });
});

describe('Sending', () => {
  test('order number has the prefix, the date and four digits', () => {
    // January and a one-digit day: both must be padded, or the length of the number would change.
    const { page } = loadShop();
    page.get(`Date = class extends Date { constructor() { super(2026, 0, 5); } }; Math.random = () => 0`);

    assert.equal(page.context.Shop.reference('B2B'), 'B2B-20260105-1000');

    page.get('Math.random = () => 0.99999');
    assert.equal(page.context.Shop.reference('B2B'), 'B2B-20260105-9999');
  });

  test('without an address nothing is sent and the caller learns it', async () => {
    // The customer must not think that an order arrived when there is nobody to receive it.
    const { page, Shop } = loadShop();

    assert.equal(await Shop.send({ endpoint: '', extra: {} }, { a: 1 }), 'demo');
    assert.equal(page.requests.length, 0);
  });

  test('data are sent as JSON together with the key of the service', async () => {
    const { page, Shop } = loadShop();
    page.replies.push(reply(200, { success: true }));

    const result = await Shop.send({ endpoint: 'https://form.test/x', extra: { access_key: 'K' } }, { a: 1 });

    assert.equal(result, 'sent');
    assert.equal(page.requests[0].url, 'https://form.test/x');
    assert.equal(page.requests[0].method, 'POST');
    assert.deepEqual(page.requests[0].data, { access_key: 'K', a: 1 });
  });

  test('an answer that is not JSON is fine when the status is', async () => {
    const { page, Shop } = loadShop();
    page.replies.push(reply(200));

    assert.equal(await Shop.send({ endpoint: 'x' }, {}), 'sent');
  });

  test('a refusal is an error, also when the status says OK', async () => {
    const { page, Shop } = loadShop();
    page.replies.push(reply(500, {}), reply(200, { success: false }), new Error('offline'));

    for (let i = 0; i < 3; i++) await assert.rejects(Shop.send({ endpoint: 'x' }, {}));
  });

  test('the copy button says whether copying worked', async () => {
    const { page } = loadShop();
    const labels = { copy: 'text objednávky', done: 'Zkopírováno', fail: 'Nešlo to' };

    const button = await page.click(labels);
    page.noClipboard = true;
    const refused = await page.click(labels);

    assert.deepEqual(page.copied, ['text objednávky']);
    assert.equal(button.textContent, 'Zkopírováno');
    assert.equal(refused.textContent, 'Nešlo to');
  });
});
