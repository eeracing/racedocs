import { activeLanguage, applyLanguage, bindLanguageSwitch } from './language';

const root = document.documentElement;
const readerChrome = document.querySelector<HTMLElement>('.reader-chrome');
const sections = Array.from(document.querySelectorAll<HTMLElement>('[data-manual-section]'), section => ({
  section,
  heading: section.querySelector<HTMLElement>(':scope > h2, :scope > h3') ?? section,
}));
type Section = typeof sections[number];
const lastTitledSection = sections.findLast(({ section, heading }) => heading !== section);
const tocLinks = Array.from(document.querySelectorAll<HTMLAnchorElement>('[data-section-link]'));
const tocPanel = document.querySelector<HTMLElement>('[data-toc-panel]');
const openTocButton = document.querySelector<HTMLButtonElement>('[data-open-toc]');
const readerLayout = document.querySelector<HTMLElement>('.reader-layout');
const siteFooter = document.querySelector<HTMLElement>('.site-footer');

let restoreReadingPosition: (() => void) | undefined;

function setTocOpen(open: boolean, restorePosition = true) {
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
  } else if (restorePosition) {
    restoreReadingPosition?.();
    openTocButton.focus({ preventScroll: true });
  }
}

let activeSection: Section | undefined;
let navigationSequence = 0;
let navigationTarget: Section | undefined;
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

function updateActiveSection(current: Section | undefined) {
  if (!current || activeSection === current) return;
  activeSection = current;

  for (const link of tocLinks) {
    const isActive = link.dataset.sectionLink === current.section.id;
    if (isActive) {
      link.setAttribute('aria-current', 'location');
      keepActiveTocLinkVisible(link);
    } else link.removeAttribute('aria-current');
  }
}

function stickyOffset(): number {
  return (readerChrome?.getBoundingClientRect().height ?? 0) + 24;
}

function atPageEnd() {
  return window.scrollY > 0 && window.scrollY + window.innerHeight >= root.scrollHeight - 1;
}

function sectionAtReadingLine(readingLine: number) {
  let start = 0;
  let end = sections.length;
  while (start < end) {
    const mid = Math.floor((start + end) / 2);
    if (sections[mid].heading.getBoundingClientRect().top <= readingLine) start = mid + 1;
    else end = mid;
  }
  return sections[Math.max(0, start - 1)];
}

function cancelNavigation() {
  if (!navigationTarget) return;
  navigationTarget = undefined;
  window.scrollTo({ top: window.scrollY, behavior: 'instant' });
  syncActiveSectionFromScroll();
}

function syncActiveSectionFromScroll() {
  if (tocPanel?.hidden === false || navigationTarget) return;
  if (atPageEnd()) {
    // 多个短章节可能共用同一个页末位置，保留主动选中的可见章节。
    if (activeSection && activeSection.heading.getBoundingClientRect().top >= stickyOffset() - 1) return;
    updateActiveSection(lastTitledSection);
    return;
  }
  updateActiveSection(sectionAtReadingLine(stickyOffset() + 2));
}

function navigateToSection(target: Section, smooth: boolean) {
  const wasMenuOpen = tocPanel?.hidden === false;
  if (wasMenuOpen) setTocOpen(false, false);
  navigationSequence++;
  updateActiveSection(target);
  const top = target.heading.getBoundingClientRect().top + window.scrollY - stickyOffset();
  const animate = smooth && 'onscrollend' in window &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches &&
    Math.abs(Math.min(top, root.scrollHeight - window.innerHeight) - window.scrollY) > 1;
  navigationTarget = animate ? target : undefined;
  window.scrollTo({ top, behavior: animate ? 'smooth' : 'instant' });
  if (wasMenuOpen) {
    target.heading.tabIndex = -1;
    target.heading.focus({ preventScroll: true });
  }
}

function captureReadingPosition() {
  if (window.scrollY <= 1) return;
  if (atPageEnd()) return () => window.scrollTo({ top: root.scrollHeight, behavior: 'instant' });

  const line = stickyOffset() + 2;
  const current = sectionAtReadingLine(line);
  if (!current) return;
  const { section, heading } = current;
  const [zh, en] = section.querySelectorAll('.manual-prose');
  const prose = () => activeLanguage() === 'en' ? en : zh;
  const blocks = Array.from(prose().children);
  const index = blocks.findLastIndex(block => block.getBoundingClientRect().top <= line);
  const anchor = () => {
    if (index < 0) return heading.getBoundingClientRect();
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
  if (navigationTarget) {
    applyLanguage(language);
    navigateToSection(navigationTarget, false);
    return;
  }
  if (tocPanel?.hidden) restoreReadingPosition = captureReadingPosition();
  applyLanguage(language);
  restoreReadingPosition?.();
  syncActiveSectionFromScroll();
});

applyLanguage(activeLanguage(), false);

const shareButton = document.querySelector<HTMLButtonElement>('[data-share-url]');
const shareStatus = document.querySelector<HTMLElement>('[data-share-status]');
const shareUrl = shareButton?.dataset.shareUrl;

if (shareButton && shareStatus && shareUrl) {
  shareButton.hidden = false;
  shareButton.addEventListener('click', async () => {
    shareStatus.textContent = '';
    if (navigator.share) {
      try {
        await navigator.share({ url: shareUrl });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(shareUrl);
      shareStatus.textContent = activeLanguage() === 'en' ? 'Link copied' : '链接已复制';
    } catch {
      const message = activeLanguage() === 'en' ? 'Copy this share link:' : '请手动复制分享链接：';
      window.prompt(message, shareUrl);
    }
  });
}

window.addEventListener('scrollend', () => {
  navigationTarget = undefined;
  syncActiveSectionFromScroll();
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
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = sections.find(({ section }) => section.id === link.dataset.sectionLink);
    if (!target) return;
    event.preventDefault();
    if (window.location.hash !== link.hash) history.pushState(null, '', link.hash);
    navigateToSection(target, true);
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
window.addEventListener('touchmove', cancelNavigation, { passive: true });
window.addEventListener('keydown', (event) => {
  if (
    ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(event.key)
  ) {
    cancelNavigation();
  }
});

function navigateToHash() {
  const sectionId = window.location.hash.slice(1);
  const target = sections.find(({ section }) => section.id === sectionId);
  if (target) navigateToSection(target, false);
  else {
    if (tocPanel?.hidden === false) setTocOpen(false, false);
    navigationTarget = undefined;
    syncActiveSectionFromScroll();
  }
}

window.addEventListener('hashchange', navigateToHash);

if (window.location.hash) {
  // 等浏览器恢复刷新前的滚动位置后，再应用链接中的章节。
  window.addEventListener('pageshow', event => {
    if (event.persisted) return;
    requestAnimationFrame(() => {
      if (navigationSequence === 0) navigateToHash();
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
    setTocOpen(false);
    const sidebarLink = document.querySelector<HTMLElement>('.reader-sidebar .manual-toc a[aria-current]')
      ?? document.querySelector<HTMLElement>('.reader-sidebar .manual-toc a');
    sidebarLink?.focus({ preventScroll: true });
  }
});
