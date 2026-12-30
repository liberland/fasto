/* Tests of site.js: menu, scrolling effects and the photo viewer.
   Run from the root of the repository:  node --test tests/*.test.js
   Faked: the browser (see fake-page.js), its scrolling and the watching of elements. */
'use strict';
const { test, describe } = require('node:test');
const assert = require('node:assert/strict');
const { FakeElement, makePage } = require('./fake-page.js');

const link = href => { const a = new FakeElement(); a.setAttribute('href', href); return a; };
const photo = name => { const b = new FakeElement(); b.setAttribute('data-full', name + '.webp'); b.setAttribute('data-alt', name); return b; };

/* A page with the parts that site.js works with. Options:
     observer       false = an old browser without IntersectionObserver
     reducedMotion  what the visitor has set in the system
     photos         number of photos in the gallery; null = a page without the viewer */
function openPage({ observer = true, reducedMotion = false, photos = 3, storage = {} } = {}) {
  const page = makePage({ storage });
  const { document, context } = page;

  page.button = new FakeElement();
  page.header = new FakeElement();
  page.links = [link('#zomes'), link('#novinky')];
  page.revealed = new FakeElement();
  page.zome = new FakeElement({ parentNode: { getBoundingClientRect: () => page.zomeFrame } });
  page.zomeFrame = { top: 0, height: 0 };
  Object.assign(document.inside, {
    '.menu-btn': page.button, '.header': page.header, '.nav__link': page.links,
    '.reveal,.close': [page.revealed], '.zomes__img img': page.zome,
  });

  // The section with news is missing, as it is when there are none.
  const exists = document.getElementById;
  document.getElementById = id => (id === 'novinky' ? null : exists(id));

  if (photos !== null) {
    const part = () => new FakeElement({ offsetWidth: 1 });
    page.img = part(); page.caption = part(); page.prev = part(); page.next = part(); page.cross = part();
    page.box = new FakeElement({
      inside: { img: page.img, figcaption: page.caption, '.lightbox__prev': page.prev, '.lightbox__next': page.next, '.lightbox__close': page.cross },
    });
    document.inside['.lightbox'] = page.box;
    page.photos = Array.from({ length: photos }, (_, i) => photo('foto' + (i + 1)));
    const gallery = new FakeElement({ inside: { '.news__shot': page.photos } });
    page.photos.forEach(b => { b.inside = { '.news__shot': b, '.news__gallery': gallery }; });
  }

  // Window: 1000 px high, page 3000 px high
  const onWindow = new FakeElement();
  page.observers = [];
  Object.assign(document.documentElement, { scrollHeight: 3000 });
  Object.assign(context, {
    innerHeight: 1000, scrollY: 0,
    matchMedia: () => ({ matches: reducedMotion }),
    addEventListener: (type, listener) => onWindow.addEventListener(type, listener),
    requestAnimationFrame: update => { page.frames.push(update); },
  });
  page.frames = [];
  if (observer) {
    context.IntersectionObserver = class {
      constructor(callback) { this.callback = callback; this.watched = new Set(); page.observers.push(this); }
      observe(element) { this.watched.add(element); }
      unobserve(element) { this.watched.delete(element); }
      see(target, isIntersecting) { this.callback([{ target, isIntersecting }]); }
    };
  }
  page.scrollTo = async y => { context.scrollY = y; await onWindow.fire('scroll'); };
  page.drawFrame = () => page.frames.splice(0).forEach(update => update());

  page.run('site.js');
  return page;
}

describe('1. Picked language', () => {
  const flag = language => { const f = new FakeElement(); f.setAttribute('hreflang', language); f.inside['.flag[hreflang]'] = f; return f; };

  test('a click on a flag is remembered for the next visit', async () => {
    const storage = {};
    const page = openPage({ storage });

    await page.document.fire('click', { target: flag('hr') });

    // The script in the page head reads exactly this name.
    assert.deepEqual(storage, { 'fasto-lang': 'hr' });
  });

  test('blocked storage does not break the link', async () => {
    const page = openPage({ storage: null });

    await assert.doesNotReject(page.document.fire('click', { target: flag('hr') }));
  });
});

