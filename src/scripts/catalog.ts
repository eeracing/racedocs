import {
  activeLanguage,
  applyLanguage,
  bindLanguageSwitch,
  preserveViewportAnchor,
} from './language';

const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[\s._‐‑–—-]+/g, '');

const searchInput = document.querySelector<HTMLInputElement>('[data-catalog-search]');
const filters = Array.from(document.querySelectorAll<HTMLSelectElement>('[data-catalog-filter]'));
const cards = Array.from(document.querySelectorAll<HTMLElement>('[data-catalog-card]'), card => ({
  card,
  search: normalize(card.dataset.search ?? ''),
}));
const count = document.querySelector<HTMLElement>('[data-catalog-count]');
const empty = document.querySelector<HTMLElement>('[data-catalog-empty]');
const clearButton = document.querySelector<HTMLButtonElement>('[data-catalog-clear]');

function catalogueAnchor() {
  const headerHeight = document.querySelector<HTMLElement>('.site-header')?.getBoundingClientRect().height ?? 0;
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>('.catalog-intro, .catalog-controls, [data-catalog-card]:not([hidden])'),
  );
  return candidates.reduce<HTMLElement | undefined>((closest, candidate) => {
    if (!closest) return candidate;
    const candidateDistance = Math.abs(candidate.getBoundingClientRect().top - headerHeight);
    const closestDistance = Math.abs(closest.getBoundingClientRect().top - headerHeight);
    return candidateDistance < closestDistance ? candidate : closest;
  }, undefined);
}

function updateInterfaceLanguage() {
  const language = activeLanguage();
  if (searchInput) searchInput.placeholder = searchInput.dataset[language === 'en' ? 'placeholderEn' : 'placeholderZh'] ?? '';
  for (const option of document.querySelectorAll<HTMLOptionElement>('[data-label-zh]')) {
    option.textContent = option.dataset[language === 'en' ? 'labelEn' : 'labelZh'] ?? option.textContent;
  }
}

function updateCatalog() {
  const keywords = (searchInput?.value ?? '').split(/\s+/).map(normalize).filter(Boolean);
  const selected = filters.filter(filter => filter.value);
  let visibleCount = 0;

  for (const { card, search } of cards) {
    const visible = keywords.every(keyword => search.includes(keyword)) &&
      selected.every(filter => card.getAttribute(`data-${filter.name}`) === filter.value);
    card.hidden = !visible;
    if (visible) visibleCount += 1;
  }

  if (count) {
    count.textContent = activeLanguage() === 'en'
      ? `${visibleCount} ${visibleCount === 1 ? 'manual' : 'manuals'}`
      : `${visibleCount} 本手册`;
  }
  if (empty) empty.hidden = visibleCount !== 0;
}

function restoreCatalog() {
  const params = new URLSearchParams(location.search);
  if (searchInput) searchInput.value = params.get('q') ?? '';
  for (const filter of filters) {
    filter.value = params.get(filter.name) ?? '';
    if (filter.selectedIndex < 0) filter.selectedIndex = 0;
  }
  updateCatalog();
}

function saveCatalog() {
  const url = new URL(location.href);
  for (const control of [searchInput, ...filters]) {
    if (!control) continue;
    const key = control.name;
    if (control.value) url.searchParams.set(key, control.value);
    else url.searchParams.delete(key);
  }
  history.replaceState(history.state, '', url);
  updateCatalog();
}

searchInput?.addEventListener('input', saveCatalog);
for (const filter of filters) filter.addEventListener('change', saveCatalog);
window.addEventListener('pageshow', event => {
  if (event.persisted) restoreCatalog();
});
clearButton?.addEventListener('click', () => {
  if (searchInput) searchInput.value = '';
  for (const filter of filters) filter.value = '';
  saveCatalog();
  searchInput?.focus();
});

bindLanguageSwitch((language) => {
  preserveViewportAnchor(catalogueAnchor(), () => {
    applyLanguage(language);
    updateInterfaceLanguage();
    updateCatalog();
  });
});

applyLanguage(activeLanguage(), false);
updateInterfaceLanguage();
restoreCatalog();
