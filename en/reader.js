(() => {
  'use strict';

  function openReader() {
    const book = document.getElementById('book');
    const pages = Array.from(book?.querySelectorAll(':scope > .page') || []);
    if (!pages.length || book.closest('.reader-shell')) return;

    const shell = document.createElement('div');
    shell.className = 'reader-shell';
    shell.innerHTML = `
      <nav class="reader-bar" aria-label="Reading tools">
        <select aria-label="Chapter navigation"><option value="">Contents</option></select>
        <span class="reader-group">
          <button type="button" data-action="prev" aria-label="Previous page">←</button>
          <span class="reader-status" role="status" aria-atomic="true"></span>
          <button type="button" data-action="next" aria-label="Next page">→</button>
        </span>
        <span class="reader-group">
          <button type="button" data-action="out" aria-label="Zoom out">−</button>
          <span class="reader-status" data-zoom></span>
          <button type="button" data-action="in" aria-label="Zoom in">+</button>
        </span>
        <a href="./Lauren-Tan.pdf">PDF</a><a data-language href="../zh/index.html" hreflang="zh" lang="zh">中文</a>
      </nav>
      <div class="reader-window" tabindex="0" role="region" aria-label="Book pages">
        <div class="reader-desk"><div class="reader-sheet"></div></div>
      </div>`;
    const viewport = shell.querySelector('.reader-window');
    const sheet = shell.querySelector('.reader-sheet');
    const select = shell.querySelector('select');
    const status = shell.querySelector('[role="status"]');
    const zoomText = shell.querySelector('[data-zoom]');
    const controls = Object.fromEntries(Array.from(shell.querySelectorAll('button'), b => [b.dataset.action, b]));
    const chapters = [];
    pages.forEach((page, index) => {
      if (!page.hasAttribute('data-nav')) return;
      chapters.push(index);
      select.add(new Option(page.dataset.nav, String(index)));
    });
    select.hidden = !chapters.length;
    select.options[0].disabled = true;
    book.before(shell);
    sheet.append(book);

    const wide = matchMedia('(min-width: 800px)');
    const levels = [1, 1.25, 1.5, 2, 3, 4];
    let level = 0;
    let current = 0;
    let first = 0;
    let count = 1;
    let visible = [];

    function render() {
      first = wide.matches && current > 0 ? current - (current - 1) % 2 : current;
      count = wide.matches && first > 0 ? Math.min(2, pages.length - first) : 1;
      const nextVisible = pages.slice(first, first + count);
      for (const page of visible) {
        if (!nextVisible.includes(page)) delete page.dataset.readerVisible;
      }
      nextVisible.forEach((page, i) => { page.dataset.readerVisible = i ? 'right' : 'left'; });
      visible = nextVisible;
      const width = 576 * count;
      const fit = Math.min(1, (viewport.offsetWidth - 24) / width, (viewport.offsetHeight - 24) / 864);
      const scale = Math.max(0.01, fit) * levels[level];
      sheet.style.setProperty('--reader-scale', scale);
      sheet.style.setProperty('--reader-layout-width', `${width}px`);
      sheet.style.setProperty('--reader-width', `${width * scale}px`);
      sheet.style.setProperty('--reader-height', `${864 * scale}px`);
      viewport.classList.toggle('reader-zoomed', level > 0);
      const range = count === 2 ? `${first + 1}–${first + 2}` : String(first + 1);
      const label = `${range} / ${pages.length}`;
      if (status.textContent !== label) status.textContent = label;
      zoomText.textContent = `${levels[level] * 100}%`;
      controls.prev.disabled = first === 0;
      controls.next.disabled = first + count >= pages.length;
      controls.out.disabled = level === 0;
      controls.in.disabled = level === levels.length - 1;
      const focusedBlock = document.getElementById(location.hash.slice(1));
      const locationBlock = focusedBlock?.matches('[data-i][id]:not(.subtitle)') ? focusedBlock : pages[current].querySelector('[data-i][id]:not(.subtitle)');
      shell.querySelector('[data-language]').href = '../zh/index.html' + (pages[current].dataset.languageAnchor ? '#' + (focusedBlock?.hasAttribute('data-i') && focusedBlock.closest('.bound') === pages[current] ? focusedBlock.id.replace(/(-post-\d+)-.*$/, '$1') : pages[current].dataset.languageAnchor) : (locationBlock ? '#' + locationBlock.id : ''));
      select.value = chapters.filter(index => index <= current).pop()?.toString() || '';
    }

    function targetFor(hash) {
      try { return document.getElementById(decodeURIComponent(hash.slice(1))); }
      catch { return null; }
    }
    function pageOf(element) { return pages.indexOf(element?.closest('.page')); }

    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let turningPage;
    function clearTurn() {
      if (turningPage) delete turningPage.dataset.readerTurn;
      turningPage = null;
    }
    book.addEventListener('animationend', event => {
      if (event.animationName === 'reader-settle' && event.target === turningPage) clearTurn();
    });
    reducedMotion.addEventListener('change', clearTurn);
    function showLocation() {
      clearTurn();
      const target = targetFor(location.hash);
      const saved = history.state?.readerReturn;
      current = saved && pages[saved.page] ? saved.page : Math.max(0, pageOf(target));
      render();
      viewport.scrollTo(saved?.x || 0, saved?.y || 0);
      const source = saved && pages[current].querySelectorAll('a[href]')[saved.link];
      if (source) source.focus({ preventScroll: true });
      else if (target && target !== pages[current] && pageOf(target) === current) {
        if (!target.hasAttribute('tabindex')) target.tabIndex = -1;
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }
    }
    function visit(target, source) {
      const sourcePage = source ? pageOf(source) : current;
      const link = source ? Array.from(pages[sourcePage].querySelectorAll('a[href]')).indexOf(source) : -1;
      history.replaceState({ ...history.state, readerReturn: {
        page: sourcePage, link, x: viewport.scrollLeft, y: viewport.scrollTop
      } }, '');
      history.pushState(null, '', `#${encodeURIComponent(target.id)}`);
      showLocation();
    }
    function turn(direction) {
      const index = direction > 0 ? first + count : Math.max(0, first - (wide.matches ? 2 : 1));
      if (index === first || !pages[index]) return;
      visit(pages[index]);
      if (reducedMotion.matches) return;
      turningPage = direction > 0 ? visible[0] : visible[visible.length - 1];
      turningPage.dataset.readerTurn = direction > 0 ? 'forward' : 'backward';
    }
    controls.prev.onclick = () => turn(-1);
    controls.next.onclick = () => turn(1);
    controls.in.onclick = () => { level++; render(); };
    controls.out.onclick = () => { level--; render(); };
    select.onchange = () => visit(pages[Number(select.value)]);
    book.addEventListener('click', event => {
      const link = event.target.closest('a[href^="#"]');
      if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
          event.shiftKey || event.altKey || link.hasAttribute('download') || (link.target && link.target !== '_self')) return;
      const target = targetFor(link.getAttribute('href'));
      if (pageOf(target) < 0) return;
      event.preventDefault();
      visit(target, link);
    });
    window.addEventListener('popstate', showLocation);
    window.addEventListener('hashchange', showLocation);
    window.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey ||
          event.target.isContentEditable || event.target.closest('select, input, textarea')) return;
      const forward = event.key === 'ArrowRight' || event.key === 'PageDown';
      if (!forward && event.key !== 'ArrowLeft' && event.key !== 'PageUp') return;
      event.preventDefault();
      turn(forward ? 1 : -1);
    });
    let start;
    viewport.addEventListener('touchstart', event => {
      start = !level && event.touches.length === 1 ? event.touches[0] : null;
    }, { passive: true });
    viewport.addEventListener('touchcancel', () => { start = null; });
    viewport.addEventListener('touchend', event => {
      if (!start) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) turn(dx < 0 ? 1 : -1);
    }, { passive: true });

    new ResizeObserver(render).observe(viewport);
    wide.addEventListener('change', render);
    window.addEventListener('beforeprint', () => shell.before(book));
    window.addEventListener('afterprint', () => { sheet.append(book); render(); });
    showLocation();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', openReader, { once: true });
  else openReader();
})();
