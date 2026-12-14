export type SiteLanguage = 'zh' | 'en';

const root = document.documentElement;

export function activeLanguage(): SiteLanguage {
  return root.dataset.language === 'en' ? 'en' : 'zh';
}

export function applyLanguage(language: SiteLanguage, persist = true) {
  root.dataset.language = language;
  root.lang = language === 'en' ? 'en' : 'zh-CN';

  for (const element of document.querySelectorAll<HTMLElement>('[data-label-zh]')) {
    const label = language === 'en' ? element.dataset.labelEn : element.dataset.labelZh;
    if (!label) continue;
    if (element instanceof HTMLOptionElement) element.textContent = label;
    else element.setAttribute('aria-label', label);
  }

  if (!persist) return;
  try {
    localStorage.setItem('racedocs-language', language);
  } catch {}
}

export function bindLanguageSwitch(onChange: (language: SiteLanguage) => void) {
  document.querySelector('[data-language-toggle]')?.addEventListener('click', () => {
    onChange(activeLanguage() === 'en' ? 'zh' : 'en');
  });
}

export function preserveViewportAnchor(anchor: HTMLElement | undefined, update: () => void) {
  if (!anchor) {
    update();
    return;
  }

  const previousTop = anchor.getBoundingClientRect().top;
  const previousScrollY = window.scrollY;
  const previousRootAnchor = root.style.overflowAnchor;
  const previousBodyAnchor = document.body.style.overflowAnchor;
  const previousScrollBehavior = root.style.scrollBehavior;

  root.style.overflowAnchor = 'none';
  document.body.style.overflowAnchor = 'none';
  root.style.scrollBehavior = 'auto';
  update();

  const positionDelta = anchor.getBoundingClientRect().top - previousTop;
  if (previousScrollY <= 1) {
    window.scrollTo({ top: 0, behavior: 'auto' });
  } else if (Math.abs(positionDelta) >= 0.5) {
    window.scrollTo({ top: previousScrollY + positionDelta, behavior: 'auto' });
  }

  requestAnimationFrame(() => {
    root.style.scrollBehavior = previousScrollBehavior;
    root.style.overflowAnchor = previousRootAnchor;
    document.body.style.overflowAnchor = previousBodyAnchor;
  });
}
