/**
 * @fileoverview Animated SVG mascot moods and UI icon definitions for Helping Hand.
 */

/**
 * Generates an inline SVG string for the Helping Hand mascot in the requested mood.
 * @param {"wave"|"point"|"think"|"thumbsup"} [mood="wave"] - Mascot expression.
 * @param {string} [extra=""] - Extra CSS classes.
 * @returns {string} SVG markup string.
 */
export function mascotSVG(mood = "wave", extra = "") {
  const baseFace = `
    <circle cx="84" cy="150" r="8" fill="#14213D"/><circle cx="120" cy="150" r="8" fill="#14213D"/>
    <circle cx="87" cy="147" r="3" fill="#fff"/><circle cx="123" cy="147" r="3" fill="#fff"/>
    <path d="M88 168 Q102 186 116 168" fill="none" stroke="#14213D" stroke-width="5" stroke-linecap="round"/>
    <circle cx="70" cy="168" r="8" fill="#FF8FA3" opacity=".8"/><circle cx="134" cy="168" r="8" fill="#FF8FA3" opacity=".8"/>
  `;

  if (mood === "point") {
    return `<svg class="mascot mascot-point ${extra}" viewBox="-10 -25 220 245" role="img" aria-label="Helping Hand pointing">
      <path d="M58 14 L42 -4 M88 -5 L88 -22 M118 14 L134 -4" stroke="#14213D" stroke-width="5" stroke-linecap="round"/>
      <g stroke="#14213D" stroke-width="5" stroke-linejoin="round" fill="#FFC83D">
        <rect x="98" y="76" width="22" height="52" rx="11"/>
        <rect x="118" y="82" width="22" height="46" rx="11"/>
        <rect x="138" y="92" width="20" height="38" rx="10"/>
        <rect x="76" y="2" width="24" height="128" rx="12"/>
        <g transform="rotate(-38 42 150)"><rect x="30" y="118" width="24" height="70" rx="12"/></g>
        <rect x="44" y="100" width="112" height="104" rx="44"/>
      </g>
      ${baseFace}
    </svg>`;
  }

  if (mood === "think") {
    return `<svg class="mascot mascot-think ${extra}" viewBox="-10 -30 230 250" role="img" aria-label="Helping Hand thinking">
      <g stroke="#14213D" stroke-width="4.5" fill="#fff">
        <circle cx="160" cy="46" r="6"/>
        <circle cx="174" cy="30" r="10"/>
        <ellipse cx="186" cy="2" rx="28" ry="18"/>
      </g>
      <g stroke="#14213D" stroke-width="5" stroke-linejoin="round" fill="#FFC83D">
        <rect x="54" y="38" width="22" height="92" rx="11"/><rect x="78" y="22" width="22" height="108" rx="11"/>
        <rect x="102" y="30" width="22" height="100" rx="11"/><rect x="126" y="56" width="20" height="76" rx="10"/>
        <g transform="rotate(-40 42 150)"><rect x="30" y="118" width="24" height="70" rx="12"/></g>
        <rect x="44" y="100" width="112" height="104" rx="44"/>
      </g>
      <circle cx="84" cy="146" r="8" fill="#14213D"/><circle cx="120" cy="146" r="8" fill="#14213D"/>
      <circle cx="87" cy="143" r="3" fill="#fff"/><circle cx="123" cy="143" r="3" fill="#fff"/>
      <path d="M92 168 Q102 178 112 168" fill="none" stroke="#14213D" stroke-width="5" stroke-linecap="round"/>
      <circle cx="70" cy="168" r="8" fill="#FF8FA3" opacity=".8"/><circle cx="134" cy="168" r="8" fill="#FF8FA3" opacity=".8"/>
    </svg>`;
  }

  if (mood === "thumbsup") {
    return `<svg class="mascot mascot-thumbsup ${extra}" viewBox="-15 -25 225 245" role="img" aria-label="Helping Hand thumbs up">
      <path d="M38 10 L24 -4 M68 -2 L68 -18 M98 12 L112 -2" stroke="#14213D" stroke-width="5" stroke-linecap="round"/>
      <g stroke="#14213D" stroke-width="5" stroke-linejoin="round" fill="#FFC83D">
        <rect x="74" y="74" width="24" height="54" rx="12"/>
        <rect x="96" y="78" width="24" height="50" rx="12"/>
        <rect x="118" y="84" width="22" height="44" rx="11"/>
        <rect x="138" y="92" width="20" height="38" rx="10"/>
        <rect x="56" y="14" width="26" height="110" rx="13"/>
        <rect x="44" y="100" width="114" height="104" rx="44"/>
      </g>
      <circle cx="84" cy="148" r="8" fill="#14213D"/><circle cx="120" cy="148" r="8" fill="#14213D"/>
      <circle cx="87" cy="145" r="3" fill="#fff"/><circle cx="123" cy="145" r="3" fill="#fff"/>
      <path d="M85 166 Q102 192 119 166" fill="none" stroke="#14213D" stroke-width="5" stroke-linecap="round"/>
      <circle cx="68" cy="166" r="8" fill="#FF8FA3" opacity=".85"/><circle cx="136" cy="166" r="8" fill="#FF8FA3" opacity=".85"/>
    </svg>`;
  }

  return `<svg class="mascot mascot-wave ${extra}" viewBox="-10 -15 225 235" role="img" aria-label="Helping Hand mascot">
    <path d="M174 38 C186 52 188 70 184 84" fill="none" stroke="#14213D" stroke-width="5" stroke-linecap="round"/>
    <path d="M190 28 C206 48 208 72 202 96" fill="none" stroke="#14213D" stroke-width="5" stroke-linecap="round"/>
    <g stroke="#14213D" stroke-width="5" stroke-linejoin="round" fill="#FFC83D">
      <rect x="54" y="38" width="22" height="92" rx="11"/><rect x="78" y="22" width="22" height="108" rx="11"/>
      <rect x="102" y="30" width="22" height="100" rx="11"/><rect x="126" y="56" width="20" height="76" rx="10"/>
      <g transform="rotate(-40 42 150)"><rect x="30" y="118" width="24" height="70" rx="12"/></g>
      <rect x="44" y="100" width="112" height="104" rx="44"/>
    </g>
    ${baseFace}
  </svg>`;
}

export const MASCOT = mascotSVG("wave");

export const ICON = {
  chev: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg>`,
  swap: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M8 4v16M4 16l4 4 4-4M16 20V4M12 8l4-4 4 4"/></svg>`,
  bell: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  bellOn: `<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  speak: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`,
  stop: `<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`,
  star: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  starOn: `<svg viewBox="0 0 24 24" fill="#FFC83D" stroke="#D9A21C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`
};
