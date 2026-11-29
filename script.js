(() => {
  'use strict';

  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const themeToggle = document.querySelector('.theme-toggle');
  const themeMeta = document.querySelector('meta[name="theme-color"]');

  const setTheme = (theme) => {
    root.dataset.theme = theme;
    const isDark = theme === 'dark';
    themeToggle.setAttribute('aria-pressed', String(isDark));
    themeToggle.setAttribute('aria-label', isDark ? 'Switch to day mode' : 'Switch to night mode');
    themeMeta.setAttribute('content', isDark ? '#191a29' : '#faf7ee');
    try { localStorage.setItem('nomo-theme', theme); } catch (_) {}
  };

  setTheme(root.dataset.theme || 'light');
  themeToggle.addEventListener('click', () => {
    setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark');
  });

  // Reveal content once, without hiding anything from browsers that prefer less motion.
  const revealItems = document.querySelectorAll('.reveal');
  if (reducedMotion.matches || !('IntersectionObserver' in window)) {
    revealItems.forEach((item) => item.classList.add('is-visible'));
  } else {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -35px 0px' });
    revealItems.forEach((item) => revealObserver.observe(item));
  }

  // Keep the little navigation pill in sync with the section being read.
  const header = document.querySelector('.site-header');
  const navLinks = [...document.querySelectorAll('[data-nav]')];
  const sections = ['games', 'demos', 'about', 'requests'].map((id) => document.getElementById(id));
  let scrollTicking = false;

  const updateActiveSection = () => {
    header.classList.toggle('is-scrolled', window.scrollY > 24);
    let activeId = '';
    sections.forEach((section) => {
      if (section.getBoundingClientRect().top <= 190) activeId = section.id;
    });
    navLinks.forEach((link) => {
      if (link.dataset.nav === activeId) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    scrollTicking = false;
  };

  window.addEventListener('scroll', () => {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(updateActiveSection);
  }, { passive: true });
  updateActiveSection();

  // Genre filters.
  const filterButtons = [...document.querySelectorAll('[data-filter]')];
  const projectCards = [...document.querySelectorAll('[data-category]')];
  const arcadeNote = document.querySelector('[data-note]');
  const filterStatus = document.getElementById('filter-status');

  filterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      const filter = button.dataset.filter;
      let visibleCount = 0;

      filterButtons.forEach((item) => {
        const isActive = item === button;
        item.classList.toggle('is-active', isActive);
        item.setAttribute('aria-pressed', String(isActive));
      });

      projectCards.forEach((card) => {
        const shouldShow = filter === 'all' || card.dataset.category === filter;
        card.style.transitionDelay = '0ms';
        card.hidden = !shouldShow;
        if (shouldShow) {
          visibleCount += 1;
          card.classList.add('is-visible');
          if (!reducedMotion.matches && card.animate) {
            card.animate(
              [
                { opacity: 0, translate: '0 10px' },
                { opacity: 1, translate: '0 0' }
              ],
              { duration: 320, easing: 'cubic-bezier(.2,.8,.2,1)' }
            );
          }
        }
      });

      arcadeNote.hidden = filter !== 'all';
      const label = filter === 'all'
        ? `Showing all ${visibleCount} games`
        : `Showing ${visibleCount} ${filter} ${visibleCount === 1 ? 'game' : 'games'}`;
      filterStatus.textContent = label;
    });
  });

  // Pointer parallax, gentle card tilt, and magnetic buttons.
  if (finePointer.matches && !reducedMotion.matches) {
    const heroScene = document.getElementById('hero-scene');

    heroScene.addEventListener('pointermove', (event) => {
      const bounds = heroScene.getBoundingClientRect();
      const x = (event.clientX - bounds.left) / bounds.width - 0.5;
      const y = (event.clientY - bounds.top) / bounds.height - 0.5;
      heroScene.style.setProperty('--scene-x', `${(x * 14).toFixed(2)}px`);
      heroScene.style.setProperty('--scene-y', `${(y * 12).toFixed(2)}px`);
    });
    heroScene.addEventListener('pointerleave', () => {
      heroScene.style.setProperty('--scene-x', '0px');
      heroScene.style.setProperty('--scene-y', '0px');
    });

    projectCards.forEach((card) => {
      card.addEventListener('pointermove', (event) => {
        const bounds = card.getBoundingClientRect();
        const x = (event.clientX - bounds.left) / bounds.width - 0.5;
        const y = (event.clientY - bounds.top) / bounds.height - 0.5;
        card.style.setProperty('--rx', `${(-y * 4).toFixed(2)}deg`);
        card.style.setProperty('--ry', `${(x * 5).toFixed(2)}deg`);
      });
      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
      });
    });

    document.querySelectorAll('.magnetic').forEach((button) => {
      button.addEventListener('pointermove', (event) => {
        const bounds = button.getBoundingClientRect();
        const x = event.clientX - bounds.left - bounds.width / 2;
        const y = event.clientY - bounds.top - bounds.height / 2;
        button.style.setProperty('--magnet-x', `${Math.max(-6, Math.min(6, x * 0.13))}px`);
        button.style.setProperty('--magnet-y', `${Math.max(-5, Math.min(5, y * 0.13))}px`);
      });
      button.addEventListener('pointerleave', () => {
        button.style.setProperty('--magnet-x', '0px');
        button.style.setProperty('--magnet-y', '0px');
      });
    });
  }

  // A restrained sparkle trail, plus a tiny celebration on meaningful clicks.
  if (finePointer.matches && !reducedMotion.matches) {
    const colors = ['#f58d79', '#ffd469', '#8270d8', '#83bd8c'];
    let lastTrail = 0;

    document.addEventListener('pointermove', (event) => {
      const now = performance.now();
      if (now - lastTrail < 95) return;
      lastTrail = now;
      const sparkle = document.createElement('span');
      sparkle.className = 'trail-sparkle';
      sparkle.textContent = Math.random() > 0.45 ? '✦' : '✧';
      sparkle.style.left = `${event.clientX + (Math.random() - 0.5) * 10}px`;
      sparkle.style.top = `${event.clientY + (Math.random() - 0.5) * 10}px`;
      sparkle.style.setProperty('--sparkle-color', colors[Math.floor(Math.random() * colors.length)]);
      document.body.appendChild(sparkle);
      sparkle.addEventListener('animationend', () => sparkle.remove(), { once: true });
    }, { passive: true });

    document.addEventListener('pointerdown', (event) => {
      const target = event.target.closest('a, button');
      if (!target) return;
      const bounds = target.getBoundingClientRect();
      const originX = event.clientX || bounds.left + bounds.width / 2;
      const originY = event.clientY || bounds.top + bounds.height / 2;

      for (let i = 0; i < 7; i += 1) {
        const angle = (Math.PI * 2 * i) / 7 + Math.random() * 0.35;
        const distance = 24 + Math.random() * 30;
        const particle = document.createElement('span');
        particle.className = 'burst-particle';
        particle.style.left = `${originX}px`;
        particle.style.top = `${originY}px`;
        particle.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
        particle.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
        particle.style.setProperty('--size', `${4 + Math.random() * 4}px`);
        particle.style.setProperty('--particle-color', colors[i % colors.length]);
        document.body.appendChild(particle);
        particle.addEventListener('animationend', () => particle.remove(), { once: true });
      }
    }, { passive: true });
  }

  // The tiny star has opinions.
  const mascot = document.getElementById('mascot');
  const mascotMessage = document.getElementById('mascot-message');
  const mascotLines = [
    'boop! you have excellent taste.',
    'a tiny boost of joy, just for you ✦',
    'player one is doing great.',
    'secret found: keep being curious.',
    'one more game? excellent idea.',
    'this star runs on good vibes.'
  ];
  let mascotIndex = 0;

  mascot.addEventListener('click', () => {
    mascot.classList.remove('is-booping');
    void mascot.offsetWidth;
    mascot.classList.add('is-booping');
    mascotMessage.textContent = mascotLines[mascotIndex % mascotLines.length];
    mascotIndex += 1;
    mascotMessage.classList.remove('is-popped');
    void mascotMessage.offsetWidth;
    mascotMessage.classList.add('is-popped');

    if (!reducedMotion.matches) {
      const heart = document.createElement('span');
      heart.className = 'mascot-heart';
      heart.textContent = '♥';
      mascot.parentElement.appendChild(heart);
      heart.addEventListener('animationend', () => heart.remove(), { once: true });
    }
  });
  mascot.addEventListener('animationend', () => mascot.classList.remove('is-booping'));

  // Pause embedded SVG motion for visitors who ask for reduced motion.
  const animatedSvgs = [...document.querySelectorAll('.thumb-svg')];
  const syncSvgMotion = () => {
    animatedSvgs.forEach((svg) => {
      if (!svg.pauseAnimations) return;
      if (reducedMotion.matches) svg.pauseAnimations();
      else svg.unpauseAnimations();
    });
  };
  syncSvgMotion();
  if (reducedMotion.addEventListener) reducedMotion.addEventListener('change', syncSvgMotion);

  document.getElementById('year').textContent = new Date().getFullYear();
})();
