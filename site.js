/* Behaviour shared by every public page: the main site, /b2b/ and /liberlife/.
   Loaded at the end of <body>, so all elements already exist. Reads and changes only the
   page itself; the one thing it stores is the language picked with the flags.
   Written in old-style JavaScript (var, function); nothing compiles it for older browsers.
   The numbered headings match README.md, "How the program works: site.js". */

// Steps 1 to 5: the page around the content
(function(){
  // 1. Remember the picked language.
  // The script in the page head (build.py, lang_redirect) reads it on the next visit;
  // it wins over the guess from the time zone.
  function rememberLanguage(){
    document.addEventListener('click',function(e){
      var flag=e.target.closest('.flag[hreflang]');
      if(!flag)return;
      // Writing fails when the browser blocks storage. The link itself still works.
      try{localStorage.setItem('fasto-lang',flag.getAttribute('hreflang'));}catch(err){}
    });
  }

  // 2. Menu on small screens: the button opens and closes it.
  function setUpMenu(){
    var button=document.querySelector('.menu-btn'),menu=document.getElementById('menu');

    function isOpen(){return menu.classList.contains('open');}
    function setOpen(open){
      menu.classList.toggle('open',open);
      // Tells screen readers whether the menu is open
      button.setAttribute('aria-expanded',String(open));
    }

    button.addEventListener('click',function(){setOpen(!isOpen());});
    // The links lead to sections of the same page, so the menu would stay over them.
    menu.addEventListener('click',function(e){if(e.target.closest('a'))setOpen(false);});
    document.addEventListener('keydown',function(e){
      if(e.key!=='Escape'||!isOpen())return;
      setOpen(false);
      // Keyboard users continue from the button, not from a link that is no longer visible.
      button.focus();
    });
  }

  // 3. Slide elements in when they scroll into view. styles.css animates the class "in".
  function revealOnScroll(){
    var targets=document.querySelectorAll('.reveal,.close');
    if(!('IntersectionObserver' in window)){
      // Without the observer nothing would ever appear, so show everything at once.
      targets.forEach(function(target){target.classList.add('in');});
      return;
    }
    var observer=new IntersectionObserver(function(entries){
      entries.forEach(function(entry){
        if(!entry.isIntersecting)return;
        entry.target.classList.add('in');
        // Each element slides in only once.
        observer.unobserve(entry.target);
      });
    },{rootMargin:'0px 0px -10% 0px',threshold:.1}); // a bit above the bottom edge of the window
    targets.forEach(function(target){observer.observe(target);});
  }

  // 4. Highlight the menu link of the section that is being read.
  function markActiveLink(){
    // Menu links by the id of the section they lead to: href="#zomes" -> links.zomes
    var links={};
    document.querySelectorAll('.nav__link').forEach(function(link){
      links[link.getAttribute('href').slice(1)]=link;
    });
    if(!('IntersectionObserver' in window))return;
    var observer=new IntersectionObserver(function(entries){
      entries.forEach(function(entry){
        var link=links[entry.target.id];
        if(link)link.classList.toggle('is-active',entry.isIntersecting);
      });
    },{rootMargin:'-45% 0px -50% 0px'}); // only a thin band around the middle of the window counts
    Object.keys(links).forEach(function(id){
      var section=document.getElementById(id);
      // The news section is missing when there are no news.
      if(section)observer.observe(section);
    });
  }

  // 5. Effects that follow scrolling: progress line, header shadow, moving zome photo.
  function followScroll(){
    var reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var root=document.documentElement;
    var header=document.querySelector('.header');
    var zomePhoto=document.querySelector('.zomes__img img'); // only on the main site
    var frameRequested=false;

    function update(){
      // Progress line: 0 at the top, 1 at the bottom of the page
      var scrollable=root.scrollHeight-innerHeight;
      root.style.setProperty('--p',scrollable>0?(scrollY/scrollable).toFixed(4):0);
      // The header gets its shadow once the page leaves the very top.
      header.classList.toggle('scrolled',scrollY>8);
      if(zomePhoto&&!reducedMotion){
        // Distance of the photo from the middle of the window, in window heights, limited
        // to -1…1. The photo moves against it by at most 6 %.
        var frame=zomePhoto.parentNode.getBoundingClientRect();
        var distance=(frame.top+frame.height/2-innerHeight/2)/innerHeight;
        zomePhoto.style.setProperty('--py',(Math.max(-1,Math.min(1,distance))*-6).toFixed(2)+'%');
      }
      frameRequested=false;
    }

    // Scroll events come more often than the screen redraws; one update per frame is enough.
    addEventListener('scroll',function(){
      if(frameRequested)return;
      frameRequested=true;
      requestAnimationFrame(update);
    },{passive:true});
    addEventListener('resize',update);
    update();
  }

  rememberLanguage();
  setUpMenu();
  revealOnScroll();
  markActiveLink();
  followScroll();
})();

