/* A small stand-in for the browser, so that the scripts of the website can be tested with
   plain Node, without installing anything. Used by the *.test.js files in this folder.

   It does not understand HTML: innerHTML is only a text, and elements are found by the
   selector they were registered under, not by looking into the page. That is enough to check
   what the scripts write and which event starts what. Real layout, focus and the display of
   dialogs have to be checked in a real browser. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.join(__dirname, '..');

/* An element that remembers what the script did to it. */
class FakeElement {
  constructor(values = {}) {
    this.attributes = {};
    this.listeners = {};
    this.dataset = {};
    this.style = { setProperty: (name, value) => { this.style[name] = value; } };
    this.classes = new Set();
    this.classList = {
      add: name => this.classes.add(name),
      contains: name => this.classes.has(name),
      toggle: (name, on) => { if (on) this.classes.add(name); else this.classes.delete(name); },
    };
    this.innerHTML = '';
    this.textContent = '';
    this.value = '';
    this.hidden = false;
    this.focused = false;
    this.open = false;
    this.inside = {};   // answers of closest() and querySelector() by selector
    Object.assign(this, values);
  }
  setAttribute(name, value) { this.attributes[name] = value; }
  getAttribute(name) { return this.attributes[name] ?? null; }
  removeAttribute(name) { delete this.attributes[name]; if (name === 'src') this.src = undefined; }
  addEventListener(type, listener) { (this.listeners[type] ??= []).push(listener); }
  querySelector(selector) { return this.inside[selector] ?? null; }
  querySelectorAll(selector) { return this.inside[selector] ?? []; }
  closest(selector) { return this.inside[selector] ?? null; }
  focus() { this.focused = true; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  scrollIntoView() { this.scrolledTo = true; }

  /* Starts an event the way a visitor would. Returns once everything it started is done,
     including sending: the listeners do not wait for it, so one turn of the event loop does. */
  async fire(type, event = {}) {
    for (const listener of this.listeners[type] ?? []) await listener({ target: this, preventDefault() {}, ...event });
    await new Promise(resolve => setImmediate(resolve));
  }
}

/* A page with its own document, storage and network. Options:
     search    query of the address, e.g. '?zeme=hr'
     timeZone  what the browser says about its time zone
     storage   what localStorage holds; null = the browser blocks it */
function makePage({ search = '', timeZone = 'Europe/Prague', storage = {} } = {}) {
  const byId = {};
  const document = new FakeElement({
    documentElement: new FakeElement(),
    // Every id exists; the element is made when the script first asks for it.
    getElementById: id => (byId[id] ??= new FakeElement({ id })),
  });
  const page = { document, byId: id => document.getElementById(id), requests: [], replies: [], copied: [] };

  const localStorage = {
    getItem(key) { if (!storage) throw new Error('blocked'); return storage[key] ?? null; },
    setItem(key, value) { if (!storage) throw new Error('blocked'); storage[key] = value; },
  };
  const location = new URL('https://fasto.ll.land/shop/' + search);
  const context = {
    document, localStorage, location, console, URL, URLSearchParams, AbortSignal,
    Intl: {
      NumberFormat: Intl.NumberFormat,
      DateTimeFormat: () => ({ resolvedOptions: () => ({ timeZone }) }),
    },
    history: { replaceState: (state, title, url) => { page.address = String(url); } },
    navigator: { clipboard: { writeText: async text => { if (page.noClipboard) throw new Error('denied'); page.copied.push(text); } } },
    // Answers with page.replies one after another; an Error stands for a broken connection.
    fetch: async (url, options) => {
      page.requests.push({ url, ...options, data: JSON.parse(options.body) });
      const reply = page.replies.shift();
      if (reply instanceof Error) throw reply;
      return reply;
    },
  };
  context.window = context;
  vm.createContext(context);

  /* Runs a file of the website in this page, like <script src="…">. */
  page.run = file => vm.runInContext(fs.readFileSync(path.join(ROOT, file), 'utf8'), context, { filename: file });
  /* Reads or changes a value the scripts can see, e.g. page.get('config').sampleData = false. */
  page.get = expression => vm.runInContext(expression, context);
  page.context = context;

  /* Clicks a button with the given data-… attributes, e.g. page.click({ detail: 'sauna' }).
     The scripts look for it with one selector listing all the attributes they know. */
  page.click = dataset => {
    const button = new FakeElement({ dataset });
    const names = Object.keys(dataset).map(name => `[data-${name}]`);
    button.closest = selector => (names.some(name => selector.split(',').includes(name)) ? button : null);
    return document.fire('click', { target: button }).then(() => button);
  };
  return page;
}

/* A form filled in with the given values, as submit and Shop.validate see it. */
function makeForm(values) {
  const errors = {};
  const elements = {};
  for (const [name, value] of Object.entries(values)) {
    elements[name] = typeof value === 'boolean'
      ? new FakeElement({ type: 'checkbox', checked: value })
      : new FakeElement({ type: 'text', value });
    errors[name] = new FakeElement();
  }
  return {
    elements,
    querySelector: selector => errors[selector.slice('#f-'.length, -'-err'.length)],
    /* Fields with an error and its text */
    errors: () => Object.fromEntries(Object.entries(errors).filter(([, e]) => e.textContent).map(([name, e]) => [name, e.textContent])),
  };
}

/* An answer of the server that receives orders. */
const reply = (status, body) => ({ status, ok: status < 400, json: async () => { if (body === undefined) throw new Error('not JSON'); return body; } });

/* Ids of the products in the catalogue, in the order shown. */
const shownProducts = page => [...page.byId('produkty').innerHTML.matchAll(/data-order="([^"]+)"/g)].map(match => match[1]);

/* Rows of the summary table [name, value], as they stand in the HTML of a dialog. */
const summaryRows = html => Object.fromEntries([...html.matchAll(/<th scope="row">(.*?)<\/th><td>(.*?)<\/td>/g)].map(match => [match[1], match[2]]));

/* Prices contain non-breaking spaces; the tests are readable with ordinary ones. */
const spaces = text => text.replace(/[\u00a0\u202f]/g, ' ');

module.exports = { ROOT, FakeElement, makePage, makeForm, reply, shownProducts, summaryRows, spaces };
