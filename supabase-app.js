/*
 * Supabase wiring for the static site. Loaded with `defer` after the Supabase
 * UMD bundle and supabase-config.js, so the DOM is ready and both globals exist.
 * Everything here is deliberately defensive: if Supabase is unavailable, the
 * page stays usable and the interactions are simply switched off.
 */
(() => {
  'use strict';

  // ---- Shared state and helpers -------------------------------------------
  let compactFormatter;
  try {
    compactFormatter = new Intl.NumberFormat(undefined, {
      notation: 'compact',
      maximumFractionDigits: 1
    });
  } catch (_) {
    compactFormatter = new Intl.NumberFormat();
  }
  const plainFormatter = new Intl.NumberFormat();

  const likeButtons = [...document.querySelectorAll('[data-like]')];
  const tabs = [...document.querySelectorAll('[data-request-tab]')];
  const panels = [...document.querySelectorAll('[data-request-panel]')];
  const forms = [...document.querySelectorAll('[data-request-form]')];

  const TABLES = new Set(['item_requests', 'bug_reports', 'feature_requests', 'feedback']);
  // Tabs use short names; forms are keyed by their destination table.
  const TABLE_FOR_TAB = {
    item: 'item_requests',
    bug: 'bug_reports',
    feature: 'feature_requests',
    feedback: 'feedback'
  };
  const SPAM_DELAY_MS = 3000;
  const TOAST_MS = 4200;

  let visitorPromise = null;
  let toastTimer = null;

  const formatCount = (count) => compactFormatter.format(Number.isFinite(count) ? count : 0);

  function showToast(message, isError = false) {
    const toast = document.querySelector('[data-site-toast]');
    if (!toast) return;
    toast.textContent = message || '';
    toast.hidden = false;
    // Force a style flush so the entry transition runs after `hidden` is removed.
    void toast.offsetWidth;
    toast.classList.toggle('is-error', Boolean(isError));
    toast.classList.add('is-visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.remove('is-visible', 'is-error');
      toast.hidden = true;
      toast.textContent = '';
      toastTimer = null;
    }, TOAST_MS);
  }

  function setStatus(element, message, state) {
    if (!element) return;
    element.textContent = message || '';
    if (state) element.dataset.state = state;
    else delete element.dataset.state;
  }

  function disableInteractions() {
    const notice = document.querySelector('[data-supabase-notice]');
    if (notice) notice.hidden = false;
    likeButtons.forEach((button) => { button.disabled = true; });
    document.querySelectorAll('[data-game-feedback]').forEach((button) => { button.disabled = true; });
    forms.forEach((form) => {
      // Also block implicit Enter-key submission while the backend is unavailable.
      form.addEventListener('submit', (event) => event.preventDefault());
      form.querySelectorAll('button[type="submit"], button:not([type]), input[type="submit"]')
        .forEach((button) => { button.disabled = true; });
    });
  }

  function isAuthError(error) {
    if (!error) return false;
    const code = String(error.code ?? '');
    const status = Number(error.status);
    const message = String(error.message ?? error ?? '');
    return code === '42501' || code === 'PGRST301' || status === 401 ||
      /\bJWT\b|token expired|session (?:expired|missing|not found)/i.test(message);
  }

  function isNetworkError(error) {
    if (!error) return false;
    const message = String(error.message ?? error).toLowerCase();
    return error instanceof TypeError ||
      /failed to fetch|network|load failed|timeout|timed out|connection/i.test(message);
  }

  function isAnonymousAuthUnavailable(error) {
    if (!error) return false;
    const code = String(error.code ?? '');
    const message = String(error.message ?? error);
    return code === 'anonymous_provider_disabled' ||
      /anonymous sign-ins? (?:are )?disabled/i.test(message);
  }

  function showUnavailableNotice() {
    const notice = document.querySelector('[data-supabase-notice]');
    if (notice) notice.hidden = false;
  }

  function resetVisitor() {
    visitorPromise = null;
  }

  // Lazy auth: read an existing session first, and only create an anonymous
  // user on the first real interaction. Failed attempts are never cached.
  function ensureVisitor(client) {
    if (visitorPromise) return visitorPromise;
    visitorPromise = (async () => {
      const { data, error } = await client.auth.getSession();
      if (error) throw error;
      if (data?.session?.user) return data.session.user;
      const signedIn = await client.auth.signInAnonymously();
      if (signedIn.error) throw signedIn.error;
      return signedIn.data?.user ?? null;
    })().catch((error) => {
      resetVisitor();
      throw error;
    });
    return visitorPromise;
  }

  function getCardTitle(button) {
    return button.closest('.project-card')?.querySelector('h3')?.textContent?.trim() || '';
  }

  function buttonState(button) {
    const countEl = button.querySelector('.like-count');
    return {
      liked: button.getAttribute('aria-pressed') === 'true',
      count: Number(button.dataset.likeCount || 0),
      countText: countEl?.textContent || '',
      title: button.dataset.likeTitle || getCardTitle(button) || '',
      known: button.dataset.likeCount !== undefined
    };
  }

  function renderLike(button, state) {
    if (!button) return;
    const {
      liked = false,
      count = 0,
      countText,
      title = '',
      known = true
    } = state;
    const safeCount = Math.max(0, Number.isFinite(count) ? count : 0);
    if (known) button.dataset.likeCount = String(safeCount);
    else delete button.dataset.likeCount;

    const label = title || button.dataset.likeTitle || getCardTitle(button) || 'this game';
    if (title) button.dataset.likeTitle = title;
    const suffix = known
      ? `, ${plainFormatter.format(safeCount)} ${safeCount === 1 ? 'like' : 'likes'}`
      : '';
    button.setAttribute('aria-label', `${liked ? 'Unlike' : 'Like'} ${label}${suffix}`);
    button.setAttribute('aria-pressed', String(Boolean(liked)));
    button.classList.toggle('is-liked', Boolean(liked));

    const countEl = button.querySelector('.like-count');
    if (countEl) countEl.textContent = countText ?? formatCount(safeCount);
  }

  // ---- Read-only data on load ---------------------------------------------
  async function loadLikeSummary(client) {
    if (!likeButtons.length) return;
    try {
      // Read an existing session (never create one here) so returning visitors
      // see their own likes as already pressed.
      try {
        await client.auth.getSession();
      } catch (sessionError) {
        console.warn('[supabase] Could not read the current session:', sessionError);
      }
      const { data, error } = await client.rpc('get_game_like_summary');
      if (error) throw error;
      const rows = Array.isArray(data) ? data : data ? [data] : [];
      rows.forEach((row) => {
        if (!row?.game_slug) return;
        const count = Number(row.like_count);
        if (!Number.isFinite(count)) return; // Leave the "—" placeholder alone.
        likeButtons
          .filter((button) => button.dataset.like === row.game_slug)
          .forEach((button) => {
            renderLike(button, {
              liked: Boolean(row.liked_by_me),
              count,
              title: String(row.game_title || getCardTitle(button) || ''),
              known: true
            });
          });
      });
    } catch (error) {
      console.warn('[supabase] Could not load like counts:', error);
    }
  }

  function applyPendingGame(select) {
    const slug = select?.dataset.pendingGameSlug;
    if (!slug) return;
    const match = [...select.options].find((option) => option.dataset.gameSlug === slug);
    if (!match) return;
    select.value = match.value;
    delete select.dataset.pendingGameSlug;
  }

  function applyGameToSelects(slug) {
    if (!slug) return;
    document.querySelectorAll('[data-game-select]').forEach((select) => {
      select.dataset.pendingGameSlug = slug;
      applyPendingGame(select);
    });
    // The feature form only submits game_id when area is "game".
    const featureArea = document.querySelector('[data-request-form="feature_requests"] [name="area"]');
    if (featureArea) featureArea.value = 'game';
  }

  async function loadGames(client) {
    if (!document.querySelector('[data-game-select]')) return;
    try {
      const { data, error } = await client
        .from('games')
        .select('id, slug, title')
        .eq('is_published', true)
        .order('sort_order');
      if (error) throw error;
      const games = Array.isArray(data) ? data : [];
      document.querySelectorAll('[data-game-select]').forEach((select) => {
        // Keep the empty "Not game-specific" option; replace only ours.
        select.querySelectorAll('option[data-game-option]').forEach((option) => option.remove());
        games.forEach((game) => {
          if (!game?.id) return;
          const option = document.createElement('option');
          option.value = game.id;
          option.textContent = String(game.title || game.slug || '');
          option.dataset.gameOption = '';
          option.dataset.gameSlug = String(game.slug || '');
          select.appendChild(option);
        });
        applyPendingGame(select);
      });
    } catch (error) {
      console.warn('[supabase] Could not load the game list:', error);
    }
  }

  // ---- Like buttons -------------------------------------------------------
  function wireLikeButtons(client) {
    likeButtons.forEach((button) => {
      if (typeof button.addEventListener !== 'function') return;
      button.addEventListener('click', async () => {
        const slug = button.dataset.like;
        if (!slug || button.disabled) return;
        let before = null;
        button.disabled = true;
        button.classList.add('is-pending');
        try {
          before = buttonState(button);
          const nextCount = Math.max(0, before.count + (before.liked ? -1 : 1));
          // Optimistic UI, rolled back in the catch block below.
          renderLike(button, {
            liked: !before.liked,
            count: nextCount,
            countText: before.known ? undefined : before.countText,
            title: before.title,
            known: before.known
          });

          await ensureVisitor(client);
          let result = await client.rpc('toggle_game_like', { p_slug: slug });
          if (isAuthError(result.error)) {
            resetVisitor();
            await ensureVisitor(client);
            result = await client.rpc('toggle_game_like', { p_slug: slug });
          }
          if (result.error) throw result.error;

          const row = Array.isArray(result.data) ? result.data[0] : result.data;
          renderLike(button, {
            liked: Boolean(row?.liked),
            count: Number(row?.like_count),
            title: String(row?.game_title || before.title || ''),
            known: true
          });
        } catch (error) {
          console.warn('[supabase] Like failed:', error);
          if (before) renderLike(button, before); // Roll back.
          if (isAnonymousAuthUnavailable(error)) {
            showUnavailableNotice();
            showToast('Interactions are temporarily unavailable right now.', true);
          } else {
            showToast('Could not update that like right now. Please try again.', true);
          }
        } finally {
          button.disabled = false;
          button.classList.remove('is-pending');
        }
      });
    });
  }

  // ---- Request tabs -------------------------------------------------------
  function markOpened(form) {
    if (form && !form.dataset.openedAt) form.dataset.openedAt = String(Date.now());
  }

  function activateTab(tab) {
    if (!tab) return;
    const name = tab.dataset.requestTab;
    tabs.forEach((item) => {
      const active = item === tab;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-selected', String(active));
      item.setAttribute('tabindex', active ? '0' : '-1');
    });
    panels.forEach((panel) => { panel.hidden = panel.dataset.requestPanel !== name; });
    const table = TABLE_FOR_TAB[name] || name;
    forms.forEach((form) => {
      if (form.dataset.requestForm === table) markOpened(form);
    });
  }

  function wireTabs() {
    tabs.forEach((tab, index) => {
      if (typeof tab.addEventListener !== 'function') return;
      tab.addEventListener('click', () => activateTab(tab));
      tab.addEventListener('keydown', (event) => {
        let next = null;
        if (event.key === 'ArrowRight') next = tabs[(index + 1) % tabs.length];
        else if (event.key === 'ArrowLeft') next = tabs[(index - 1 + tabs.length) % tabs.length];
        else if (event.key === 'Home') next = tabs[0];
        else if (event.key === 'End') next = tabs[tabs.length - 1];
        if (!next) return;
        event.preventDefault();
        activateTab(next);
        if (typeof next.focus === 'function') next.focus();
      });
    });

    // Start the anti-spam clock for the form that is visible on page load.
    forms.forEach((form) => {
      const name = form.dataset.requestForm;
      const panel = panels.find((item) => item.dataset.requestPanel === name ||
        TABLE_FOR_TAB[item.dataset.requestPanel] === name);
      const tab = tabs.find((item) => item.dataset.requestTab === name ||
        TABLE_FOR_TAB[item.dataset.requestTab] === name);
      const visible = panel ? !panel.hidden
        : tab ? tab.getAttribute('aria-selected') === 'true'
          : true;
      if (visible) markOpened(form);
    });
  }

  // ---- Character counters -------------------------------------------------
  function updateCharacterCounter(counter) {
    if (!counter) return;
    const field = counter.closest('.form-field')?.querySelector('textarea, input[maxlength]');
    if (!field) return;
    const max = Number(field.getAttribute('maxlength')) || 0;
    counter.textContent = `${field.value.length} / ${max}`;
  }

  function wireCharacterCounters() {
    document.querySelectorAll('[data-char-count]').forEach((counter) => {
      const field = counter.closest('.form-field')?.querySelector('textarea, input[maxlength]');
      if (!field) return;
      if (field.dataset.counterWired !== 'true') {
        field.dataset.counterWired = 'true';
        field.addEventListener('input', () => updateCharacterCounter(counter));
      }
      updateCharacterCounter(counter);
    });
  }

  function refreshCharacterCounters(root) {
    (root || document).querySelectorAll('[data-char-count]').forEach(updateCharacterCounter);
  }

  // ---- Game feedback dialog -----------------------------------------------
  function wireGameFeedback() {
    const dialog = document.querySelector('[data-feedback-dialog]');
    const feedbackButtons = [...document.querySelectorAll('[data-game-feedback]')];
    if (!feedbackButtons.length) return;
    let activeGame = null;

    const openRequest = (tabName, slug) => {
      applyGameToSelects(slug);
      const tab = document.querySelector(`[data-request-tab="${tabName}"]`);
      activateTab(tab);
      const section = document.getElementById('requests');
      if (section && typeof section.scrollIntoView === 'function') {
        section.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      if (tab && typeof tab.focus === 'function') {
        tab.focus({ preventScroll: true });
      }
    };

    const closeDialog = () => {
      if (!dialog) return;
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
    };

    feedbackButtons.forEach((button) => {
      button.addEventListener('click', () => {
        const slug = button.dataset.gameFeedback;
        if (!slug) return;
        const title = getCardTitle(button) || 'this game';
        activeGame = { slug, title };
        if (!dialog || typeof dialog.showModal !== 'function') {
          openRequest('bug', slug);
          activeGame = null;
          return;
        }
        const nameEl = dialog.querySelector('[data-feedback-game]');
        if (nameEl) nameEl.textContent = title;
        dialog.showModal();
      });
    });

    if (!dialog) return;

    dialog.querySelector('[data-feedback-close]')?.addEventListener('click', closeDialog);

    // Clicking the backdrop (the dialog element itself) closes the dialog.
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) closeDialog();
    });

    dialog.querySelectorAll('[data-feedback-choice]').forEach((choice) => {
      choice.addEventListener('click', () => {
        if (!activeGame) return;
        const tabName = choice.dataset.feedbackChoice;
        if (tabName !== 'bug' && tabName !== 'feature') return;
        const { slug } = activeGame;
        closeDialog();
        openRequest(tabName, slug);
        activeGame = null;
      });
    });

    dialog.addEventListener('close', () => {
      activeGame = null;
    });
  }

  // ---- Request forms ------------------------------------------------------
  function submitButton(form) {
    return form.querySelector('button[type="submit"], button:not([type]), input[type="submit"]');
  }

  function wireForms(client) {
    forms.forEach((form) => {
      if (typeof form.addEventListener !== 'function') return;
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        let button = null;
        let originalHtml = null;
        try {
          const table = form.dataset.requestForm;
          if (!TABLES.has(table)) return;
          const statusEl = form.querySelector('[data-form-status]');
          const honeypot = form.querySelector('[name="website"]');

          // Bots fill the hidden honeypot: fake success, never touch Supabase.
          if (honeypot && String(honeypot.value || '').trim()) {
            form.reset();
            refreshCharacterCounters(form);
            setStatus(statusEl, 'Thanks — your message is in.', 'success');
            return;
          }

          if (Date.now() - Number(form.dataset.openedAt || 0) < SPAM_DELAY_MS) {
            setStatus(statusEl, 'Please take a moment to check your message, then try again.', 'error');
            return;
          }

          if (typeof form.checkValidity === 'function' && !form.checkValidity()) {
            if (typeof form.reportValidity === 'function') form.reportValidity();
            return;
          }
          // Native validity accepts whitespace-only text; reject it ourselves.
          const blankRequired = [...form.querySelectorAll('input[required], textarea[required], select[required]')]
            .find((field) => !String(field.value ?? '').trim());
          if (blankRequired) {
            if (typeof blankRequired.setCustomValidity === 'function') {
              blankRequired.setCustomValidity('Please fill out this field.');
            }
            if (typeof blankRequired.reportValidity === 'function') blankRequired.reportValidity();
            if (typeof blankRequired.setCustomValidity === 'function') blankRequired.setCustomValidity('');
            setStatus(statusEl, 'Please complete the required fields.', 'error');
            return;
          }

          const payload = {};
          if (typeof FormData === 'function') {
            new FormData(form).forEach((value, key) => {
              if (key === 'website') return; // Honeypot and never part of a row.
              if (typeof value === 'string') {
                const trimmed = value.trim();
                payload[key] = trimmed === '' ? null : trimmed;
              } else {
                payload[key] = value;
              }
            });
          }
          if (table === 'bug_reports') {
            payload.browser_info = String(navigator.userAgent || '').slice(0, 500);
          }
          if (table === 'feedback') {
            payload.page_path = String(location.pathname || '').slice(0, 300);
          }
          if (table === 'feature_requests' && payload.area !== 'game') {
            payload.game_id = null;
          }

          button = submitButton(form);
          originalHtml = button?.innerHTML;
          if (button) { button.disabled = true; button.textContent = 'Sending…'; }
          setStatus(statusEl, '');

          try {
            await ensureVisitor(client);
            let result = await client.from(table).insert(payload);
            if (isAuthError(result.error)) {
              resetVisitor();
              await ensureVisitor(client);
              result = await client.from(table).insert(payload);
            }
            if (result.error) throw result.error;

            form.reset();
            refreshCharacterCounters(form);
            form.dataset.openedAt = String(Date.now());
            setStatus(statusEl, 'Thanks — your message is in.', 'success');
            showToast('Thanks — your message is in.');
          } catch (error) {
            console.warn('[supabase] Submit failed:', error);
            const code = String(error?.code || '');
            let message;
            if (code === 'P0001') message = String(error?.message || 'Please try again in a moment.');
            else if (isAnonymousAuthUnavailable(error)) {
              showUnavailableNotice();
              message = 'Interactions are temporarily unavailable right now. Please try again later.';
            } else if (isAuthError(error)) message = 'Your session expired. Please refresh the page and try again.';
            else if (isNetworkError(error)) message = 'The server could not be reached. Please try again soon.';
            else message = 'Something went wrong sending your message. Please try again soon.';
            setStatus(statusEl, message, 'error');
            showToast(message, true);
          }
        } catch (error) {
          // Unexpected local errors must not break the page either.
          console.warn('[supabase] Form handler failed:', error);
          showToast('Something went wrong. Please try again.', true);
        } finally {
          if (button) { button.disabled = false; button.innerHTML = originalHtml; }
        }
      });
    });
  }

  // ---- Boot ---------------------------------------------------------------
  function init() {
    wireCharacterCounters();
    const config = window.NOMO_SUPABASE;
    const supabase = window.supabase;
    const publishableKey = config?.publishableKey;

    if (!config || typeof config.url !== 'string' || !config.url ||
        typeof publishableKey !== 'string' || !publishableKey ||
        typeof supabase?.createClient !== 'function') {
      disableInteractions();
      return;
    }

    let client;
    try {
      client = supabase.createClient(config.url, publishableKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false
        }
      });
    } catch (error) {
      console.warn('[supabase] Could not create the client:', error);
      disableInteractions();
      return;
    }
    if (!client) { disableInteractions(); return; }

    wireLikeButtons(client);
    wireTabs();
    wireForms(client);
    wireGameFeedback();
    void loadLikeSummary(client);
    void loadGames(client);
  }

  try {
    init();
  } catch (error) {
    console.warn('[supabase] Initialization failed:', error);
    disableInteractions();
  }
})();
