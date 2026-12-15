import { activeLanguage, applyLanguage, bindLanguageSwitch } from './language';

const root = document.documentElement;
const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-manual-section]'));
const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-section-link]'));
const tocPanel = document.querySelector<HTMLElement>('[data-toc-panel]');
const openTocButton = document.querySelector<HTMLButtonElement>('[data-open-toc]');
const readerLayout = document.querySelector<HTMLElement>('.reader-layout');
const siteFooter = document.querySelector<HTMLElement>('.site-footer');

let restoreReadingPosition: (() => void) | undefined;

function setTocOpen(open: boolean, restoreFocus = true) {
  if (!tocPanel || !openTocButton) return;
  tocPanel.hidden = !open;
  if (readerLayout) readerLayout.inert = open;
  if (siteFooter) siteFooter.inert = open;
  openTocButton.setAttribute('aria-expanded', String(open));
  openTocButton.setAttribute('aria-labelledby', open ? 'toc-close-label' : 'toc-open-label');
  root.classList.toggle('toc-panel-open', open);
  if (open) {
    restoreReadingPosition = captureReadingPosition();
    const link = tocPanel.querySelector<HTMLAnchorElement>('a[aria-current]') ??
      tocPanel.querySelector<HTMLAnchorElement>('a[href]');
    link?.focus({ preventScroll: true });
    if (link) keepActiveTocLinkVisible(link);
  } else {
    restoreReadingPosition?.();
    if (restoreFocus) openTocButton.focus({ preventScroll: true });
  }
}

let activeSectionId: string | undefined;
let navigationSequence = 0;
let navigationTargetId: string | undefined;
let navigationLockUntil = 0;
let scrollFrame = 0;

function keepActiveTocLinkVisible(link: HTMLAnchorElement) {
  const sidebar = link.closest<HTMLElement>('.reader-sidebar, .toc-panel .manual-toc');
  if (!sidebar?.clientHeight) return;

  const sidebarRect = sidebar.getBoundingClientRect();
  const linkRect = link.getBoundingClientRect();
  const contextMargin = Math.min(80, sidebarRect.height * 0.2);
  const visibleTop = sidebarRect.top + contextMargin;
  const visibleBottom = sidebarRect.bottom - contextMargin;

  if (linkRect.top >= visibleTop && linkRect.bottom <= visibleBottom) return;

  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const linkCenter = linkRect.top + linkRect.height / 2;
  const sidebarCenter = sidebarRect.top + sidebarRect.height / 2;
  sidebar.scrollTo({
    top: sidebar.scrollTop + linkCenter - sidebarCenter,
    behavior: prefersReducedMotion || tocPanel?.contains(link) ? 'instant' : 'smooth',
  });
}

function updateActiveSection(sectionId: string | undefined) {
  if (!sectionId || activeSectionId === sectionId) return;
  activeSectionId = sectionId;

  for (const link of tocLinks) {
    const isActive = link.dataset.sectionLink === sectionId;
    if (isActive) {
      link.setAttribute('aria-current', 'location');
      keepActiveTocLinkVisible(link);
    }
    else link.removeAttribute('aria-current');
  }
}

function stickyOffset(): number {
  const chromeHeight =
    document.querySelector<HTMLElement>('.reader-chrome')?.getBoundingClientRect().height ?? 0;
  return chromeHeight + 24;
}

function sectionHeading(section: HTMLElement): HTMLElement {
  return section.querySelector<HTMLElement>(':scope > h2, :scope > h3') ?? section;
}

function atPageEnd() {
  return window.scrollY > 0 && window.scrollY + window.innerHeight >= root.scrollHeight - 1;
}

function sectionAtReadingLine() {
  if (atPageEnd()) {
    return sections.findLast(section => section.querySelector('h2, h3'));
  }

  const readingLine = stickyOffset() + 2;
  let start = 0;
  let end = sections.length;
  while (start < end) {
    const mid = Math.floor((start + end) / 2);
    if (sectionHeading(sections[mid]).getBoundingClientRect().top <= readingLine) start = mid + 1;
    else end = mid;
  }
  return sections[Math.max(0, start - 1)];
}

function alignSection(section: HTMLElement, smooth: boolean) {
  const heading = sectionHeading(section);
  const documentTop = heading.getBoundingClientRect().top + window.scrollY;
  const top = documentTop - stickyOffset();
  if (smooth && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    window.scrollTo({ top, behavior: 'smooth' });
    return;
  }

  const previousScrollBehavior = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  window.scrollTo({ top, behavior: 'auto' });
  root.style.scrollBehavior = previousScrollBehavior;
}

function cancelNavigation() {
  if (!navigationTargetId && Date.now() >= navigationLockUntil) return;

  navigationSequence += 1;
  navigationTargetId = undefined;
  navigationLockUntil = 0;

  const previousScrollBehavior = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  window.scrollTo({ top: window.scrollY, behavior: 'auto' });
  root.style.scrollBehavior = previousScrollBehavior;
  syncActiveSectionFromScroll();
}

function syncActiveSectionFromScroll() {
  if (tocPanel?.hidden === false || Date.now() < navigationLockUntil) return;
  updateActiveSection(sectionAtReadingLine()?.id);
}

