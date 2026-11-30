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

  // Arcade discovery: search, filters, sorting, saved favorites, and compact view.
  const filterButtons = [...document.querySelectorAll('[data-filter]')];
  const projectCards = [...document.querySelectorAll('[data-category]')];
  const arcadeNote = document.querySelector('[data-note]');
  const filterStatus = document.getElementById('filter-status');
  const gamesGrid = document.getElementById('games-grid');
  const searchInput = document.getElementById('game-search');
  const sortSelect = document.getElementById('game-sort');
  const favoritesOnly = document.getElementById('favorites-only');
  const compactToggle = document.getElementById('compact-toggle');
  const favoriteButtons = [...document.querySelectorAll('[data-favorite]')];
  const initialCardOrder = new Map(projectCards.map((card, index) => [card, index]));
  const storage = {
    read(key, fallback) {
      try { return JSON.parse(localStorage.getItem(`nomo-${key}`)) ?? fallback; } catch (_) { return fallback; }
    },
    write(key, value) {
      try { localStorage.setItem(`nomo-${key}`, JSON.stringify(value)); } catch (_) {}
    }
  };
  let activeFilter = 'all';
  let favoriteSlugs = new Set(storage.read('favorites', []));

  const renderFavorites = () => {
    favoriteButtons.forEach((button) => {
      const slug = button.closest('[data-game-slug]')?.dataset.gameSlug;
      const saved = favoriteSlugs.has(slug);
      button.setAttribute('aria-pressed', String(saved));
      button.setAttribute('aria-label', `${saved ? 'Remove' : 'Save'} ${button.closest('[data-game-name]')?.dataset.gameName || 'game'} ${saved ? 'from' : 'to'} My shelf`);
      button.querySelector('span').textContent = saved ? 'Saved' : 'Save';
      button.classList.toggle('is-saved', saved);
    });
  };

  function sortCards() {
    const sortBy = sortSelect?.value || 'featured';
    const sorted = [...projectCards].sort((a, b) => {
      if (sortBy === 'recent') return Number(b.dataset.pushedAt || 0) - Number(a.dataset.pushedAt || 0) || initialCardOrder.get(a) - initialCardOrder.get(b);
      if (sortBy === 'name') return a.dataset.gameName.localeCompare(b.dataset.gameName);
      if (sortBy === 'genre') return a.dataset.category.localeCompare(b.dataset.category) || a.dataset.gameName.localeCompare(b.dataset.gameName);
      return initialCardOrder.get(a) - initialCardOrder.get(b);
    });
    sorted.forEach((card) => gamesGrid.insertBefore(card, arcadeNote));
  }

  function updatePassport() {
    const explored = new Set(storage.read('explored', []));
    const count = Math.min(explored.size, projectCards.length);
    document.getElementById('passport-count').textContent = `${count} / ${projectCards.length}`;
    document.querySelector('.passport-progress').setAttribute('aria-valuenow', String(count));
    document.getElementById('passport-progress-fill').style.width = `${(count / projectCards.length) * 100}%`;
    document.getElementById('passport-status').textContent = count === projectCards.length
      ? 'All worlds explored — passport complete! ✨'
      : count ? `${projectCards.length - count} more ${projectCards.length - count === 1 ? 'world' : 'worlds'} to discover.`
        : 'Your adventures are saved just on this device.';
  }

  function renderRecent() {
    const recent = storage.read('recent', []);
    const region = document.getElementById('recently-played');
    const list = document.getElementById('recent-list');
    list.replaceChildren();
    recent.map((slug) => projectCards.find((card) => card.dataset.gameSlug === slug)).filter(Boolean).forEach((card) => {
      const link = document.createElement('a');
      link.className = 'recent-game';
      link.href = card.querySelector('.project-link').href;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.textContent = `${card.dataset.gameEmoji} ${card.dataset.gameName} ↗`;
      link.addEventListener('click', () => recordPlay(card));
      list.append(link);
    });
    region.hidden = !recent.length;
  }

  function recordPlay(card) {
    const slug = card.dataset.gameSlug;
    const recent = storage.read('recent', []).filter((item) => item !== slug);
    storage.write('recent', [slug, ...recent].slice(0, 4));
    const explored = new Set(storage.read('explored', []));
    explored.add(slug);
    storage.write('explored', [...explored]);
    updatePassport();
    renderRecent();
  }

  function applyArcadeState() {
    const query = (searchInput?.value || '').trim().toLocaleLowerCase();
    let visibleCount = 0;
    projectCards.forEach((card) => {
      const matchesGenre = activeFilter === 'all' || card.dataset.category === activeFilter;
      const haystack = `${card.dataset.gameName} ${card.dataset.gameTags} ${card.dataset.category}`.toLocaleLowerCase();
      const matchesQuery = !query || haystack.includes(query);
      const matchesFavorites = !favoritesOnly?.checked || favoriteSlugs.has(card.dataset.gameSlug);
      const shouldShow = matchesGenre && matchesQuery && matchesFavorites;
      card.hidden = !shouldShow;
      if (shouldShow) {
        visibleCount += 1;
        card.classList.add('is-visible');
      }
    });
    arcadeNote.hidden = activeFilter !== 'all' || Boolean(query) || Boolean(favoritesOnly?.checked);
    filterStatus.textContent = query
      ? `Found ${visibleCount} ${visibleCount === 1 ? 'game' : 'games'} for “${searchInput.value.trim()}”`
      : favoritesOnly?.checked
        ? `Showing ${visibleCount} saved ${visibleCount === 1 ? 'game' : 'games'}`
        : activeFilter === 'all'
          ? `Showing all ${visibleCount} games`
          : `Showing ${visibleCount} ${activeFilter} ${visibleCount === 1 ? 'game' : 'games'}`;
  }

  filterButtons.forEach((button) => {
    button.addEventListener('click', () => {
      activeFilter = button.dataset.filter;
      filterButtons.forEach((item) => {
        const isActive = item === button;
        item.classList.toggle('is-active', isActive);
        item.setAttribute('aria-pressed', String(isActive));
      });
      applyArcadeState();
    });
  });
  searchInput?.addEventListener('input', applyArcadeState);
  sortSelect?.addEventListener('change', sortCards);
  favoritesOnly?.addEventListener('change', applyArcadeState);
  favoriteButtons.forEach((button) => button.addEventListener('click', () => {
    const slug = button.closest('[data-game-slug]')?.dataset.gameSlug;
    if (!slug) return;
    if (favoriteSlugs.has(slug)) favoriteSlugs.delete(slug);
    else favoriteSlugs.add(slug);
    storage.write('favorites', [...favoriteSlugs]);
    renderFavorites();
    applyArcadeState();
  }));
  compactToggle?.addEventListener('click', () => {
    const compact = compactToggle.getAttribute('aria-pressed') !== 'true';
    compactToggle.setAttribute('aria-pressed', String(compact));
    compactToggle.querySelector('span').textContent = compact ? 'Comfort' : 'Compact';
    gamesGrid.classList.toggle('is-compact', compact);
  });

  const dailyPickIndex = Math.floor(Date.now() / 86400000) % projectCards.length;
  const dailyPick = projectCards[dailyPickIndex];
  document.getElementById('daily-pick-title').textContent = dailyPick.dataset.gameName;
  document.getElementById('daily-pick-copy').textContent = `${dailyPick.dataset.gameEmoji} ${dailyPick.dataset.gameTags.split(' ').slice(0, 3).join(' · ')} — a little world chosen just for today.`;
  const dailyLink = document.getElementById('daily-pick-link');
  dailyLink.href = dailyPick.querySelector('.project-link').href;
  dailyLink.target = '_blank';
  dailyLink.rel = 'noopener noreferrer';
  dailyLink.addEventListener('click', () => recordPlay(dailyPick));

  const pickRandomGame = () => {
    const choices = projectCards.filter((card) => !card.hidden);
    if (!choices.length) {
      searchInput?.focus();
      return;
    }
    const choice = choices[Math.floor(Math.random() * choices.length)];
    recordPlay(choice);
    window.open(choice.querySelector('.project-link').href, '_blank', 'noopener,noreferrer');
  };
  document.getElementById('surprise-button').addEventListener('click', pickRandomGame);
  document.getElementById('clear-recent').addEventListener('click', () => {
    storage.write('recent', []);
    renderRecent();
  });
  document.addEventListener('keydown', (event) => {
    const typing = event.target.matches('input, textarea, select, [contenteditable="true"]');
    if (event.key === '/' && !typing) {
      event.preventDefault();
      searchInput.focus();
    } else if (event.key === 'Escape' && document.activeElement === searchInput && searchInput.value) {
      searchInput.value = '';
      applyArcadeState();
    } else if (event.key.toLowerCase() === 'r' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey) {
      pickRandomGame();
    }
  });
  projectCards.forEach((card) => card.querySelector('.project-link').addEventListener('click', () => recordPlay(card)));
  renderFavorites();
  renderRecent();
  updatePassport();

  // Public GitHub repo pushed_at is the source-of-truth update timestamp.
  const repoCards = [...document.querySelectorAll('[data-repo-updated]')];
  const repoCacheKey = 'repo-push-cache-v1';
  const repoCache = storage.read(repoCacheKey, {});
  const renderRepoTime = (card, pushedAt) => {
    const time = card.querySelector('[data-updated-time]');
    const date = new Date(pushedAt);
    if (!time || Number.isNaN(date.getTime())) return;
    time.dateTime = date.toISOString();
    time.textContent = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
    time.title = `Public GitHub repository push: ${date.toLocaleString()}`;
    const gameCard = card.closest('[data-game-repo]');
    if (gameCard) gameCard.dataset.pushedAt = String(date.getTime());
    card.classList.add('has-update');
    sortCards();
  };
  const fetchRepoTimes = async () => {
    const now = Date.now();
    const repos = [...new Set(repoCards.map((card) => card.closest('[data-game-repo]')?.dataset.gameRepo || 'NLP_hackathon'))];
    await Promise.all(repos.map(async (repo) => {
      const cached = repoCache[repo];
      if (cached?.pushedAt && now - cached.fetchedAt < 60 * 60 * 1000) {
        repoCards.forEach((card) => {
          const cardRepo = card.closest('[data-game-repo]')?.dataset.gameRepo || 'NLP_hackathon';
          if (cardRepo === repo) renderRepoTime(card, cached.pushedAt);
        });
        return;
      }
      try {
        const response = await fetch(`https://api.github.com/repos/Nomoshkar/${encodeURIComponent(repo)}`, {
          headers: { Accept: 'application/vnd.github+json' }
        });
        if (!response.ok) throw new Error(`GitHub API returned ${response.status}`);
        const data = await response.json();
        if (!data.pushed_at) throw new Error('No public push time available');
        repoCache[repo] = { pushedAt: data.pushed_at, fetchedAt: now };
        repoCards.forEach((card) => {
          const cardRepo = card.closest('[data-game-repo]')?.dataset.gameRepo || 'NLP_hackathon';
          if (cardRepo === repo) renderRepoTime(card, data.pushed_at);
        });
      } catch (_) {
        repoCards.forEach((card) => {
          const game = card.closest('[data-game-repo]');
          const repoForCard = game?.dataset.gameRepo || 'NLP_hackathon';
          if (repoForCard === repo) {
            const time = card.querySelector('[data-updated-time]');
            if (time) time.textContent = cached?.pushedAt ? 'Cached date unavailable' : 'Date unavailable';
            card.classList.add('update-unavailable');
          }
        });
      }
    }));
    storage.write(repoCacheKey, repoCache);
    if (sortSelect?.value === 'recent') sortCards();
  };
  fetchRepoTimes();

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
