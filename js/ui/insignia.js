// Small engraved silhouettes for the different armies, eras and menu actions.
const art = {
  crown: '<path d="M4 11l5.5 5L12 8l4 7 4-7 2.5 8L28 11l-3 12H7Z" fill="currentColor" fill-opacity=".18"/><path d="M7 23h18m-17 3h16M6 19h20M12 22v-1m8 1v-1"/><circle cx="3.5" cy="9.5" r="1.1"/><circle cx="28.5" cy="9.5" r="1.1"/><circle cx="12" cy="6" r="1"/><circle cx="20" cy="6" r="1"/>',
  swords: '<path d="M19 15l10-12-1 5-8 9m-5 2-5 5-2-2 5-5M6 19l7 7m-5-2-4 4M3 3l5 1 16 18-2 2L4 8Z" fill="currentColor" fill-opacity=".25"/><path d="M19 26l7-7m-2 5 4 4M8 8l14 14"/><path d="M2.5 27.5l2 2m23 0 2-2" stroke-width="2.6"/>',
  vale: '<path d="M3 26h26M5 26V15l-2-2V9h3v2h3V9h2v4l-1 2v11m12 0V15l-1-2V9h2v2h3V9h3v4l-2 2v11M11 13h10M9 15h14M13 13V8l3-4 3 4v5M16 4V1l5 1-5 1M13 26v-4a3 3 0 016 0v4M7.5 18v2m17-2v2"/><path d="M3 28h26"/>',
  march: '<path d="M16 2l2 5-2 18-2-18Z" fill="currentColor"/><path d="M13 7Q8 9 8 15l-6-5 2 7 4 4 1 6 5 2-2-6-2-3 4 1 2 4 2-4 4-1-2 3-2 6 5-2 1-6 4-4 2-7-6 5q0-6-5-8M8 16l6 2m4 0 6-2M3 14l5 4m16 0 5-4"/>',
  ardennes: '<path d="M4 19l3-4 3-1 2-5h9l2 5 4 1 2 4H4ZM8 14h15M2 11h9m-9 2h8m6-6h4M1 10v4M6 26l-4-4v-3h28v3l-4 4Z"/><circle cx="9" cy="22.5" r="1.6"/><circle cx="16" cy="22.5" r="1.6"/><circle cx="23" cy="22.5" r="1.6"/>',
  campaign: '<path d="M6 29V4m0 1c8-5 11 4 21-1l-4 7 4 7c-10 5-13-4-21 1M3 29h6m4-17 3-3 3 3-3 3Z"/>',
  ranked: '<path d="M6 6h20v9q0 9-10 14Q6 24 6 15Zm10 3 2 5h5l-4 3 1 5-4-3-4 3 1-5-4-3h5Z"/>',
  book: '<path d="M16 9Q10 5 3 7v18q7-2 13 2 6-4 13-2V7q-7-2-13 2v18M7 12l5 1m-5 4 5 1m8-5 5-1m-5 6 5-1"/>',
  settings: '<path d="M14 3h4l1 4 3 1 3-2 3 3-2 3 1 2 3 1v4l-4 1-1 2 2 3-3 3-3-2-2 1-1 3h-4l-1-3-3-1-3 2-3-3 2-3-1-3-3-1v-4l4-1 1-2-2-3 3-3 3 2 2-1Z"/><circle cx="16" cy="16" r="5"/>',
  view: '<path d="M2 16q14-19 28 0-14 19-28 0Z"/><circle cx="16" cy="16" r="4.5"/>',
  next: '<path d="m12 8 8 8-8 8"/>',
  close: '<path d="m7 7 18 18M7 25 25 7"/>',
};
export function icon(name) {
  return `<svg class="icon" aria-hidden="true" viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" stroke-width="1.6">${art[name]}</svg>`;
}
