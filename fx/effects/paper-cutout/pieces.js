/* fx/effects/paper-cutout/pieces.js: the paper pieces of the collage.
 * HEAD: a torn cut around the head in photos/01-burgundy-shirt.webp (a generated studio photo, 1122 x 1402).
 *   CLIP tears the photo across the top of the hair (an open head) and under the chin.
 *   PAPER is the white paper border: the head's silhouette inside the cut, grown by 12px, with a torn jitter.
 *   Both were traced from the photo's alpha with OpenCV and are in the photo's pixel space.
 * OBJECTS: the things the head is stuffed with, drawn as flat SVG. Each gets a white paper border and a soft
 *   shadow from the sticker filter, so it reads as a cut-out. Colours are neutral greys plus --fx-accent. */

export const PHOTO = { src: 'photos/01-burgundy-shirt.webp', w: 1122, h: 1402 };
export const HEAD_VIEW = { x: 366, y: 40, w: 374, h: 338 };

export const CLIP = 'M360 76L369 73L378 77L387 69L396 74L405 70L414 65L423 70L432 63L441 66L450 61L459 62L468 68L477 74L486 67L495 70L504 76L513 81L522 78L531 77L540 86L550 73L560 80L570 71L580 68L590 65L600 66L610 70L620 60L629 66L638 68L648 65L657 68L666 63L675 64L685 67L694 74L703 71L712 71L722 75L731 75L740 76L740 298L731 303L722 304L713 301L704 305L695 306L685 310L676 309L667 307L658 314L649 308L640 311L630 318L620 318L610 325L600 325L590 335L580 340L570 342L560 349L550 345L540 349L530 349L520 349L510 349L500 353L490 349L480 340L470 336L460 326L450 327L440 321L430 321L420 318L410 311L400 309L390 309L380 301L370 302L360 300Z';

export const PAPER = 'M617 51L611 54L605 56L601 51L594 55L588 54L582 55L576 53L570 60L564 61L558 62L552 59L546 61L540 62L534 67L528 65L522 66L515 64L509 61L504 62L498 59L492 57L486 57L480 57L474 55L468 54L463 54L456 53L450 56L444 60L438 64L434 71L432 78L430 83L428 89L428 98L419 100L414 106L412 111L411 118L409 125L407 131L406 138L401 142L404 150L404 156L402 161L402 167L401 173L403 179L402 185L402 191L400 197L392 200L388 205L381 211L380 217L381 223L379 229L378 235L381 241L389 244L390 246L394 248L394 253L391 259L393 264L393 270L392 277L397 283L400 286L409 285L413 288L409 297L412 301L414 306L412 314L415 318L416 325L419 332L425 334L432 332L440 330L444 336L451 337L455 340L461 343L466 349L473 348L480 353L484 361L490 364L496 366L502 365L508 363L515 362L521 360L527 361L533 360L539 358L545 357L551 357L557 359L563 361L569 361L575 353L582 354L588 352L594 349L599 342L604 336L610 334L616 333L622 329L630 331L637 331L643 327L647 321L654 324L661 326L664 322L672 321L679 321L685 320L691 320L695 318L699 312L704 308L702 301L704 296L705 291L701 283L705 277L714 275L716 269L714 262L716 256L718 251L727 246L727 239L723 233L727 227L726 221L723 215L718 209L715 203L708 197L707 191L712 185L709 179L706 173L706 166L703 161L705 154L703 148L700 144L698 137L696 131L693 126L695 118L691 114L688 107L683 102L683 93L677 89L673 83L670 76L668 69L662 65L659 57L651 55L645 53L639 54L632 55L627 51L620 51Z';

const tv = {
  view: '0 -16 140 130',
  body: `<path d="M62 8 L46 -10 M78 8 L96 -12" class="fxpc-sd" stroke-width="3.5" stroke-linecap="round"/>
    <path d="M38 96 L28 110 M102 96 L112 110" class="fxpc-sd" stroke-width="6" stroke-linecap="round"/>
    <rect x="4" y="8" width="132" height="90" rx="16" class="fxpc-l"/>
    <rect x="14" y="18" width="86" height="64" rx="10" class="fxpc-d"/>
    <rect x="38" y="34" width="38" height="27" rx="8" class="fxpc-a"/><path d="M52 40 L52 55 L65 47.5 Z" class="fxpc-w"/>
    <rect x="22" y="70" width="70" height="3.5" rx="1.75" class="fxpc-m"/><rect x="22" y="70" width="30" height="3.5" rx="1.75" class="fxpc-a"/>
    <circle cx="119" cy="34" r="8" class="fxpc-m"/><circle cx="119" cy="57" r="6" class="fxpc-m"/>
    <path d="M110 74 h18 M110 80 h18 M110 86 h18" class="fxpc-sm" stroke-width="2.5" stroke-linecap="round"/>`,
};