describe('2. Menu', () => {
  test('the button opens and closes the menu and tells screen readers', async () => {
    const page = openPage();
    const menu = page.byId('menu');

    await page.button.fire('click');
    assert.equal(menu.classes.has('open'), true);
    assert.equal(page.button.attributes['aria-expanded'], 'true');

    await page.button.fire('click');
    assert.equal(menu.classes.has('open'), false);
    assert.equal(page.button.attributes['aria-expanded'], 'false');
  });

  test('a click on a link closes the menu, a click between links does not', async () => {
    const page = openPage();
    const menu = page.byId('menu');
    await page.button.fire('click');

    await menu.fire('click', { target: new FakeElement() });
    assert.equal(menu.classes.has('open'), true);

    await menu.fire('click', { target: new FakeElement({ inside: { a: true } }) });
    assert.equal(menu.classes.has('open'), false);
  });

  test('Escape closes the menu and returns to its button', async () => {
    const page = openPage();
    await page.button.fire('click');

    await page.document.fire('keydown', { key: 'Escape' });

    assert.equal(page.byId('menu').classes.has('open'), false);
    assert.equal(page.button.focused, true);
  });

  test('Escape without an open menu leaves the focus where it is', async () => {
    const page = openPage();

    await page.document.fire('keydown', { key: 'Escape' });

    assert.equal(page.button.focused, false);
  });
});

describe('3. Slide elements in', () => {
  test('an element appears once it is seen and is not watched any more', () => {
    const page = openPage();
    const [observer] = page.observers;

    observer.see(page.revealed, false);
    assert.equal(page.revealed.classes.has('in'), false);

    observer.see(page.revealed, true);
    assert.equal(page.revealed.classes.has('in'), true);
    assert.equal(observer.watched.has(page.revealed), false);
  });

  test('an old browser shows everything at once', () => {
    // Elements are invisible until they get the class "in", so the page would stay empty.
    assert.equal(openPage({ observer: false }).revealed.classes.has('in'), true);
  });
});

describe('4. Current menu link', () => {
  test('the link of the section being read is highlighted', () => {
    const page = openPage();
    const [zomes, news] = page.links;
    const observer = page.observers[1];

    observer.see({ id: 'zomes' }, true);
    assert.equal(zomes.classes.has('is-active'), true);
    assert.equal(news.classes.has('is-active'), false);

    observer.see({ id: 'zomes' }, false);
    assert.equal(zomes.classes.has('is-active'), false);
  });

  test('a link to a missing section does no harm', () => {
    // The page has no news section when there are no news, but the menu link stays.
    assert.equal(openPage().observers[1].watched.size, 1);
  });
});

describe('5. Effects that follow scrolling', () => {
  test('the progress line goes from 0 to 1', async () => {
    const page = openPage();
    const progress = () => page.document.documentElement.style['--p'];
    assert.equal(progress(), '0.0000');

    await page.scrollTo(1000);
    page.drawFrame();
    assert.equal(progress(), '0.5000');

    await page.scrollTo(2000);
    page.drawFrame();
    assert.equal(progress(), '1.0000');
  });

  test('a page shorter than the window has no progress', async () => {
    // Division by zero would give "NaN" and break the style.
    const page = openPage();
    page.document.documentElement.scrollHeight = 1000;

    await page.scrollTo(0);
    page.drawFrame();

    assert.equal(page.document.documentElement.style['--p'], 0);
  });

  test('the header gets its shadow only below the top', async () => {
    const page = openPage();
    for (const [y, shadow] of [[8, false], [9, true], [0, false]]) {
      await page.scrollTo(y);
      page.drawFrame();
      assert.equal(page.header.classes.has('scrolled'), shadow, `at ${y} px`);
    }
  });

  test('many scroll events make one update per frame', async () => {
    const page = openPage();

    await page.scrollTo(10);
    await page.scrollTo(20);
    assert.equal(page.frames.length, 1);

    page.drawFrame();
    await page.scrollTo(30);
    assert.equal(page.frames.length, 1);
  });

  test('the zome photo moves by at most 6 %', async () => {
    const page = openPage();
    const positions = [[400, '0.00%'], [900, '-3.00%'], [5000, '-6.00%'], [-5000, '6.00%']];
    for (const [top, shift] of positions) {
      page.zomeFrame = { top, height: 200 };
      await page.scrollTo(1);
      page.drawFrame();
      assert.equal(page.zome.style['--py'], shift, `photo at ${top} px`);
    }
  });

  test('the zome photo stays still for people who do not want motion', () => {
    // Moving pictures make some people sick; the system setting must be respected.
    assert.equal('--py' in openPage({ reducedMotion: true }).zome.style, false);
  });
});

