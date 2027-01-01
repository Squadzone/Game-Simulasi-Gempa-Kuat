export function isCompactLandscapeViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerWidth > window.innerHeight && window.innerHeight <= 500;
}

export function isMobileTouchLayout(): boolean {
  if (typeof window === 'undefined') return false;
  const coarse = Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
  const anyCoarseOnly =
    Boolean(window.matchMedia?.('(any-pointer: coarse)')?.matches) &&
    !Boolean(window.matchMedia?.('(any-pointer: fine)')?.matches);
  const touchCompactViewport =
    typeof navigator !== 'undefined' &&
    navigator.maxTouchPoints > 0 &&
    Math.min(window.innerWidth, window.innerHeight) <= 1024;
  const phoneLandscapeViewport = window.innerHeight <= 500 && window.innerWidth <= 960;
  return (
    coarse ||
    anyCoarseOnly ||
    window.innerWidth < 768 ||
    touchCompactViewport ||
    phoneLandscapeViewport
  );
}

/**
 * Strips or translates desktop keyboard keycap labels ([E], [F], [C], [B], [Space], etc.)
 * into natural Indonesian touch instructions whenever running on phone/touch mode.
 */
export function cleanTouchControlText(text: string): string {
  if (!text) return text;
  return text
    .replace(/Tahan \[F\/E\]/gi, 'Tahan tombol Aksi')
    .replace(/Tahan \[E\/F\]/gi, 'Tahan tombol Aksi')
    .replace(/Tekan \[E\/F\]/gi, 'Ketuk tombol Aksi')
    .replace(/Tekan \[F\/E\]/gi, 'Ketuk tombol Aksi')
    .replace(/tekan F\/E atau tombol Ajak/gi, 'ketuk tombol Ajak')
    .replace(/Tekan \[Space\]/gi, 'Ketuk Lompat')
    .replace(/Tekan \[SPASI\]/gi, 'Ketuk Lompat')
    .replace(/Tekan \[E\]/gi, 'Ketuk tombol Aksi')
    .replace(/Tekan \[F\]/gi, 'Ketuk tombol Aksi')
    .replace(/Tahan \[F\]/g, 'Tahan tombol Aksi')
    .replace(/tahan \[F\]/g, 'tahan tombol Aksi')
    .replace(/Tahan \[E\]/g, 'Tahan Bertahan')
    .replace(/tahan \[E\]/g, 'tahan Bertahan')
    .replace(/Merunduklah \[C\] & tahan \[E\]/gi, 'Ketuk Merunduk & tahan Bertahan')
    .replace(/Merunduk \[C\] & tahan \[E\]/gi, 'Ketuk Merunduk & tahan Bertahan')
    .replace(/Lompati \[Space\] \/ merunduk \[C\]/gi, 'Lompati / merunduk melewati')
    .replace(/lompati \[Space\]/gi, 'lompati rintangan')
    .replace(/Merunduk \[C\]/g, 'Ketuk Merunduk')
    .replace(/merunduk \[C\]/g, 'ketuk Merunduk')
    .replace(/Lindungi kepala \[C\+E\]/gi, 'Lindungi kepala')
    .replace(/\(Lompat \[Space\]\)/gi, '(Ketuk Lompat)')
    .replace(/\(Merunduk \[C\]\)/gi, '(Ketuk Merunduk)')
    .replace(/\(Merangkak & E\)/gi, '(Merunduk & Bertahan)')
    .replace(/\(Tahan F\)/gi, '(Tahan Aksi)')
    .replace(/Bertahan\/E/g, 'Bertahan')
    .replace(/Aksi\/F/g, 'Aksi')
    .replace(/\s*\[(E|F|C|B|Space|SPASI|ESC|C\+E|F\/E|E\/F|Shift)\]/gi, '')
    .replace(/\s*\(B\)/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}