const mic = {
  view: '0 0 60 152',
  body: `<rect x="8" y="4" width="44" height="54" rx="22" class="fxpc-m"/>
    <path d="M12 18 H48 M9 28 H51 M9 38 H51 M12 48 H48 M20 6 V56 M30 4 V58 M40 6 V56" class="fxpc-sd" stroke-width="1" opacity=".45"/>
    <rect x="9" y="54" width="42" height="9" rx="3" class="fxpc-d"/>
    <path d="M13 63 L47 63 L38 146 Q30 151 22 146 Z" class="fxpc-d"/>
    <rect x="25" y="76" width="10" height="16" rx="4" class="fxpc-m"/><rect x="19" y="112" width="22" height="5" class="fxpc-a"/>`,
};

const ticket = {
  view: '0 0 164 80',
  body: `<path d="M6 4 H158 V32 A8 8 0 0 0 158 48 V76 H6 V48 A8 8 0 0 0 6 32 Z" class="fxpc-a"/>
    <path d="M120 10 V70" class="fxpc-son" stroke-width="2" stroke-dasharray="4 4"/>
    <text x="18" y="36" class="fxpc-tt">ADMIT</text><text x="18" y="60" class="fxpc-tt">ONE</text>
    <text x="139" y="40" class="fxpc-ts" transform="rotate(-90 139 40)" text-anchor="middle">No. 027</text>`,
};

const bubble = {
  view: '0 0 124 98',
  body: `<path d="M18 6 H106 Q118 6 118 18 V58 Q118 70 106 70 H54 L30 92 L36 70 H18 Q6 70 6 58 V18 Q6 6 18 6 Z" class="fxpc-l"/>
    <text x="62" y="51" class="fxpc-tb" text-anchor="middle">ha!</text>`,
};

const play = {
  view: '0 0 100 100',
  body: `<circle cx="50" cy="50" r="46" class="fxpc-a"/><path d="M40 30 L40 70 L72 50 Z" class="fxpc-w"/>`,
};

const book = {
  view: '0 0 92 122',
  body: `<rect x="12" y="10" width="74" height="106" rx="4" class="fxpc-l"/>
    <path d="M80 16 V110 M76 14 V112" class="fxpc-sm" stroke-width="1.2"/>
    <rect x="4" y="4" width="74" height="108" rx="5" class="fxpc-b"/><rect x="4" y="4" width="13" height="108" rx="4" class="fxpc-d" opacity=".55"/>
    <rect x="26" y="28" width="40" height="6" rx="2" class="fxpc-l"/><rect x="26" y="40" width="28" height="4" rx="2" class="fxpc-l" opacity=".7"/>
    <circle cx="46" cy="78" r="12" class="fxpc-a"/>`,
};

/* stuffed: centre in % of the head box, width in % of the head width, start rotation.
 * wide / tall: where it lands after it pops, centre as a fraction of the stage, and its rotation there. */
export const OBJECTS = [
  { id: 'mic', art: mic, label: 'microphone', stuffed: [24, 2, 15, -26], wide: [0.16, 0.58, -14], tall: [0.1, 0.56, -14], depth: 1.4 },
  { id: 'book', art: book, label: 'book', stuffed: [37, -4, 19, -12], wide: [0.27, 0.35, -8], tall: [0.17, 0.31, -8], depth: 1.0 },
  { id: 'tv', art: tv, label: 'television', stuffed: [58, -8, 38, 7], wide: [0.5, 0.31, 3], tall: [0.5, 0.41, 3], depth: 1.6 },
  { id: 'play', art: play, label: 'play button', stuffed: [44, 4, 15, -8], wide: [0.13, 0.85, -10], tall: [0.26, 0.53, -10], depth: 1.2 },
  { id: 'ticket', art: ticket, label: 'ticket', stuffed: [76, 4, 27, 20], wide: [0.74, 0.34, 12], tall: [0.83, 0.29, 12], depth: 1.3 },
  { id: 'bubble', art: bubble, label: 'speech bubble', stuffed: [68, -14, 22, 10], wide: [0.85, 0.6, 6], tall: [0.88, 0.53, 6], depth: 1.8 },
];

export const objectSvg = (o, filterId) => `<svg viewBox="${o.art.view}" aria-hidden="true" focusable="false" overflow="visible"><g filter="url(#${filterId})">${o.art.body}</g></svg>`;

/* the sticker filter: a white paper border grown from the shape, and a soft drop shadow under it */
export const stickerFilter = (id, radius) => `<filter id="${id}" x="-30%" y="-30%" width="160%" height="170%" color-interpolation-filters="sRGB">
  <feMorphology in="SourceAlpha" operator="dilate" radius="${radius}" result="grow"/>
  <feFlood flood-color="#fff"/><feComposite in2="grow" operator="in" result="paper"/>
  <feGaussianBlur in="grow" stdDeviation="${radius * 1.2}" result="blur"/><feOffset in="blur" dy="${radius * 1.1}" result="drop"/>
  <feFlood flood-color="#000" flood-opacity=".38"/><feComposite in2="drop" operator="in" result="shadow"/>
  <feMerge><feMergeNode in="shadow"/><feMergeNode in="paper"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>`;