describe('6. Photo viewer', () => {
  const open = (page, position) => page.document.fire('click', { target: page.photos[position] });
  const swipe = async (page, from, to) => {
    await page.box.fire('touchstart', { touches: [{ clientX: from }] });
    await page.box.fire('touchend', { changedTouches: [{ clientX: to }] });
  };

  test('the clicked photo opens with its position and description', async () => {
    const page = openPage();

    await open(page, 1);

    assert.equal(page.box.open, true);
    assert.equal(page.img.src, 'foto2.webp');
    assert.equal(page.img.alt, 'foto2');
    assert.equal(page.caption.textContent, '2 / 3 · foto2');
  });

  test('after the last photo comes the first one and the other way round', async () => {
    const page = openPage();
    await open(page, 2);

    await page.next.fire('click');
    assert.equal(page.img.src, 'foto1.webp');

    await page.prev.fire('click');
    assert.equal(page.img.src, 'foto3.webp');
  });

  test('arrow keys change the photo, other keys do not', async () => {
    const page = openPage();
    await open(page, 0);

    await page.box.fire('keydown', { key: 'ArrowRight' });
    assert.equal(page.img.src, 'foto2.webp');

    await page.box.fire('keydown', { key: 'a' });
    assert.equal(page.img.src, 'foto2.webp');

    await page.box.fire('keydown', { key: 'ArrowLeft' });
    assert.equal(page.img.src, 'foto1.webp');
  });

  test('a swipe changes the photo, a small move does not', async () => {
    // Limit: exactly 50 pixels is still a tap with an unsteady finger.
    const page = openPage();
    await open(page, 0);

    await swipe(page, 200, 150);
    assert.equal(page.img.src, 'foto1.webp');

    await swipe(page, 200, 149);
    assert.equal(page.img.src, 'foto2.webp');

    await swipe(page, 200, 251);
    assert.equal(page.img.src, 'foto1.webp');
  });

  test('a single photo has no arrows, no numbers and nowhere to go', async () => {
    const page = openPage({ photos: 1 });
    await open(page, 0);
    page.img.src = 'unchanged';

    await page.box.fire('keydown', { key: 'ArrowRight' });
    await swipe(page, 200, 0);

    assert.equal(page.img.src, 'unchanged');
    assert.equal(page.caption.textContent, 'foto1');
    assert.equal(page.prev.hidden && page.next.hidden, true);
  });

  test('the cross and a click next to the photo close it, a click on the photo does not', async () => {
    const page = openPage();

    await open(page, 0);
    await page.box.fire('click', { target: page.img });
    assert.equal(page.box.open, true);

    await page.box.fire('click', { target: page.box });
    assert.equal(page.box.open, false);

    await open(page, 0);
    await page.cross.fire('click');
    assert.equal(page.box.open, false);
  });

  test('closing returns to the photo that was opened and removes the picture', async () => {
    // Without removing it, the old photo would flash before the next one loads.
    const page = openPage();
    await open(page, 1);

    await page.box.fire('close');

    assert.equal(page.photos[1].focused, true);
    assert.equal(page.img.src, undefined);
  });

  test('pages without a gallery work too', () => {
    assert.doesNotThrow(() => openPage({ photos: null }));
  });
});
