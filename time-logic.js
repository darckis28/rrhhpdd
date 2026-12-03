/* Lógica aislada de hora. Compatible con GitHub Pages, sin librerías. */
(function (root) {
  'use strict';
  function pad(n) { return String(n).padStart(2, '0'); }
  // Acepta HH:MM, HH:MM:SS y, opcionalmente, hora en formato a.m./p.m.
  // Devuelve null si la hora es parcial o inválida; NUNCA fuerza 00:00 por error.
  function parse(text) {
    const source = String(text == null ? '' : text).replace(/[\u00a0\u202f]/g, ' ').trim();
    if (!source) return null;
    const match = source.match(/^(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*(\d{2}))?\s*([ap])\s*\.?\s*m\.?$/i)
       || source.match(/^(\d{1,2})\s*:\s*(\d{2})(?:\s*:\s*(\d{2}))?$/);
    if (!match) return null;
    let h = Number(match[1]), m = Number(match[2]), s = Number(match[3] ?? 0);
    if (!Number.isInteger(h) || !Number.isInteger(m) || !Number.isInteger(s) || m > 59 || s > 59) return null;
    if (match[4]) {
      if (h < 1 || h > 12) return null;
      const pm = match[4].toLowerCase() === 'p';
      h = h % 12 + (pm ? 12 : 0);
    } else if (h > 23) return null;
    const normalized = `${pad(h)}:${pad(m)}:${pad(s)}`;
    return {
      normalized,
      
      clock12: `${h % 12 || 12}:${pad(m)}:${pad(s)} ${h >= 12 ? 'p. m.' : 'a. m.'}`,
      hour: h, minute: m, second: s
    };
  }
  root.PDDTime = { parse };
  if (typeof module !== 'undefined' && module.exports) module.exports = { parse };
})(typeof window === 'undefined' ? globalThis : window);