// Step 6: photo viewer (lightbox) for the galleries. It stands apart from the steps above, so
// that an error in one of them does not take it down. The shops have no gallery and stop here.
(function(){
  var SWIPE_MIN=50; // pixels; a shorter move of the finger is a tap, not a swipe

  var box=document.querySelector('.lightbox');
  // Old browsers without <dialog> show the gallery only as thumbnails.
  if(!box||typeof box.showModal!=='function')return;
  var img=box.querySelector('img'),caption=box.querySelector('figcaption');
  var prev=box.querySelector('.lightbox__prev'),next=box.querySelector('.lightbox__next');
  var photos=[];      // buttons of the open gallery, including the hidden ones
  var current=0;      // position of the shown photo in photos
  var opener=null;    // the button that opened the viewer
  var touchStart=null; // horizontal position where the finger touched the screen

  // Shows the photo at the given position. Past the end it continues from the beginning
  // and the other way round.
  function show(position){
    current=(position+photos.length)%photos.length;
    var photo=photos[current],description=photo.getAttribute('data-alt')||'';
    img.src=photo.getAttribute('data-full');
    img.alt=description;
    caption.textContent=(photos.length>1?(current+1)+' / '+photos.length+' · ':'')+description;
    // Play the opening animation again for each photo. Reading offsetWidth makes the browser
    // apply "none" first; without it the animation would run only for the first photo.
    img.style.animation='none';void img.offsetWidth;img.style.animation='';
  }

  // 6.1 Open: a click on a photo anywhere on the page
  document.addEventListener('click',function(e){
    var button=e.target.closest('.news__shot');
    if(!button)return;
    photos=Array.prototype.slice.call(button.closest('.news__gallery').querySelectorAll('.news__shot'));
    opener=button;
    prev.hidden=next.hidden=photos.length<2;
    show(photos.indexOf(button));
    box.showModal();
  });

  // 6.2 Go to another photo: buttons, arrow keys, swipe
  prev.addEventListener('click',function(){show(current-1);});
  next.addEventListener('click',function(){show(current+1);});
  box.addEventListener('keydown',function(e){
    if(photos.length<2)return;
    if(e.key==='ArrowLeft')show(current-1);
    if(e.key==='ArrowRight')show(current+1);
  });
  box.addEventListener('touchstart',function(e){touchStart=e.touches[0].clientX;},{passive:true});
  box.addEventListener('touchend',function(e){
    if(touchStart===null||photos.length<2)return;
    var moved=e.changedTouches[0].clientX-touchStart;
    touchStart=null;
    // A finger moving left pulls in the next photo.
    if(Math.abs(moved)>SWIPE_MIN)show(moved<0?current+1:current-1);
  });

  // 6.3 Close: the button or a click next to the photo; the browser itself handles Escape
  box.querySelector('.lightbox__close').addEventListener('click',function(){box.close();});
  box.addEventListener('click',function(e){if(e.target===box)box.close();});
  box.addEventListener('close',function(){
    // Otherwise the old photo would flash when the next one opens.
    img.removeAttribute('src');
    if(opener)opener.focus();
  });
})();
