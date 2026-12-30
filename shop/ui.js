/* Shared helpers for /b2b/ and /liberlife/: escaping, prices, dialogs, form fields, validation, sending. */
window.Shop = (function () {
  'use strict';

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const digits = s => String(s || '').replace(/\D/g, '');
  const plain = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase();
  /* Keeps numbers together with their units: "24 h", "2 500 kg" */
  const nb = s => String(s).replace(/(\d) (?=\d|[a-z%°]{1,5}(?![\wà-ž]))/gi, '$1\u00a0');
  const money = (value, currency, locale) =>
    new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: Number.isInteger(value) ? 0 : 2 }).format(value);

  /* Placeholders written as [text] are shown as text; real values become links. */
  const isPlaceholder = v => !v || /^\s*\[/.test(v);
  const mail = v => isPlaceholder(v) ? esc(v) : `<a href="mailto:${esc(v)}">${esc(v)}</a>`;
  const tel = v => isPlaceholder(v) ? esc(v) : `<a href="tel:${esc(v.replace(/[^+\d]/g, ''))}">${esc(v)}</a>`;

  /* Czech company number: 8 digits, checksum mod 11 */
  function validIco(v) {
    const d = digits(v);
    if (d.length !== 8) return false;
    let sum = 0;
    for (let i = 0; i < 7; i++) sum += Number(d[i]) * (8 - i);
    return (11 - (sum % 11)) % 10 === Number(d[7]);
  }

  /* A closed <dialog> per purpose; content is replaced on each opening. */
  function openDialog(dialog, html, labelId, closeLabel) {
    dialog.innerHTML = `<button class="sheet__close" type="button" data-close aria-label="${esc(closeLabel)}">×</button>${html}`;
    dialog.setAttribute('aria-labelledby', labelId);
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
  }
  document.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) e.target.closest('dialog').close();
    else if (e.target.id === 'detail') e.target.close(); /* click on the backdrop; the form stays open */
  });

  function field(f) {
    const id = 'f-' + f.name;
    const attrs = `id="${id}" name="${f.name}" aria-describedby="${id}-hint ${id}-err"${f.required ? ' required' : ''}`;
    const control = f.type === 'textarea'
      ? `<textarea ${attrs} rows="3"></textarea>`
      : `<input ${attrs} type="${f.type || 'text'}"${f.autocomplete ? ` autocomplete="${f.autocomplete}"` : ''}${f.inputmode ? ` inputmode="${f.inputmode}"` : ''}>`;
    return `<div class="field ${f.cls || ''}">
      <label for="${id}">${esc(f.label)}${f.required ? ' <span aria-hidden="true">*</span>' : ''}</label>
      ${control}
      <span class="hint" id="${id}-hint">${esc(f.hint || '')}</span>
      <span class="err" id="${id}-err"></span>
    </div>`;
  }

  /* rules: {name: value => error text or ''}. Shows all errors, focuses the first one. */
  function validate(form, rules) {
    let first = null;
    for (const [name, rule] of Object.entries(rules)) {
      const input = form.elements[name];
      if (!input || input.closest('[hidden]')) continue;
      const error = rule(input.type === 'checkbox' ? input.checked : input.value.trim());
      const out = form.querySelector(`#f-${name}-err`);
      out.textContent = error || '';
      input.setAttribute('aria-invalid', String(Boolean(error)));
      if (error && !first) first = input;
    }
    if (first) first.focus();
    return !first;
  }
  const isEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  const isPhone = v => /^[+()\d\s/-]+$/.test(v) && digits(v).length >= 8 && digits(v).length <= 15;

  function reference(prefix) {
    const d = new Date(), two = n => String(n).padStart(2, '0');
    return `${prefix}-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${Math.floor(1000 + Math.random() * 9000)}`;
  }

  /* Sends the data as JSON (Formspree, Web3Forms or your own endpoint).
     Returns 'demo' when no endpoint is set, 'sent' on success; throws on failure. */
  async function send(config, data) {
    if (!config.endpoint) return 'demo';
    const res = await fetch(config.endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ ...config.extra, ...data }),
      signal: AbortSignal.timeout(20000),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || body.success === false) throw new Error('HTTP ' + res.status);
    return 'sent';
  }

  const summary = rows => `<table class="specs"><tbody>${rows.filter(r => r[1]).map(r => `<tr><th scope="row">${esc(r[0])}</th><td>${esc(r[1])}</td></tr>`).join('')}</tbody></table>`;

  /* Copy button: data-copy holds the text, data-done the label shown after copying */
  document.addEventListener('click', async e => {
    const b = e.target.closest('[data-copy]');
    if (!b) return;
    try { await navigator.clipboard.writeText(b.dataset.copy); b.textContent = b.dataset.done; } catch (err) { b.textContent = b.dataset.fail; }
  });

  return { esc, nb, digits, plain, money, isPlaceholder, mail, tel, validIco, openDialog, field, validate, isEmail, isPhone, reference, send, summary };
})();
