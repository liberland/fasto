/* Shared helpers for /b2b/ and /liberlife/: texts and prices, dialogs, forms, sending of orders.
   Loaded before the data and app.js of each shop; everything is available as Shop.name.
   Only three things act by themselves, when a visitor clicks: closing a dialog, a click next
   to the product detail, and the copy button.
   After using a new Tailwind class here run "npm run build" in shop/ (see README.md). */
window.Shop = (function () {
  'use strict';

  /* ---------- Texts and prices ---------- */

  /* Makes a text safe to put into HTML, including attribute values. null and undefined give ''. */
  const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ENTITIES[c]);

  /* Digits only: "252 65 474" -> "25265474" */
  const digits = s => String(s || '').replace(/\D/g, '');

  /* Lower case without accents, so that a search for "stul" finds "Stůl".
     NFD splits "ů" into "u" and a separate accent, which is then removed; "đ" does not split. */
  const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();

  /* Keeps numbers on one line with their units and other numbers: "24 h", "2 500 kg".
     A unit is a word of up to five letters, % or °. */
  const nb = s => String(s).replace(/(\d) (?=\d|[a-z%°]{1,5}(?![\wà-ž]))/gi, '$1\u00a0');

  /* Price as the language writes it. Whole amounts have no decimals: "5 490 Kč". */
  const money = (value, currency, locale) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);

  /* Table of names and values, used for parameters and for the order summary.
     Rows without a value are left out. */
  function summary(rows) {
    const lines = rows.filter(([, value]) => value)
      .map(([name, value]) => `<tr><th scope="row">${esc(name)}</th><td>${esc(value)}</td></tr>`);
    return `<table class="specs"><tbody>${lines.join('')}</tbody></table>`;
  }

  /* ---------- Contacts ---------- */

  /* A contact that is not known yet is empty or written as [text] in the data. Such a value
     is shown as plain text; a real one becomes a link. */
  const isPlaceholder = v => !v || /^\s*\[/.test(v);
  const mail = v => isPlaceholder(v) ? esc(v) : `<a href="mailto:${esc(v)}">${esc(v)}</a>`;
  const tel = v => isPlaceholder(v) ? esc(v) : `<a href="tel:${esc(v.replace(/[^+\d]/g, ''))}">${esc(v)}</a>`;

  /* ---------- Dialogs ---------- */

  /* Shows html in a <dialog>. The page has one dialog for each purpose and its content is
     replaced on every opening. labelId is the id of the heading inside html, which names the
     dialog for screen readers; closeLabel describes the × button. */
  function openDialog(dialog, html, labelId, closeLabel) {
    dialog.innerHTML = `<button class="sheet__close" type="button" data-close aria-label="${esc(closeLabel)}">×</button>${html}`;
    dialog.setAttribute('aria-labelledby', labelId);
    /* The summary after an order replaces the form in a dialog that is already open;
       showModal() would fail on it. */
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }

  document.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) e.target.closest('dialog').close();
    /* A click next to the dialog has the dialog itself as its target. Only the product detail
       closes this way; an unfinished form must not disappear by accident. */
    else if (e.target.id === 'detail') e.target.close();
  });

  /* ---------- Forms ---------- */

  /* HTML of one form field with its label, hint and place for an error.
     f.name and f.label are needed. Optional: type ("textarea" or an <input> type), required,
     hint, autocomplete, inputmode, cls (classes of the wrapper).
     The ids are made from the name: f-email, f-email-hint, f-email-err. */
  function field(f) {
    const id = 'f-' + f.name;
    const attrs = `id="${id}" name="${f.name}" aria-describedby="${id}-hint ${id}-err"${f.required ? ' required' : ''}`;
    const autocomplete = f.autocomplete ? ` autocomplete="${f.autocomplete}"` : '';
    const inputmode = f.inputmode ? ` inputmode="${f.inputmode}"` : '';
    const control = f.type === 'textarea'
      ? `<textarea ${attrs} rows="3"></textarea>`
      : `<input ${attrs} type="${f.type || 'text'}"${autocomplete}${inputmode}>`;
    return `<div class="field ${f.cls || ''}">
      <label for="${id}">${esc(f.label)}${f.required ? ' <span aria-hidden="true">*</span>' : ''}</label>
      ${control}
      <span class="hint" id="${id}-hint">${esc(f.hint || '')}</span>
      <span class="err" id="${id}-err"></span>
    </div>`;
  }

  /* Checks a form and returns whether it is all right.
     rules: { field name: value => error text, or '' when the value is fine }
     All errors are shown at once and the first wrong field gets the focus. */
  function validate(form, rules) {
    let firstWrong = null;
    for (const [name, rule] of Object.entries(rules)) {
      const input = form.elements[name];
      /* Company fields are not asked for while the visitor buys as a private person. */
      if (!input || input.closest('[hidden]')) continue;
      const error = rule(input.type === 'checkbox' ? input.checked : input.value.trim());
      form.querySelector(`#f-${name}-err`).textContent = error || '';
      input.setAttribute('aria-invalid', String(Boolean(error)));
      if (error && !firstWrong) firstWrong = input;
    }
    if (firstWrong) firstWrong.focus();
    return !firstWrong;
  }

  /* Czech company number (IČO): 8 digits, the last one is a check digit. The first seven are
     multiplied by 8, 7, … 2 and added up; the check digit follows from the remainder after
     dividing by 11. Catches typing errors, not numbers that nobody was given. */
  function validIco(v) {
    const d = digits(v);
    if (d.length !== 8) return false;
    let sum = 0;
    for (let i = 0; i < 7; i++) sum += Number(d[i]) * (8 - i);
    return (11 - (sum % 11)) % 10 === Number(d[7]);
  }

  /* Rough check: something@domain.tld. Only a sent message proves that an address exists. */
  const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

  /* Any country, with spaces, brackets, / and - allowed; 8 to 15 digits in total. */
  const isPhone = v => /^[+()\d\s/-]+$/.test(v) && digits(v).length >= 8 && digits(v).length <= 15;

  /* ---------- Sending ---------- */

  /* Order number such as B2B-20261230-4821: prefix, today's date and four random digits.
     Nothing keeps count of the numbers, so two orders of one day can rarely get the same one. */
  function reference(prefix) {
    const today = new Date(), two = n => String(n).padStart(2, '0');
    const date = `${today.getFullYear()}${two(today.getMonth() + 1)}${two(today.getDate())}`;
    return `${prefix}-${date}-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  const SEND_TIMEOUT = 20000; /* milliseconds; then the visitor sees an error instead of waiting */

  /* Sends the data as JSON (Formspree, Web3Forms or your own endpoint).
     config is config.form from the shop's data: { endpoint, extra }; extra is added to the data.
     Returns 'demo' when no endpoint is set and nothing was sent, 'sent' on success. Throws when
     the server refuses, does not answer in time or cannot be reached. */
  async function send(config, data) {
    if (!config.endpoint) return 'demo';
    const response = await fetch(config.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...config.extra, ...data }),
      signal: AbortSignal.timeout(SEND_TIMEOUT),
    });
    /* An answer that is not JSON does not matter as long as the status is fine. */
    const answer = await response.json().catch(() => ({}));
    /* success: false in the answer means a refusal, whatever the status says. */
    if (!response.ok || answer.success === false) throw new Error('HTTP ' + response.status);
    return 'sent';
  }

  /* Copy button: data-copy holds the text, data-done and data-fail the label shown afterwards. */
  document.addEventListener('click', async e => {
    const button = e.target.closest('[data-copy]');
    if (!button) return;
    try {
      await navigator.clipboard.writeText(button.dataset.copy);
      button.textContent = button.dataset.done;
    } catch (err) {
      /* The browser may forbid access to the clipboard. */
      button.textContent = button.dataset.fail;
    }
  });

  return { esc, nb, digits, plain, money, isPlaceholder, mail, tel, validIco, openDialog, field, validate, isEmail, isPhone, reference, send, summary };
})();