function navigateToSection(
  sectionId: string,
  { smooth = true, updateHash = true } = {},
) {
  const section = document.getElementById(sectionId);
  if (!(section instanceof HTMLElement)) return;

  const duration = 1600;
  const sequence = ++navigationSequence;
  navigationTargetId = sectionId;
  navigationLockUntil = Date.now() + duration;
  updateActiveSection(sectionId);

  if (updateHash && window.location.hash !== `#${sectionId}`) {
    history.pushState(null, '', `#${sectionId}`);
  }

  alignSection(section, smooth);

  window.setTimeout(() => {
    if (sequence !== navigationSequence) return;
    navigationTargetId = undefined;
    navigationLockUntil = 0;
    syncActiveSectionFromScroll();
  }, duration);
}

function captureReadingPosition() {
  if (window.scrollY <= 1) return;
  if (atPageEnd()) return () => window.scrollTo({ top: root.scrollHeight, behavior: 'instant' });

  const section = sectionAtReadingLine();
  if (!section) return;
  const [zh, en] = section.querySelectorAll('.manual-prose');
  const prose = () => activeLanguage() === 'en' ? en : zh;
  const blocks = Array.from(prose().children);
  const line = stickyOffset() + 2;
  const index = blocks.findLastIndex(block => block.getBoundingClientRect().top <= line);
  const anchor = () => {
    if (index < 0) return sectionHeading(section).getBoundingClientRect();
    // 部分译文拆分了段落，块数不同时按整节进度定位。
    const block = zh.childElementCount === en.childElementCount ? prose().children[index] : section;
    return block.getBoundingClientRect();
  };
  const rect = anchor();
  const progress = (line - rect.top) / Math.max(1, rect.height);

  return () => {
    const next = anchor();
    const delta = next.top + progress * next.height - stickyOffset() - 2;
    window.scrollBy({ top: delta, behavior: 'instant' });
  };
}

bindLanguageSwitch(language => {
  if (tocPanel?.hidden) restoreReadingPosition = captureReadingPosition();
  applyLanguage(language);
  restoreReadingPosition?.();
  syncActiveSectionFromScroll();
});

applyLanguage(activeLanguage(), false);

window.addEventListener('scrollend', () => {
  if (tocPanel?.hidden) restoreReadingPosition = captureReadingPosition();
});

let readingWidth = window.innerWidth;
window.addEventListener('resize', () => {
  if (readingWidth === window.innerWidth) return;
  readingWidth = window.innerWidth;
  if (!tocPanel?.hidden || !restoreReadingPosition) return;
  const restore = restoreReadingPosition;
  const sequence = navigationSequence;
  // 旋转后，视口单位和图片宽度可能要到下一帧才完成重排。
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (sequence === navigationSequence) restore();
  }));
});

for (const link of tocLinks) {
  link.addEventListener('click', (event) => {
    event.preventDefault();
    const wasMenuOpen = tocPanel !== null && !tocPanel.hasAttribute('hidden');
    if (wasMenuOpen) setTocOpen(false, false);
    const sectionId = link.dataset.sectionLink;
    if (sectionId) {
      navigateToSection(sectionId);
      const section = document.getElementById(sectionId);
      if (wasMenuOpen && section instanceof HTMLElement) {
        const heading = sectionHeading(section);
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
      }
    }
  });
}

window.addEventListener(
  'scroll',
  () => {
    if (scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      syncActiveSectionFromScroll();
    });
  },
  { passive: true },
);

window.addEventListener('wheel', cancelNavigation, { passive: true });
window.addEventListener('touchstart', cancelNavigation, { passive: true });
window.addEventListener('keydown', (event) => {
  if (
    ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)
  ) {
    cancelNavigation();
  }
});

window.addEventListener('hashchange', () => {
  const sectionId = window.location.hash.slice(1);
  if (sectionId) navigateToSection(sectionId, { smooth: false, updateHash: false });
});

const initialSectionId = window.location.hash.slice(1);
if (initialSectionId) {
  // 等浏览器恢复刷新前的滚动位置后，再应用链接中的章节。
  window.addEventListener('pageshow', event => {
    if (event.persisted) return;
    requestAnimationFrame(() => {
      if (navigationSequence === 0) navigateToSection(initialSectionId, { smooth: false, updateHash: false });
    });
  }, { once: true });
} else {
  syncActiveSectionFromScroll();
}

openTocButton?.addEventListener('click', () => {
  const willOpen = tocPanel?.hasAttribute('hidden') ?? false;
  if (willOpen) cancelNavigation();
  setTocOpen(willOpen);
});

document.addEventListener('keydown', (event) => {
  if (!tocPanel || tocPanel.hasAttribute('hidden')) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    setTocOpen(false);
    return;
  }
  if (event.key !== 'Tab') return;

  const links = Array.from(tocPanel.querySelectorAll<HTMLAnchorElement>('a[href]'));
  const first = links[0];
  const last = links.at(-1);
  if (!first || !last) return;
  if (event.shiftKey && (document.activeElement === first || !tocPanel.contains(document.activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (document.activeElement === last || !tocPanel.contains(document.activeElement))) {
    event.preventDefault();
    first.focus();
  }
});

window.matchMedia('(max-width: 59.99rem)').addEventListener('change', (event) => {
  if (!event.matches && tocPanel && !tocPanel.hasAttribute('hidden')) {
    setTocOpen(false, false);
    const sidebarLink = document.querySelector<HTMLElement>('.reader-sidebar .manual-toc a[aria-current]')
      ?? document.querySelector<HTMLElement>('.reader-sidebar .manual-toc a');
    sidebarLink?.focus({ preventScroll: true });
  }
});
