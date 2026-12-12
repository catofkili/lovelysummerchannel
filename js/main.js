(() => {
  'use strict';

  const { CHAPTERS: chapters, PHOTOS: photos, gsap, ScrollTrigger, Flip, SplitText, Lenis } = window;
  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));
  const root = document.documentElement;
  const motion = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const touch = matchMedia('(pointer: coarse)').matches || (!fine && navigator.maxTouchPoints > 0);
  const pad = (value, digits = 3) => String(value).padStart(digits, '0');
  const clamp = gsap.utils.clamp;
  const idToChapter = new Map(chapters.map(chapter => [chapter.id, chapter]));
  const byChapter = new Map(chapters.map(chapter => [chapter.id, photos.filter(photo => photo.ch === chapter.id)]));
  const photoById = new Map(photos.map(photo => [photo.id, photo]));
  // Selected (curated, ordered) drives the hero trail, preloader and the Selected section.
  const selected = (window.SELECTED || []).map(id => photoById.get(id)).filter(Boolean);
  if (!selected.length) selected.push(...photos.slice(0, 18));
  // Hero trail / preloader flashes draw from ALL photos, one series at a time in shuffled order,
  // so old series get the same airtime as recent ones. [0] stays the first Selected (hero background).
  const shuffle = list => { for (let i = list.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [list[i], list[j]] = [list[j], list[i]]; } return list; };
  const heroPhotos = (() => {
    const groups = new Map();
    photos.forEach(p => p !== selected[0] && (groups.get(p.ch) || groups.set(p.ch, []).get(p.ch)).push(p));
    const queues = shuffle([...groups.values()].map(shuffle)), out = [selected[0]];
    while (queues.some(q => q.length)) queues.forEach(q => q.length && out.push(q.pop()));
    return out;
  })();

  gsap.registerPlugin(ScrollTrigger, Flip, SplitText);
  const lenis = motion ? new Lenis({ duration: .95, wheelMultiplier: .93 }) : null;
  if (lenis) {
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add(time => lenis.raf(time * 1000));
    gsap.ticker.lagSmoothing(0);
  }

  const elt = (tag, className, text) => {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text != null) element.textContent = text;
    return element;
  };
  const button = (className, text) => {
    const element = elt('button', className, text);
    element.type = 'button';
    return element;
  };
  function exifText({ cam, f, t, iso, mm }) {
    return [cam, f, t, iso == null ? null : `ISO ${iso}`, mm == null ? null : `${mm}mm`].filter(Boolean).join(' · ');
  }
  function imageAlt(photo) {
    const chapter = idToChapter.get(photo.ch);
    return `${chapter.title} · ${chapter.zh}`;
  }
  function seriesLine(photo) {
    const chapter = idToChapter.get(photo.ch);
    return `${chapter.title} — ${chapter.en}, ${chapter.date}`;
  }
  const seriesFromHash = hash => {
    const match = /^#\/series\/([a-z0-9-]+)$/.exec(hash);
    return match && idToChapter.has(match[1]) ? match[1] : null;
  };
  function photoImage(photo, className, alt = '') {
    const image = elt('img', className);
    image.alt = alt;
    image.width = photo.w;
    image.height = photo.h;
    image.loading = 'lazy';
    image.decoding = 'async';
    return image;
  }

  // Descriptors must be the files' real widths: portraits are much narrower than their long edge,
  // and a nominal "960w" lets the browser pick a too-small thumb for a big tile (soft openers).
  function setPhotoSources(image, { thumb, mid, w, h }) {
    const at = edge => Math.round(w * Math.min(1, edge / Math.max(w, h)));
    // The 3840 `src` is deliberately not a candidate: only the lightbox fetches it.
    image.srcset = `${thumb} ${at(960)}w, ${mid} ${at(1920)}w`;
    image.src = thumb;
  }

  // The 20px LQIP is drawn through an SVG Gaussian blur: stretched raw it shows JPEG blocks, and a CSS
  // filter on the frame would blur the real photo too. feFuncA keeps the blurred edges opaque.
  const lqip = photo => {
    const vw = 40, vh = Math.round(40 * photo.h / photo.w);
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 ${vw} ${vh}' preserveAspectRatio='none'>` +
      `<filter id='b' color-interpolation-filters='sRGB'><feGaussianBlur stdDeviation='1.6'/>` +
      `<feComponentTransfer><feFuncA type='discrete' tableValues='1 1'/></feComponentTransfer></filter>` +
      `<image width='${vw}' height='${vh}' preserveAspectRatio='none' href='${photo.lqip}' filter='url(#b)'/></svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
  };

  const brand = $('#brand-name').textContent;
  $$('[data-brand]').forEach(node => { node.textContent = brand; });
  const clocks = $$('.clock');
  function tickClock() {
    const now = new Date();
    const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map(n => pad(n, 2)).join(':');
    clocks.forEach(clock => { clock.dateTime = time; clock.textContent = time; });
  }
  tickClock();
  setInterval(tickClock, 1000);

  const hero = $('.hero');
  const heroStage = $('.hero-stage');
  const heroSeries = $('#hero-series');
  const heroImage = $('#hero-image');
  const heroCoords = $('#hero-coords');
  const lead = heroPhotos[0];
  if (lead) {
    heroImage.src = lead.mid; // 1920 is plenty for the backdrop; the 3840 is lightbox-only.
    heroSeries.textContent = seriesLine(lead);
  }

  async function startHero() {
    if (!motion) return;
    await document.fonts.ready;
    SplitText.create('.hero-line', {
      type: 'chars', mask: 'chars', autoSplit: true,
      onSplit: self => gsap.from(self.chars, { yPercent: 110, rotation: 6, duration: .88, ease: 'power4.out', stagger: .046 })
    });
    gsap.from('.hero-role, .hero-sub, .hero-credo', { y: 22, opacity: 0, delay: .5, duration: .74, stagger: .12, ease: 'power3.out' });
  }

  const loadImage = image => (image.complete && image.naturalWidth ? Promise.resolve() : new Promise(resolve => {
    image.addEventListener('load', resolve, { once: true });
    image.addEventListener('error', resolve, { once: true });
  })).then(() => image.decode?.().catch(() => {}));

  // Low-priority background fetch. One URL is only ever requested once.
  const queued = new Set();
  function prefetch(url) {
    if (queued.has(url)) return Promise.resolve();
    queued.add(url);
    return new Promise(resolve => {
      const image = new Image();
      image.fetchPriority = 'low';
      image.decoding = 'async';
      image.onload = image.onerror = () => { image.onload = image.onerror = null; resolve(); };
      image.src = url;
    });
  }
  const saveData = () => navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || '');

  // After the first screen: warm the cache in the order the visitor is likely to scroll, a few at a time.
  // Never the 3840 `src`. Yields to anything the visitor is actively waiting on (lightbox, series page).
  async function backgroundPrefetch() {
    if (saveData()) return;
    const covers = chapters.map(chapter => {
      const collection = byChapter.get(chapter.id);
      const cover = collection.find(photo => photo.tags.includes('cover'));
      return { cover, details: collection.filter(photo => photo !== cover).slice(0, 2) };
    });
    const urls = [
      ...selected.map(photo => photo.mid),
      ...covers.flatMap(({ cover }) => cover ? [cover.thumb] : []),
      ...covers.flatMap(({ details }) => details.map(photo => photo.thumb)),
      ...chapters.flatMap(chapter => byChapter.get(chapter.id).map(photo => photo.mid)),
      ...photos.map(photo => photo.thumb)
    ];
    const onScreen = image => { const r = image.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight && r.width > 0; };
    const waiting = () => $$('.viewer-image, .series-view img').some(image => !image.complete && onScreen(image));
    let next = 0;
    const lane = async () => {
      while (next < urls.length) {
        while (waiting() || document.hidden) await new Promise(resolve => setTimeout(resolve, 300));
        await prefetch(urls[next++]);
      }
    };
    await Promise.all([lane(), lane(), lane()]);
  }

  let trailReady = false;
  function runPreloader() {
    const loader = $('.preloader');
    const finish = () => {
      if (loader.hidden) return;
      loader.hidden = true;
      $$('.site-header, main').forEach(region => { region.inert = seriesOpen; });
      trailReady = true;
      startHero();
      setTimeout(backgroundPrefetch, 1200);
    };
    if (!motion) {
      finish();
      return;
    }
    let visited = false;
    try {
      visited = sessionStorage.getItem('viewfinder-visited') === '1';
      sessionStorage.setItem('viewfinder-visited', '1');
    } catch { /* Storage can be denied for local files. */ }

    const frames = heroPhotos.slice(0, 6).map(photo => {
      const image = new Image();
      image.alt = '';
      image.decoding = 'async';
      image.src = photo.thumb;
      return image;
    });
    // First 4 Selected mids, low priority, while the preloader runs.
    selected.slice(0, 4).forEach(photo => prefetch(photo.mid));
    const frame = $('.preloader-frame');
    const count = $('#loader-number');
    const letters = $$('.preloader-mark span');
    // The preloader ends when the hero image and the first 6 trail thumbs are decoded; no minimum time.
    const assets = [heroImage, ...frames];
    let done = 0, ready = false, shown = 0, active = -1;
    const loaded = assets.map(image => loadImage(image).then(() => { done++; }));
    Promise.all(loaded).then(() => { ready = true; });
    const cap = visited ? 2000 : 6000;
    setTimeout(() => { ready = true; }, cap);
    setTimeout(finish, cap + 1500);
    const start = performance.now();
    const burst = now => {
      if (loader.hidden) return;
      // Eased counter that follows real progress and never goes backwards.
      const target = ready ? 100 : Math.min(92, 92 * done / assets.length);
      shown = Math.max(shown, shown + (target - shown) * (ready ? .5 : .12));
      if (ready && shown > 99) shown = 100;
      count.textContent = pad(Math.floor(shown));
      letters.forEach((letter, i) => letter.classList.toggle('on', shown / 100 >= .12 + i * .25));
      const index = Math.max(0, Math.floor((now - start) / 90)) % frames.length;
      if (active !== index) {
        active = index;
        frame.style.backgroundImage = lqip(heroPhotos[index]);
        frame.replaceChildren(frames[index]);
      }
      if (shown < 100) {
        requestAnimationFrame(burst);
      } else {
        gsap.timeline({ onComplete: finish })
          .to(frame, { clipPath: 'circle(0% at 50% 50%)', duration: visited ? .13 : .22, ease: 'power2.in' })
          .to(loader, {
            clipPath: 'polygon(0 0, 100% 0, 100% 31%, 0 73%)',
            duration: visited ? .105 : .18,
            ease: 'power2.in'
          })
          .to(loader, {
            clipPath: 'polygon(0 0, 100% 0, 100% 0, 0 0)',
            duration: visited ? .115 : .2,
            ease: 'power2.out'
          });
      }
    };
    requestAnimationFrame(burst);
  }

  function setupHeroTrail() {
    const trail = $('.hero-trail');
    const pool = Array.from({ length: motion && heroPhotos.length ? 8 : 0 }, () => {
      const frame = elt('div', 'trail-frame');
      const image = new Image();
      image.alt = '';
      image.decoding = 'async';
      frame.append(image);
      trail.append(frame);
      return { frame, image };
    });
    let last, current = 0, spot = 0, pending, lastMove = 0;
    const draw = (x, y, rect) => {
      heroCoords.textContent = `X ${clamp(0, 1, x / rect.width).toFixed(3)}  Y ${clamp(0, 1, y / rect.height).toFixed(3)}`;
      if (!pool.length || !trailReady || (last && Math.hypot(x - last.x, y - last.y) < 90)) return;
      last = { x, y };
      const photo = heroPhotos[current++ % heroPhotos.length];
      const layer = pool[spot++ % pool.length];
      layer.animation?.kill();
      layer.frame.style.left = `${x}px`;
      layer.frame.style.top = `${y}px`;
      layer.frame.style.zIndex = spot;
      layer.frame.style.backgroundImage = lqip(photo);
      layer.image.src = photo.thumb;
      const rotation = (Math.random() - .5) * 22;
      const transform = { xPercent: -50, yPercent: -50 };
      gsap.set(layer.frame, { ...transform, scale: .6, opacity: 0, rotation });
      layer.animation = gsap.timeline()
        .to(layer.frame, { scale: 1, opacity: 1, duration: .23, ease: 'back.out(1.45)' })
        .to(layer.frame, { scale: .76, opacity: 0, rotate: rotation + 5, duration: .37, ease: 'power2.in' }, .69);
      heroSeries.textContent = seriesLine(photo);
    };
    heroStage.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      lastMove = performance.now();
      const scheduled = pending;
      pending = event;
      if (scheduled) return;
      requestAnimationFrame(() => {
        const rect = heroStage.getBoundingClientRect();
        draw(pending.clientX - rect.left, pending.clientY - rect.top, rect);
        pending = null;
      });
    });
    heroStage.addEventListener('pointerleave', () => { last = undefined; });
    // Touch: pointermove is cancelled once the browser starts scrolling, so follow the finger via touchmove.
    const follow = event => {
      const t = event.touches[0]; if (!t) return;
      lastMove = performance.now();
      const rect = heroStage.getBoundingClientRect();
      draw(t.clientX - rect.left, t.clientY - rect.top, rect);
    };
    heroStage.addEventListener('touchstart', event => { last = undefined; follow(event); }, { passive: true });
    heroStage.addEventListener('touchmove', follow, { passive: true });
    if (!motion) return;
    // Auto-play along a Lissajous path on touch devices and whenever the pointer has been idle for 2.5 s.
    let visible = false;
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(heroStage);
    gsap.ticker.add(time => {
      if (!visible || !trailReady || performance.now() - lastMove < 2500) return;
      const rect = heroStage.getBoundingClientRect();
      draw(rect.width * (.5 + .33 * Math.sin(time * .87)), rect.height * (.49 + .25 * Math.sin(time * 1.18 + .6)), rect);
    });
    const heroScroll = gsap.timeline({ scrollTrigger: { trigger: hero, start: 'top top', end: 'bottom top', scrub: .55 } });
    heroScroll.to('.hero-copy', { scale: .85, filter: 'blur(2.5px)', yPercent: 10, ease: 'none' }, 0);
    heroScroll.to('.hero-scenery img', { scale: 1.12, yPercent: 7, ease: 'none' }, 0);
    heroScroll.to('.bracket', { x: i => i % 2 ? 40 : -40, y: i => i < 2 ? -40 : 40, opacity: 0, ease: 'none' }, 0);
    heroScroll.to('.reticle, .hero-meta-top', { opacity: 0, ease: 'none', duration: .42 }, 0);
  }

  function setupManifesto() {
    if (!motion) return;
    const manifesto = $('.manifesto-text');
    SplitText.create(manifesto, {
      type: 'chars', autoSplit: true,
      onSplit: self => gsap.from(self.chars, {
        opacity: .12, stagger: .028, ease: 'none',
        scrollTrigger: { trigger: manifesto, start: 'top 82%', end: 'bottom 42%', scrub: .54 }
      })
    });
  }

  function setupMarquee() {
    const rails = $$('.marquee-rail');
    rails.forEach(rail => {
      const group = elt('div', 'marquee-group');
      chapters.forEach(({ titleEn, title }) => group.append(
        elt('span', '', titleEn), elt('i', 'marquee-star', '✦'), elt('span', 'marquee-zh', title), elt('i', 'marquee-star', '✦')
      ));
      rail.append(group, group.cloneNode(true));
    });
    if (!motion) return;
    let active = false;
    let direction = 1, speed = 0, previous = window.scrollY;
    const rows = rails.map((rail, index) => ({
      width: rail.firstChild.offsetWidth, x: index ? -rail.firstChild.offsetWidth * .56 : 0,
      setX: gsap.quickSetter(rail, 'x', 'px'), setSkew: gsap.quickSetter(rail, 'skewX', 'deg')
    }));
    const measure = () => rows.forEach((row, i) => { row.width = rails[i].firstChild.offsetWidth; });
    document.fonts.ready.then(measure);
    window.addEventListener('resize', measure, { passive: true });
    ScrollTrigger.create({ trigger: '.marquee', start: 'top bottom', end: 'bottom top', onToggle: self => { active = self.isActive; } });
    gsap.ticker.add((_, delta) => {
      const y = window.scrollY;
      const difference = y - previous;
      previous = y;
      if (Math.abs(difference) > .25) direction = Math.sign(difference);
      if (!active) return;
      const dt = Math.min(50, delta) / 1000;
      speed += (clamp(0, 345, Math.abs(difference) * 26) - speed) * Math.min(1, dt * 5);
      rows.forEach((row, i) => {
        const sign = direction * (i ? 1 : -1);
        row.x = gsap.utils.wrap(-row.width, 0, row.x + sign * (37 + speed) * dt);
        row.setX(row.x);
        row.setSkew(sign * speed * .032);
      });
    });
  }

  function setupScrambles() {
    if (!motion) return;
    const glyphs = '0123456789@+×/—⌗░光影像';
    $$('[data-scramble]').forEach(label => {
      const original = label.textContent;
      const target = Array.from(original);
      label.setAttribute('aria-label', original);
      const enter = trigger => {
        const rect = label.getBoundingClientRect();
        if (label.closest('.is-hidden') || rect.bottom <= 0 || rect.top >= innerHeight) return;
        trigger.kill();
        const state = { progress: 0 };
        let frame = -1;
        gsap.to(state, {
          progress: 1, duration: .67, ease: 'none',
          onUpdate: () => {
            const next = Math.floor(state.progress * 26);
            if (next === frame) return;
            frame = next;
            label.textContent = target.map((char, i) => i < target.length * state.progress || char === ' '
              ? char : glyphs[Math.floor(Math.random() * glyphs.length)]).join('');
          },
          onComplete: () => { label.textContent = original; }
        });
      };
      ScrollTrigger.create({ trigger: label, start: 'top 89%', end: 'bottom top', onEnter: enter, onEnterBack: enter });
    });
  }

  const journeys = $('#series');
  const track = $('.journey-track');
  const journeyTicks = $('.journey-ticks');
  const journeyFill = gsap.quickSetter($('.journey-progress i'), 'scaleX');
  const tones = $$('.journey-tone');
  const panels = [], ticks = [];
  let journeyTrigger, activeJourney = -1, activeTone = 0;

  function updateJourney(index, progress, animated = motion) {
    journeyFill(progress);
    if (index === activeJourney) return;
    // Pinned track: warm the next panel's cover before it slides in.
    const upcomingCover = panels[index + 1] && $('img', panels[index + 1]);
    if (upcomingCover?.dataset.src) prefetch(upcomingCover.dataset.src);
    if (activeJourney >= 0) ticks[activeJourney].removeAttribute('aria-current');
    ticks[index].setAttribute('aria-current', 'true');
    activeJourney = index;
    const old = tones[activeTone];
    const next = tones[activeTone = 1 - activeTone];
    next.style.setProperty('--tone', chapters[index].tone);
    gsap.to(old, { opacity: 0, duration: animated ? .62 : 0, overwrite: true });
    gsap.to(next, { opacity: .84, duration: animated ? .62 : 0, overwrite: true });
  }

  function buildJourneys() {
    chapters.forEach((chapter, index) => {
      const collection = byChapter.get(chapter.id);
      const cover = collection.find(photo => photo.tags.includes('cover'));
      const companions = collection.filter(photo => photo !== cover);
      const panel = elt('article', 'journey-panel');
      panel.dataset.chapterPanel = chapter.id;
      panel.style.setProperty('--panel-tone', chapter.tone);
      const outline = elt('div', 'panel-en', chapter.en);
      outline.setAttribute('aria-hidden', 'true');
      const copy = elt('div', 'panel-copy');
      const meta = elt('p', 'panel-meta');
      meta.append(elt('span', '', `${chapter.zh} · ${chapter.en} · ${chapter.date}`));
      const titleEn = elt('p', 'panel-name-en', chapter.titleEn);
      titleEn.lang = 'en';
      const go = elt('span', 'panel-go', '进入系列 →');
      go.setAttribute('aria-hidden', 'true');
      copy.append(elt('span', 'panel-index', `${pad(index + 1, 2)} / ${pad(chapters.length, 2)}`),
        elt('h3', 'panel-name', chapter.title), titleEn, meta, elt('p', 'panel-statement', chapter.statement), go);
      const open = button('panel-link');
      open.setAttribute('aria-label', `进入系列：${chapter.title}`);
      open.addEventListener('click', event => {
        const rect = open.getBoundingClientRect();
        const point = event.detail ? { x: event.clientX, y: event.clientY } : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        openSeriesRoute(chapter.id, point, open);
      });
      open.addEventListener('focus', () => {
        if (journeyTrigger && open.matches(':focus-visible')) scrollPanel(index, true);
      });
      panel.append(outline);
      [cover, ...companions.slice(0, 2)].forEach((photo, i) => {
        if (!photo) return;
        const frame = elt('figure', `panel-frame ${['panel-cover', 'panel-detail-a', 'panel-detail-b'][i]}`);
        frame.style.backgroundImage = lqip(photo);
        const image = photoImage(photo);
        // Native lazy; src is only assigned once #series is ~1.5 viewports away (observer below).
        image.dataset.src = photo.thumb;
        frame.append(image);
        panel.append(frame);
      });
      panel.append(copy, open);
      panels.push(panel);
      track.append(panel);
      const tick = button('journey-tick');
      tick.append(elt('i'), elt('span', '', chapter.title));
      tick.addEventListener('click', () => scrollPanel(index, !motion));
      ticks.push(tick);
      journeyTicks.append(tick);
    });
    if (chapters.length) updateJourney(0, 0, false);
    new IntersectionObserver((entries, observer) => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      observer.disconnect();
      $$('img[data-src]', track).forEach(image => { image.src = image.dataset.src; });
    }, { rootMargin: `${Math.round(innerHeight * 1.5)}px 0px` }).observe(journeys);
  }

  function setupJourneys() {
    if (!motion || !chapters.length) return;
    const distance = () => panels.at(-1).offsetLeft - panels[0].offsetLeft;
    const media = gsap.matchMedia();
    media.add({ all: 'all', desktop: 'all' }, ({ conditions }) => {
      if (conditions.desktop) {
        journeys.classList.add('horizontal');
        const horizontal = gsap.to(track, { x: () => -distance(), ease: 'none' });
        horizontal.eventCallback('onUpdate', () => {
          const progress = horizontal.progress();
          updateJourney(Math.round(progress * (panels.length - 1)), progress);
        });
        journeyTrigger = ScrollTrigger.create({
          animation: horizontal, trigger: journeys, start: 'top top', end: () => `+=${distance() * .69}`,
          pin: true, scrub: .52, invalidateOnRefresh: true, anticipatePin: 1
        });
        panels.forEach(panel => {
          $$('.panel-frame img', panel).forEach((img, i) => gsap.fromTo(img,
            { xPercent: -[5.3, 8, 3][i] }, {
              xPercent: [5.3, 8, 3][i], ease: 'none',
              scrollTrigger: { trigger: panel, containerAnimation: horizontal, start: 'left right', end: 'right left', scrub: true }
            }
          ));
        });
      } else {
        panels.forEach((panel, index) => {
          gsap.from($('.panel-copy', panel), {
            opacity: 0, y: 22, duration: .68, ease: 'power3.out',
            scrollTrigger: { trigger: panel, start: 'top 88%', once: true }
          });
          gsap.from($('.panel-cover', panel), {
            clipPath: 'inset(10% 0 0 0)', duration: .84, ease: 'power3.out',
            scrollTrigger: { trigger: panel, start: 'top 91%', once: true }
          });
          ScrollTrigger.create({
            trigger: panel, start: 'top 54%', end: 'bottom 54%',
            onToggle: self => { if (self.isActive) updateJourney(index, index / Math.max(1, panels.length - 1)); }
          });
        });
      }
      requestRefresh();
      return () => {
        journeyTrigger = undefined;
        journeys.classList.remove('horizontal');
      };
    });
  }

  function scrollPanel(index, immediate) {
    if (journeyTrigger) {
      const progress = index / Math.max(1, panels.length - 1);
      const target = journeyTrigger.start + (journeyTrigger.end - journeyTrigger.start) * progress;
      scrollTo(target, immediate);
      if (immediate) journeyTrigger.getTween()?.progress(1);
    } else {
      scrollTo(pageTop(panels[index]) - $('.site-header').offsetHeight - 8, immediate);
      if (!motion) updateJourney(index, index / Math.max(1, panels.length - 1), false);
    }
  }

  const gallery = $('.gallery');
  const filters = $('.filters');
  const chips = $('.filter-chips');
  const filterScroll = $('.filter-scroll');
  const underline = $('.filter-underline');
  const chipById = new Map();
  const galleryGroups = new Map();
  const tiles = [];
  let visibleTiles = tiles;
  let filter = '', filterFx;

  function buildGallery() {
    [['', '全部', photos], ...chapters.map(chapter => [chapter.id, chapter.title, byChapter.get(chapter.id)])]
      .forEach(([id, label, collection]) => {
        const chip = button('filter-chip', label);
        chip.dataset.filter = id;
        chip.setAttribute('aria-pressed', String(id === filter));
        chip.addEventListener('click', () => setFilter(id));
        chipById.set(id, chip);
        chips.append(chip);
      });
    chapters.forEach((chapter, index) => {
      const header = elt('header', 'chapter-header');
      header.dataset.chapterHeader = chapter.id;
      const name = elt('h3', 'chapter-name', chapter.title);
      const english = elt('span', 'chapter-en', `— ${chapter.en}, ${chapter.date}`);
      english.lang = 'en';
      header.append(name, english);
      const chapterTiles = byChapter.get(chapter.id).map(photo => buildTile(photo, chapter));
      // Phones: the "all" view shows a few per series; this button opens the full series filter.
      const more = elt('button', 'chapter-more', '查看整个系列 →');
      more.type = 'button';
      more.addEventListener('click', () => setFilter(chapter.id));
      galleryGroups.set(chapter.id, { header, tiles: chapterTiles, more });
      gallery.append(header, ...chapterTiles.map(tile => tile.figure), more);
    });
  }

  function buildTile(photo, chapter) {
    const figure = elt('figure', `tile${motion ? ' is-pending' : ''}`);
    figure.dataset.photoId = photo.id;
    const hit = button('tile-hit');
    const crop = elt('span', 'tile-crop');
    const reveal = elt('span', 'tile-reveal');
    const plane = elt('span', 'tile-plane');
    const fallback = elt('span', 'tile-fallback');
    fallback.style.backgroundImage = lqip(photo);
    const image = photoImage(photo, 'tile-image', imageAlt(photo));
    image.addEventListener('load', () => figure.classList.add('is-loaded'), { once: true });
    plane.append(fallback, image);
    reveal.append(plane);
    crop.append(reveal);
    hit.append(crop);
    hit.setAttribute('aria-label', `打开照片 · ${imageAlt(photo)}`);
    const caption = elt('figcaption', 'tile-caption');
    caption.append(elt('span', 'tile-title', seriesLine(photo)));
    figure.append(hit, caption);
    const tile = { photo, figure, hit, image, aspect: photo.w / photo.h, inIndex: true };
    tiles.push(tile);
    hit.addEventListener('click', () => openViewer(tile, visibleTiles));
    if (motion && fine) addTilt(hit, plane);
    return tile;
  }

  function addTilt(hit, plane) {
    let tiltX, tiltY;
    hit.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') return;
      tiltX ??= gsap.quickTo(plane, 'rotationX', { duration: .35, ease: 'power3.out' });
      tiltY ??= gsap.quickTo(plane, 'rotationY', { duration: .35, ease: 'power3.out' });
      const rect = hit.getBoundingClientRect();
      tiltX((.5 - (event.clientY - rect.top) / rect.height) * 12);
      tiltY(((event.clientX - rect.left) / rect.width - .5) * 12);
    });
    hit.addEventListener('pointerleave', () => { tiltX?.(0); tiltY?.(0); });
  }

  function layoutTiles() {
    const { width } = gallery.getBoundingClientRect();
    const target = innerWidth >= 1400 ? 220 : innerWidth >= 1000 ? 200 : innerWidth >= 560 ? 170 : 120;
    const gap = parseFloat(getComputedStyle(gallery).getPropertyValue('--tile-gap'));
    let top = 0;
    const placeTile = ({ photo, figure, image }, left, w, h) => {
      Object.assign(figure.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });
      image.sizes = `${w}px`;
      if (!image.srcset) setPhotoSources(image, photo);
    };
    // Phones, "all" view: each series shows only its first 2 *full* rows (a capped half row looks broken);
    // the rest sits behind the "查看整个系列" button.
    const maxRows = !filter && innerWidth < 700 ? 2 : Infinity;
    for (const [id, { header, tiles, more }] of galleryGroups) {
      tiles.forEach(({ figure }) => figure.classList.remove('is-capped'));
      more.hidden = true;
      if (filter && filter !== id) continue;
      let capped = false;
      header.style.top = `${top}px`;
      top += header.offsetHeight + gap;
      // Break into rows first so a lone leftover tile can join the previous row instead of dangling.
      const rowsOut = [];
      let row = [], aspects = 0;
      for (const [i, tile] of tiles.entries()) {
        if (rowsOut.length >= maxRows) {
          capped = true;
          tiles.slice(i).forEach(({ figure }) => figure.classList.add('is-capped'));
          row = [];
          break;
        }
        row.push(tile);
        aspects += tile.aspect;
        if (aspects * target + (row.length - 1) * gap >= width) { rowsOut.push(row); row = []; aspects = 0; }
      }
      let tail = null;
      if (row.length === 1 && rowsOut.length) rowsOut[rowsOut.length - 1].push(row[0]);
      else if (row.length) tail = row;
      const placeRow = (r, height) => {
        let left = 0;
        for (const tile of r) {
          const w = height * tile.aspect;
          placeTile(tile, left, w, height);
          left += w + gap;
        }
        top += height + gap;
      };
      for (const r of rowsOut) {
        const sum = r.reduce((n, t) => n + t.aspect, 0);
        placeRow(r, (width - (r.length - 1) * gap) / sum);
      }
      if (tail) placeRow(tail, target);
      more.hidden = !capped;
      if (capped) { more.style.top = `${top}px`; top += more.offsetHeight + gap; }
    }
    gallery.style.height = `${Math.max(0, top - gap)}px`;
  }

  function moveUnderline(animate = false, center = false) {
    const chip = chipById.get(filter);
    gsap.to(underline, { x: chip.offsetLeft, scaleX: chip.offsetWidth, duration: animate && motion ? .38 : 0, ease: 'power3.out', overwrite: true });
    if (center) {
      const left = chip.offsetLeft - (filterScroll.clientWidth - chip.offsetWidth) / 2;
      filterScroll.scrollTo({ left, behavior: motion ? 'smooth' : 'instant' });
    }
  }

  function revealTiles(figures, animate = true) {
    const pending = figures.filter(figure => figure.classList.contains('is-pending') && !figure.classList.contains('is-hidden'));
    if (!pending.length) return;
    pending.forEach(figure => figure.classList.remove('is-pending'));
    if (!motion || !animate) return;
    gsap.fromTo(pending.map(figure => $('.tile-crop', figure)),
      { clipPath: 'inset(100% 0 0 0)' },
      { clipPath: 'inset(0% 0 0 0)', duration: .78, stagger: .07, ease: 'power4.out', clearProps: 'clipPath' });
    gsap.from(pending.map(figure => $('.tile-reveal', figure)), {
      scale: 1.25, duration: .96, stagger: .07, ease: 'power3.out', clearProps: 'transform'
    });
  }

  function revealInView() {
    if (!motion) return;
    const entering = [];
    visibleTiles.forEach(({ figure }) => {
      if (!figure.classList.contains('is-pending')) return;
      const rect = figure.getBoundingClientRect();
      if (rect.top < innerHeight * .96 && rect.bottom > 0) entering.push(figure);
    });
    revealTiles(entering);
  }

  function setupGalleryReveals() {
    if (!motion || !tiles.length) return;
    ScrollTrigger.batch(tiles.map(tile => tile.figure), {
      start: 'top 94%', interval: .07, batchMax: 8,
      onEnter: batch => revealTiles(batch), onEnterBack: batch => revealTiles(batch)
    });
  }

  function setFilter(id, stayInWorks = true) {
    if (!chipById.has(id) || filter === id) return;
    filterFx?.progress(1);
    if (stayInWorks && gallery.getBoundingClientRect().top < $('.site-header').offsetHeight) {
      scrollTo(pageTop($('#index')), true);
    }
    const oldState = motion ? Flip.getState([...gallery.children]) : null;
    chipById.get(filter).setAttribute('aria-pressed', 'false');
    filter = id;
    chipById.get(id).setAttribute('aria-pressed', 'true');
    visibleTiles = filter ? galleryGroups.get(filter).tiles : tiles;
    for (const [chapter, { header, tiles }] of galleryGroups) {
      const show = !filter || chapter === filter;
      header.classList.toggle('is-hidden', !show);
      header.setAttribute('aria-hidden', String(!show));
      tiles.forEach(({ figure, hit }) => {
        figure.classList.toggle('is-hidden', !show);
        figure.setAttribute('aria-hidden', String(!show));
        hit.tabIndex = show ? 0 : -1;
      });
    }
    layoutTiles();
    moveUnderline(true, true);
    lenis?.resize();
    if (oldState) {
      filterFx = Flip.from(oldState, {
        duration: .62, scale: true, absoluteOnLeave: true, prune: true, stagger: .012, ease: 'power3.inOut',
        onEnter: elements => gsap.fromTo(elements, { opacity: 0, scale: .94 }, { opacity: 1, scale: 1, duration: .43, stagger: .015, clearProps: 'opacity,transform' }),
        onLeave: elements => gsap.to(elements, { opacity: 0, scale: .93, duration: .27 }),
        onComplete: requestRefresh
      });
    }
    requestRefresh();
  }

  const view = $('.series-view');
  const svBody = $('.sv-body');
  const svClose = $('.sv-close');
  const svCurtain = $('.sv-curtain');
  let seriesOpen = false;
  const viewer = $('.viewer');
  const mediaStage = $('.viewer-stage');
  const viewerMedia = $('.viewer-media');
  const viewerImage = $('.viewer-image');
  const prev = $('.viewer-prev');
  const next = $('.viewer-next');
  const close = $('.viewer-close');
  const strip = $('.viewer-strip');
  const viewerUI = $$('.viewer-ui', viewer);
  const cursor = $('.cursor');
  let viewerTiles = [], viewerThumbs = [], viewerIndex = 0, viewerTarget = 0, viewerFx;
  let viewerClosing = false, downloadStamp = 0;

  function resizeViewer(photo = viewerTiles[viewerIndex]?.photo) {
    if (!photo || !viewer.open) return;
    const scale = Math.min(mediaStage.clientWidth / photo.w, mediaStage.clientHeight / photo.h);
    viewerMedia.style.width = `${photo.w * scale}px`;
    viewerMedia.style.height = `${photo.h * scale}px`;
  }

  function setViewerPhoto(index, center = true) {
    const atStart = index === 0, atEnd = index === viewerTiles.length - 1;
    const focused = document.activeElement;
    const focusThumb = focused === viewerThumbs[viewerIndex] ||
      (atStart && focused === prev) || (atEnd && focused === next);
    viewerThumbs[viewerIndex]?.removeAttribute('aria-current');
    if (viewerThumbs[viewerIndex]) viewerThumbs[viewerIndex].tabIndex = -1;
    viewerIndex = index;
    const { photo } = viewerTiles[index];
    const chapter = idToChapter.get(photo.ch);
    viewer.style.setProperty('--viewer-tone', chapter.tone);
    viewerImage.alt = imageAlt(photo);
    // Show the 1920 right away when it is already cached; otherwise the 960 thumb.
    const cachedMid = new Image();
    cachedMid.src = photo.mid;
    viewerImage.src = cachedMid.complete && cachedMid.naturalWidth ? photo.mid : photo.thumb;
    viewerMedia.style.background = `center / contain no-repeat ${lqip(photo)}`;
    resizeViewer(photo);
    const stamp = ++downloadStamp;
    const full = new Image();
    full.src = photo.src;
    full.decode().then(() => {
      if (viewer.open && !viewerClosing && stamp === downloadStamp) viewerImage.src = photo.src;
      // Prefetch the neighbours' 3840 once this one is in.
      if (stamp === downloadStamp) [-1, 1].forEach(d => { const n = viewerTiles[index + d]; if (n) prefetch(n.photo.src); });
    }).catch(() => {});
    $('#viewer-count').textContent = `${pad(index + 1)} / ${pad(viewerTiles.length)}`;
    $('#viewer-title').textContent = `${seriesLine(photo)}`;
    $('#viewer-exif').textContent = exifText(photo.exif);
    const thumb = viewerThumbs[index];
    thumb.tabIndex = 0;
    thumb.setAttribute('aria-current', 'true');
    if (focusThumb) thumb.focus({ preventScroll: true });
    prev.disabled = atStart;
    next.disabled = atEnd;
    strip.scrollTo({
      left: thumb.offsetLeft - (strip.clientWidth - thumb.offsetWidth) / 2,
      behavior: center && motion && !focusThumb ? 'smooth' : 'instant'
    });
  }

  function openViewer(tile, list) {
    if (viewer.open) return;
    filterFx?.progress(1);
    revealTiles([tile.figure], false);
    viewerTiles = list.slice();
    viewerTarget = viewerTiles.indexOf(tile);
    if (viewerTarget < 0) return;
    const origin = Flip.getElementState(tile.hit);
    viewerThumbs = viewerTiles.map(({ photo }, index) => {
      const thumb = button('viewer-thumb');
      thumb.tabIndex = -1;
      thumb.setAttribute('aria-label', `${pad(index + 1)} · ${imageAlt(photo)}`);
      const image = photoImage(photo);
      image.style.backgroundImage = lqip(photo);
      image.src = photo.thumb;
      thumb.append(image);
      thumb.addEventListener('click', () => goToPhoto(index));
      return thumb;
    });
    strip.replaceChildren(...viewerThumbs);
    viewer.showModal();
    root.classList.add('viewer-open');
    lenis?.stop();
    viewer.append(cursor);
    setViewerPhoto(viewerTarget, false);
    close.focus({ preventScroll: true });
    if (motion) {
      const start = Flip.fit(viewerMedia, origin, { scale: true, getVars: true });
      viewerFx = gsap.timeline()
        .fromTo(viewerMedia, { ...start, opacity: 1 }, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, skewX: 0, duration: .62, ease: 'power3.inOut', clearProps: 'transform' }, 0)
        .fromTo(viewer, { '--viewer-shade-opacity': 0 }, { '--viewer-shade-opacity': 1, duration: .46, ease: 'power2.out' }, 0)
        .fromTo(viewerUI, { opacity: 0 }, { opacity: 1, duration: .32, clearProps: 'opacity' }, .23);
    }
  }

  function goToPhoto(index) {
    if (viewerClosing || index < 0 || index >= viewerTiles.length || index === viewerTarget) return;
    const direction = index > viewerTarget ? 1 : -1;
    viewerTarget = index;
    viewerFx?.progress(1);
    if (!motion) {
      setViewerPhoto(index);
      return;
    }
    viewerFx = gsap.timeline()
      .to(viewerMedia, { x: -34 * direction, opacity: 0, skewX: direction * 4, duration: .16, ease: 'power2.in' })
      .call(() => setViewerPhoto(index))
      .fromTo(viewerMedia, { x: 42 * direction, opacity: 0, skewX: -direction * 4 }, {
        x: 0, opacity: 1, skewX: 0, duration: .33, ease: 'power3.out', immediateRender: false, clearProps: 'transform,opacity'
      });
  }

  function closeViewer() {
    if (!viewer.open || viewerClosing) return;
    viewerClosing = true;
    viewerFx?.progress(1);
    const tile = viewerTiles[viewerIndex];
    const rect = tile.figure.getBoundingClientRect();
    const siteHeader = $('.site-header');
    const sticky = tile.inIndex ? filters : null;
    const visibleTop = Math.max(0, siteHeader.getBoundingClientRect().bottom, sticky?.getBoundingClientRect().bottom ?? 0);
    if (!tile.overlay && (rect.bottom <= visibleTop || rect.top >= innerHeight)) {
      scrollTo(pageTop(tile.figure) - siteHeader.offsetHeight - (sticky?.offsetHeight ?? 0) - 12, true, true);
    }
    revealTiles([tile.figure], false);
    const finish = () => {
      viewer.close();
      document.body.append(cursor);
      root.classList.remove('viewer-open');
      if (!seriesOpen) lenis?.start();
      viewer.style.removeProperty('--viewer-shade-opacity');
      gsap.set([viewerMedia, ...viewerUI], { clearProps: 'transform,opacity' });
      viewerImage.removeAttribute('src');
      viewerMedia.style.background = '';
      strip.replaceChildren();
      tile.hit.focus({ preventScroll: true });
      viewerTiles = [];
      viewerThumbs = [];
      viewerClosing = false;
    };
    if (!motion) {
      finish();
      return;
    }
    const end = Flip.fit(viewerMedia, tile.hit, { scale: true, getVars: true });
    viewerFx = gsap.timeline({ onComplete: finish })
      .to(viewerUI, { opacity: 0, duration: .17 }, 0)
      .to(viewer, { '--viewer-shade-opacity': 0, duration: .42, ease: 'power2.inOut' }, 0)
      .to(viewerMedia, { ...end, duration: .5, ease: 'power3.inOut' }, 0);
  }

  prev.addEventListener('click', () => goToPhoto(viewerTarget - 1));
  next.addEventListener('click', () => goToPhoto(viewerTarget + 1));
  close.addEventListener('click', closeViewer);
  viewer.addEventListener('cancel', event => { event.preventDefault(); closeViewer(); });
  viewer.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); closeViewer(); }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      goToPhoto(viewerTarget + (event.key === 'ArrowLeft' ? -1 : 1));
    }
    if (event.key !== 'Tab') return;
    const focusable = $$('button:not(:disabled)', viewer).filter(node => node.tabIndex >= 0);
    const first = focusable[0], last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  viewer.addEventListener('wheel', event => {
    event.preventDefault();
    if (strip.contains(event.target)) strip.scrollLeft += event.deltaX || event.deltaY;
  }, { passive: false });
  let swipe;
  mediaStage.addEventListener('pointerdown', event => {
    if (event.pointerType === 'mouse') return;
    swipe = { x: event.clientX, y: event.clientY, id: event.pointerId };
    mediaStage.setPointerCapture(event.pointerId);
  });
  mediaStage.addEventListener('pointerup', event => {
    if (!swipe || swipe.id !== event.pointerId) return;
    const dx = event.clientX - swipe.x, dy = event.clientY - swipe.y;
    if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.25) goToPhoto(viewerTarget + (dx < 0 ? 1 : -1));
    swipe = undefined;
  });
  mediaStage.addEventListener('pointercancel', () => { swipe = undefined; });

  // ---------- Selected: editorial, staggered 12-column layout ----------
  const selTiles = [];
  function buildSelected() {
    const grid = $('.sel-grid');
    const offsets = [0, 9, 3, 14, 6, 11];
    // Phones get half the set: single column makes 18 frames ~7 screens of scrolling.
    (matchMedia('(max-width: 700px)').matches ? selected.slice(0, 9) : selected).forEach((photo, i) => {
      const large = i % 2 === 0, portrait = photo.w / photo.h < .9;
      const span = large ? (portrait ? 5 : 7) : (portrait ? 3 : 4);
      const k = i >> 1;
      const start = large ? (k % 2 ? 13 - span : 1) : (k % 2 ? (k % 4 === 1 ? 2 : 1) : 13 - span - (k % 4 === 0 ? 1 : 0));
      const figure = elt('figure', 'sel-item');
      figure.style.setProperty('--col', `${start} / span ${span}`);
      figure.style.setProperty('--row', k + 1);
      figure.style.setProperty('--dy', `${large ? (k % 3 === 1 ? 6 : 0) : offsets[k % offsets.length]}vw`);
      const hit = button('sel-hit');
      hit.setAttribute('aria-label', `查看 · ${seriesLine(photo)}`);
      const frame = elt('span', `sel-frame${motion ? ' is-pending' : ''}`);
      frame.style.setProperty('--ar', photo.w / photo.h);
      frame.style.backgroundImage = lqip(photo);
      const plane = elt('span', 'sel-plane');
      const image = photoImage(photo, 'sel-img', imageAlt(photo));
      image.sizes = `(max-width: 700px) 100vw, ${Math.round(span / 12 * 100)}vw`;
      setPhotoSources(image, photo);
      if (i < 2) image.removeAttribute('loading'); // first two Selected frames load with the page, the rest lazily
      plane.append(image);
      frame.append(plane);
      hit.append(frame);
      const caption = elt('figcaption', 'sel-cap');
      caption.append(elt('b', '', pad(i + 1, 2)), elt('span', '', seriesLine(photo)));
      figure.append(hit, caption);
      let ghost;
      if (i % 5 === 2) {
        ghost = elt('span', 'sel-ghost', i % 10 === 2 ? pad(i + 1, 2) : idToChapter.get(photo.ch).titleEn);
        ghost.setAttribute('aria-hidden', 'true');
        ghost.style.setProperty('--gx', large ? '-10%' : '-40%');
        figure.prepend(ghost);
      }
      const tile = { photo, figure, hit, image };
      selTiles.push(tile);
      hit.addEventListener('click', () => openViewer(tile, selTiles));
      grid.append(figure);
      if (!motion) return;
      ScrollTrigger.create({
        trigger: figure, start: 'top 88%', once: true,
        onEnter: () => {
          frame.classList.remove('is-pending');
          gsap.fromTo(frame, { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', duration: 1, ease: 'power4.out', clearProps: 'clipPath' });
          gsap.from(plane, { scale: 1.2, duration: 1.3, ease: 'power3.out', clearProps: 'transform' });
        }
      });
      gsap.fromTo(image, { yPercent: -8 }, {
        yPercent: 8, ease: 'none',
        scrollTrigger: { trigger: frame, start: 'top bottom', end: 'bottom top', scrub: true }
      });
      if (ghost) gsap.fromTo(ghost, { xPercent: -10 }, {
        xPercent: 10, ease: 'none',
        scrollTrigger: { trigger: figure, start: 'top bottom', end: 'bottom top', scrub: true }
      });
    });
  }

  // ---------- About: works list with floating cover ----------
  const coverOf = id => {
    const list = byChapter.get(id);
    return list.find(photo => photo.tags.includes('cover')) ?? list[0];
  };
  function buildWorks() {
    const list = $('.works-list');
    chapters.forEach(chapter => {
      const row = elt('a', 'work-row');
      row.href = `#/series/${chapter.id}`;
      const titleEn = elt('i', '', chapter.titleEn);
      titleEn.lang = 'en';
      row.append(elt('b', '', chapter.title), titleEn, elt('span', '', chapter.en), elt('span', '', chapter.date));
      const item = elt('li');
      item.append(row);
      list.append(item);
    });
    if (!motion || !fine) return;
    const peek = elt('div', 'work-peek');
    peek.setAttribute('aria-hidden', 'true');
    const image = new Image();
    image.alt = '';
    peek.append(image);
    document.body.append(peek);
    let x = 0, y = 0, px = 0, py = 0, shown = false;
    list.addEventListener('pointermove', event => { x = event.clientX; y = event.clientY; }, { passive: true });
    gsap.ticker.add(() => {
      if (!shown) return;
      px += (x - px) * .14;
      py += (y - py) * .14;
      gsap.set(peek, { x: px + 28, y: py, yPercent: -50, rotation: clamp(-9, 9, (x - px) * .12) });
    });
    $$('.work-row', list).forEach((row, index) => {
      row.addEventListener('pointerenter', event => {
        const cover = coverOf(chapters[index].id);
        image.src = cover.thumb;
        peek.style.backgroundImage = lqip(cover);
        peek.style.width = cover.w >= cover.h ? '260px' : '170px';
        peek.style.aspectRatio = `${cover.w} / ${cover.h}`;
        if (!shown) { px = x = event.clientX; py = y = event.clientY; shown = true; }
        gsap.fromTo(peek, { clipPath: 'inset(100% 0 0 0)', opacity: 1 }, { clipPath: 'inset(0% 0 0 0)', duration: .45, ease: 'power3.out', overwrite: 'auto' });
      });
      row.addEventListener('pointerleave', () => {
        shown = false;
        gsap.to(peek, { opacity: 0, duration: .2, overwrite: 'auto' });
      });
    });
  }

  // ---------- Series view: overlay route #/series/<id> ----------
  let seriesIndex = -1, seriesOpener = null, seriesPushed = false, seriesClosing = false, seriesScroll = 0;
  let svFx, svObserver, svTiles = [];
  const loader = $('.preloader');
  const setBackgroundInert = value => $$('.site-header, main').forEach(region => { region.inert = value; });
  const toneBg = tone => `color-mix(in srgb, ${tone} 55%, #0a0a0b)`;
  const irisRadius = (x, y) => Math.ceil(Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y))) + 4;
  const pointOf = (event, node) => {
    if (event.detail) return { x: event.clientX, y: event.clientY };
    const rect = node.getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  };

  function revealFrame(figure) {
    const frame = $('.sv-frame', figure);
    if (!frame.classList.contains('is-pending')) return;
    frame.classList.remove('is-pending');
    gsap.fromTo(frame, { clipPath: 'inset(100% 0 0 0)' }, { clipPath: 'inset(0% 0 0 0)', duration: .95, ease: 'power4.out', clearProps: 'clipPath' });
    gsap.from($('img', frame), { scale: 1.2, duration: 1.2, ease: 'power3.out', clearProps: 'transform' });
  }

  function fillSeries(index) {
    seriesIndex = index;
    const chapter = chapters[index];
    const list = byChapter.get(chapter.id);
    const cover = coverOf(chapter.id);
    const upcoming = chapters[(index + 1) % chapters.length];
    view.style.setProperty('--sv-tone', chapter.tone);
    view.setAttribute('aria-label', chapter.title);

    const intro = elt('section', 'sv-intro');
    const backdrop = elt('div', 'sv-cover');
    backdrop.style.backgroundImage = lqip(cover);
    const coverImage = photoImage(cover);
    coverImage.removeAttribute('loading'); // the series page opens on this image: fetch immediately
    coverImage.sizes = '100vw';
    setPhotoSources(coverImage, cover);
    backdrop.append(coverImage);
    const titleEn = elt('p', 'sv-title-en', chapter.titleEn);
    titleEn.lang = 'en';
    intro.append(backdrop, elt('p', 'sv-kicker', `${pad(index + 1, 2)} / ${pad(chapters.length, 2)}`),
      elt('h2', 'sv-title', chapter.title), titleEn,
      elt('p', 'sv-meta', `${chapter.zh} · ${chapter.en} · ${chapter.date}  ·  ${chapter.coord}`),
      elt('p', 'sv-statement', chapter.statement), elt('p', 'sv-hint', '↓'));

    svObserver?.disconnect();
    svObserver = new IntersectionObserver(entries => entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      svObserver.unobserve(entry.target);
      revealFrame(entry.target);
    }), { root: view, rootMargin: '0px 0px -8% 0px' });
    svTiles = [];
    const sequence = elt('div', 'sv-list');
    const aligns = ['left', 'right', 'center', 'right', 'left', 'center'];
    list.forEach((photo, i) => {
      const ratio = photo.w / photo.h;
      const figure = elt('figure', 'sv-item');
      figure.dataset.align = aligns[i % aligns.length];
      figure.style.setProperty('--ar', ratio);
      const hit = button('sv-hit');
      hit.setAttribute('aria-label', `打开照片 ${pad(i + 1, 2)} / ${pad(list.length, 2)}`);
      const frame = elt('span', `sv-frame${motion ? ' is-pending' : ''}`);
      frame.style.backgroundImage = lqip(photo);
      const image = photoImage(photo, '', imageAlt(photo));
      image.sizes = `min(${(86 * ratio).toFixed(1)}vh, 100vw)`;
      setPhotoSources(image, photo);
      frame.append(image);
      hit.append(frame);
      figure.append(hit, elt('figcaption', '', `${pad(i + 1, 2)} / ${pad(list.length, 2)}`));
      const tile = { photo, figure, hit, image, overlay: true };
      svTiles.push(tile);
      hit.addEventListener('click', () => openViewer(tile, svTiles));
      sequence.append(figure);
      if (motion) svObserver.observe(figure);
    });

    const nextLink = elt('a', 'sv-next');
    nextLink.href = `#/series/${upcoming.id}`;
    const peek = elt('span', 'sv-next-peek');
    const upcomingCover = coverOf(upcoming.id);
    peek.style.backgroundImage = lqip(upcomingCover);
    const peekImage = photoImage(upcomingCover);
    peekImage.src = upcomingCover.thumb;
    peek.append(peekImage);
    const upcomingEn = elt('i', '', upcoming.titleEn);
    upcomingEn.lang = 'en';
    nextLink.append(peek, elt('small', '', '下一个系列 →'), elt('b', '', upcoming.title), upcomingEn);
    svBody.replaceChildren(intro, sequence, nextLink);
  }

  const introIn = () => {
    gsap.from($('.sv-cover img', view), { scale: 1.2, duration: 1.6, ease: 'power3.out' });
    gsap.from($$('.sv-intro > :not(.sv-cover)', view), { y: 46, opacity: 0, duration: .9, stagger: .09, ease: 'power3.out' });
  };

  function openSeries(id, point, opener) {
    const index = chapters.findIndex(chapter => chapter.id === id);
    if (index < 0) return;
    if (seriesOpen) {
      if (index !== seriesIndex && !seriesClosing) switchSeries(index, point);
      return;
    }
    seriesOpen = true;
    seriesClosing = false;
    seriesOpener = opener ?? null;
    seriesScroll = window.scrollY;
    filterFx?.progress(1);
    svFx?.progress(1);
    view.hidden = false;
    view.scrollTop = 0;
    fillSeries(index);
    setBackgroundInert(true);
    root.classList.add('series-open');
    lenis?.stop();
    svClose.focus({ preventScroll: true });
    if (!motion) return;
    const x = point?.x ?? innerWidth / 2, y = point?.y ?? innerHeight / 2;
    svFx = gsap.timeline()
      .fromTo(view, { clipPath: `circle(0px at ${x}px ${y}px)` },
        { clipPath: `circle(${irisRadius(x, y)}px at ${x}px ${y}px)`, duration: .95, ease: 'power3.inOut', clearProps: 'clipPath' }, 0)
      .add(introIn, .45);
  }

  function switchSeries(index, point) {
    svFx?.progress(1);
    if (!motion) {
      fillSeries(index);
      view.scrollTop = 0;
      return;
    }
    const x = point?.x ?? innerWidth / 2, y = point?.y ?? innerHeight / 2;
    svCurtain.style.background = toneBg(chapters[index].tone);
    svFx = gsap.timeline()
      .set(svCurtain, { opacity: 1, clipPath: `circle(0px at ${x}px ${y}px)` })
      .to(svCurtain, { clipPath: `circle(${irisRadius(x, y)}px at ${x}px ${y}px)`, duration: .75, ease: 'power3.inOut' })
      .call(() => { fillSeries(index); view.scrollTop = 0; })
      .to(svCurtain, { opacity: 0, duration: .5, ease: 'power1.out' })
      .add(introIn, '<');
  }

  function closeSeries() {
    if (!seriesOpen || seriesClosing) return;
    seriesClosing = true;
    svFx?.progress(1);
    const finish = () => {
      view.hidden = true;
      svObserver?.disconnect();
      svBody.replaceChildren();
      gsap.set([view, svCurtain], { clearProps: 'clipPath,opacity' });
      seriesOpen = false;
      seriesClosing = false;
      seriesIndex = -1;
      root.classList.remove('series-open');
      setBackgroundInert(motion && !loader.hidden);
      if (Math.abs(window.scrollY - seriesScroll) > 1) scrollTo(seriesScroll, true, true);
      lenis?.start();
      if (seriesOpener?.isConnected) seriesOpener.focus({ preventScroll: true });
      seriesOpener = null;
    };
    if (!motion) { finish(); return; }
    const cx = innerWidth / 2, cy = innerHeight / 2;
    svFx = gsap.fromTo(view, { clipPath: `circle(${irisRadius(cx, cy)}px at ${cx}px ${cy}px)` },
      { clipPath: `circle(0px at ${cx}px ${cy}px)`, duration: .7, ease: 'power3.inOut', onComplete: finish });
  }

  // Back closes it when we pushed the entry; a deep link has nothing to go back to, so just drop the hash.
  function requestCloseSeries() {
    if (!seriesOpen || seriesClosing) return;
    if (seriesPushed) { history.back(); return; }
    history.replaceState(null, '', location.pathname + location.search);
    closeSeries();
  }

  function openSeriesRoute(id, point, opener) {
    const hash = `#/series/${id}`;
    if (location.hash !== hash) {
      if (seriesOpen) history.replaceState(null, '', hash);
      else { history.pushState(null, '', hash); seriesPushed = true; }
    }
    openSeries(id, point, opener);
  }

  svClose.addEventListener('click', requestCloseSeries);
  view.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const focusable = $$('button:not(:disabled), a[href]', view).filter(node => node.getClientRects().length);
    const first = focusable[0], last = focusable.at(-1);
    if (!view.contains(document.activeElement)) { event.preventDefault(); first.focus(); }
    else if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && seriesOpen && !viewer.open) { event.preventDefault(); requestCloseSeries(); }
  });

  function setupContact() {
    const email = $('.contact-email');
    const address = email.getAttribute('href').slice('mailto:'.length);
    email.textContent = address;
    const toast = $('.copy-toast');
    let toastTimer;
    $('.copy-email').addEventListener('click', async () => {
      let copied = true;
      try {
        await navigator.clipboard.writeText(address);
      } catch {
        const focused = document.activeElement;
        const textarea = elt('textarea');
        textarea.value = address;
        textarea.readOnly = true;
        Object.assign(textarea.style, { position: 'fixed', opacity: 0, inset: '0 auto auto 0' });
        document.body.append(textarea);
        try {
          textarea.select();
          copied = document.execCommand('copy');
        } catch {
          copied = false;
        } finally {
          textarea.remove();
          focused?.focus({ preventScroll: true });
        }
      }
      toast.textContent = copied ? '已复制 ✓' : '复制失败';
      toast.classList.add('is-visible');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toast.classList.remove('is-visible'), 1600);
    });
    if (!motion || !fine) return;
    const title = $('.contact-title');
    let chars = [];
    SplitText.create(title, {
      type: 'chars', autoSplit: true,
      onSplit: self => {
        chars = self.chars.map(char => ({
          char, lift: gsap.quickTo(char, 'y', { duration: .54, ease: 'elastic.out(1,.66)' }),
          rotate: gsap.quickTo(char, 'rotation', { duration: .6, ease: 'elastic.out(1,.7)' })
        }));
      }
    });
    title.addEventListener('pointermove', event => {
      const rect = title.getBoundingClientRect();
      const near = clamp(70, 180, rect.width / 4);
      const pointer = event.clientX - rect.left;
      chars.forEach(({ char, lift, rotate }) => {
        const dx = char.offsetLeft + char.offsetWidth / 2 - pointer;
        const weight = Math.max(0, 1 - Math.abs(dx) / near);
        lift(-weight * near * .19);
        rotate(weight * dx * .23);
      });
    });
    title.addEventListener('pointerleave', () => chars.forEach(({ lift, rotate }) => { lift(0); rotate(0); }));
  }

  function setupCursor() {
    if (!motion || !fine) return;
    const dot = $('.cursor-dot'), ring = $('.cursor-ring');
    const moveDot = gsap.quickSetter(dot, 'css');
    const moveRing = gsap.quickSetter(ring, 'css');
    const magnets = new WeakMap();
    let x = 0, y = 0, ringX = 0, ringY = 0, magnet, enabled = false;
    function release() {
      if (magnet) { magnets.get(magnet).x(0); magnets.get(magnet).y(0); magnet = undefined; }
    }
    function reset() {
      enabled = false;
      cursor.classList.remove('is-tracking');
      root.classList.remove('has-cursor');
      release();
    }
    document.addEventListener('pointermove', event => {
      if (event.pointerType === 'touch') { reset(); return; }
      x = event.clientX;
      y = event.clientY;
      if (!enabled) { ringX = x; ringY = y; enabled = true; root.classList.add('has-cursor'); }
      const target = document.elementFromPoint(x, y);
      if (!target) return;
      const photo = target.closest('.tile-hit, .panel-link, .sel-hit, .sv-hit');
      const link = photo ? null : target.closest('button:not(:disabled), a[href]:not(.work-row, .sv-next)');
      cursor.classList.toggle('is-photo', Boolean(photo));
      cursor.classList.toggle('is-link', Boolean(link));
      cursor.classList.add('is-tracking');
      if (link !== magnet) release();
      if (link) {
        magnet = link;
        if (!magnets.has(link)) {
          const settings = { duration: .48, ease: 'elastic.out(1,.82)' };
          magnets.set(link, { x: gsap.quickTo(link, 'x', settings), y: gsap.quickTo(link, 'y', settings) });
        }
        const rect = link.getBoundingClientRect();
        magnets.get(link).x(clamp(-8, 8, (x - rect.left - rect.width / 2) * .18));
        magnets.get(link).y(clamp(-8, 8, (y - rect.top - rect.height / 2) * .24));
      }
    }, { passive: true });
    document.addEventListener('pointerout', event => { if (!event.relatedTarget) reset(); });
    const onScroll = () => {
      if (enabled) { cursor.classList.remove('is-photo', 'is-link'); release(); }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    view.addEventListener('scroll', onScroll, { passive: true });
    viewer.addEventListener('toggle', () => { cursor.classList.remove('is-photo', 'is-link'); release(); });
    window.addEventListener('blur', reset);
    gsap.ticker.add((_, delta) => {
      if (!enabled) return;
      const ease = 1 - Math.exp(-Math.min(50, delta) / 79);
      ringX += (x - ringX) * ease;
      ringY += (y - ringY) * ease;
      moveDot({ x, y });
      moveRing({ x: ringX, y: ringY });
    });
  }

  const pageTop = node => node.getBoundingClientRect().top + window.scrollY;
  function scrollTo(top, immediate = true, force = false) {
    if (lenis) lenis.scrollTo(top, { immediate, force });
    else window.scrollTo({ top, behavior: 'instant' });
    ScrollTrigger.update();
  }

  const bars = $$('.wipe i');
  let wipe;
  function navigate(hash, updateHistory = true, animate = true, focus = false) {
    wipe?.kill();
    gsap.set(bars, { scaleY: 0 });
    const destination = document.getElementById(hash.slice(1));
    if (!destination) return;
    const go = () => {
      const position = hash === '#top' ? 0 : hash === '#series' && journeyTrigger ? journeyTrigger.start : pageTop(destination);
      // Record the previous entry's scroll position before moving to the anchor.
      if (updateHistory && location.hash !== hash) history.pushState(null, '', hash);
      scrollTo(position);
      revealInView();
      if (focus) {
        destination.tabIndex = -1;
        destination.focus({ preventScroll: true });
      }
    };
    if (!motion || !animate) { go(); return; }
    wipe = gsap.timeline()
      .set(bars, { transformOrigin: 'top' })
      .to(bars, { scaleY: 1, duration: .23, stagger: .048, ease: 'power3.inOut' })
      .call(go)
      .set(bars, { transformOrigin: 'bottom' })
      .to(bars, { scaleY: 0, duration: .32, stagger: .047, ease: 'power3.inOut' });
  }

  document.addEventListener('click', event => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const series = seriesFromHash(anchor.hash);
    if (series) { openSeriesRoute(series, pointOf(event, anchor), anchor); return; }
    if (anchor.hash.length > 1) navigate(anchor.hash, true, true, anchor.matches(':focus-visible'));
  });
  window.addEventListener('popstate', () => {
    const series = seriesFromHash(location.hash);
    if (series) openSeries(series);
    else if (seriesOpen) { seriesPushed = false; closeSeries(); }
    else navigate(location.hash || '#top', false, false);
  });

  let maxScroll = 1, previousScroll = window.scrollY, refreshTimer, resizeTimer;
  const setPageProgress = gsap.quickSetter($('.scroll-progress'), 'scaleX');
  function showScroll() {
    const y = window.scrollY;
    setPageProgress(clamp(0, 1, y / maxScroll));
    if (Math.abs(y - previousScroll) > 5 || y < 42) {
      root.classList.toggle('nav-away', y > 58 && y > previousScroll);
      previousScroll = y;
    }
  }
  function refresh() {
    ScrollTrigger.refresh();
    lenis?.resize();
    maxScroll = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    showScroll();
    revealInView();
  }
  // The index duplicates the series pages, so it starts collapsed behind a single "全部作品" toggle.
  $('.index-toggle').addEventListener('click', event => {
    const sec = $('#index'), open = sec.classList.toggle('is-collapsed') === false;
    event.currentTarget.setAttribute('aria-expanded', String(open));
    if (open) { layoutTiles(); revealInView(); }
    lenis?.resize();
    requestRefresh();
  });

  function requestRefresh() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refresh, 85);
  }
  window.addEventListener('scroll', showScroll, { passive: true });
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      filterFx?.progress(1);
      layoutTiles();
      moveUnderline();
      resizeViewer();
      requestRefresh();
    }, 100);
  }, { passive: true });

  buildSelected();
  buildWorks();
  buildJourneys();
  buildGallery();
  layoutTiles();
  moveUnderline();
  setupHeroTrail();
  setupMarquee();
  setupJourneys();
  setupScrambles();
  setupGalleryReveals();
  setupCursor();
  runPreloader();
  const initialHash = location.hash;
  document.fonts.ready.then(() => {
    setupManifesto();
    setupContact();
    filterFx?.progress(1);
    layoutTiles();
    moveUnderline();
    refresh();
    const series = seriesFromHash(initialHash);
    if (series) openSeries(series);
    else if (initialHash && initialHash === location.hash) navigate(initialHash, false, false);
  });
  window.addEventListener('load', requestRefresh, { once: true });
})();
