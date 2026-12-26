'use strict';

/* Line drawings: one for the header of each section, the two raised hands, and the interviewer. Decoration only. */
const ART = (() => {
  const wrap = (body, box = '0 0 220 150') => `<svg viewBox="${box}" aria-hidden="true" fill="none" stroke="#161613" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  const W = 'fill="#fff"', R = 'fill="#161613"', K = 'fill="#161613"', no = 'stroke="none"';
  const face = `<path d="M22 150c0-34 12-48 34-54l12-4h24l12 4c22 6 34 20 34 54z" ${K}/><path d="M66 84v14c5 11 23 11 28 0V84" ${W}/><path d="M68 98l12 16 12-16" ${W}/>
    <path d="M52 50c-1 28 10 44 28 44s29-16 28-44c0-16-12-26-28-26S53 34 52 50z" ${W}/><path d="M48 62c-8-34 8-50 34-50 24 0 38 16 30 50l-4 14c0-18-4-26-10-34-14 6-30 4-38-2-6 6-8 16-8 34z" ${R}/>
    <path d="M69 62v2M91 62v2M80 62l-3 9h5M71 80c6 5 13 5 18 0"/>`;
  const loop = (x, y) => `<path d="M${x + 20} ${y - 27}c-26-9-52 4-52 27s24 34 50 30 38-28 26-46-42-22-60-8" stroke-width="2.6"/>`;
  const fist = (x, fingers) => [0, 1, 2, 3].map((i) => `<rect x="${x + (i % 3 ? 2 : 6)}" y="${212 + i * 23}" width="${fingers - (i % 3 ? 4 : 12)}" height="25" rx="12" ${W}/>`).join('');
  const sleeve = (x, lean) => `<path d="M${x - 4} 334h100l${10 + lean} 170H${x - 22 + lean}z" ${K}/><rect x="${x - 10}" y="306" width="112" height="30" rx="5" ${W}/><path stroke="#e0622f" stroke-width="2.6" d="${[10, 26, 43, 60, 76].map((d, i) => `M${x + d} ${352 + (i * 37) % 40}l${lean / 4} ${54 + (i * 23) % 30}M${x + d + lean / 3} ${436 + (i * 19) % 24}l${lean / 5} 40`).join('')}"/>`;
  /* the hero: a raised microphone, a thumbs up, and one real number between them */
  const hands = (num, label) => `<svg viewBox="0 0 520 500" preserveAspectRatio="xMidYMax meet" aria-hidden="true" fill="none" stroke="#161613" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
    ${sleeve(84, -26)}<rect x="112" y="150" width="32" height="150" rx="8" ${K}/><circle cx="128" cy="128" r="38" ${W}/><path stroke-width="2.6" d="M96 112l48 48M106 98l54 54M124 91l40 40M160 112l-48 48M150 98l-54 54M132 91l-40 40"/><path d="M92 158h72" stroke-width="9"/>
    ${fist(80, 98)}<path d="M84 306c-10-20-14-44-8-66 4-14 20-12 22 2l2 26" ${W}/>
    ${sleeve(346, 26)}<path d="M352 306V222c0-16 14-26 16-44l4-34c2-18 30-18 31 2l-3 66z" ${W}/>${fist(362, 88)}<path d="M352 226v80"/>
    <path d="M58 176l-22-8M54 200l-24 4M66 152l-16-16M440 160l18-16M448 184l24-8M446 206l22 6" stroke-width="3"/>
    <g font-family="Red Hat Display, Nirmala UI, Noto Sans, sans-serif" font-weight="800" text-anchor="middle"><g fill="none">${loop(48, 62)}${loop(186, 40)}${loop(334, 40)}${loop(470, 62)}</g>
    <g ${K} ${no}><text x="55" y="72" font-size="27">Aa</text><text x="193" y="50" font-size="27">अ</text><text x="341" y="50" font-size="27">த</text><text x="477" y="72" font-size="27">অ</text><text x="258" y="168" font-size="92" letter-spacing="-3">${num}</text><text x="258" y="198" font-size="19" letter-spacing=".5">${label}</text></g></g></svg>`;
  const badge = `<svg class="badge" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="59" fill="#e9eaeb" stroke="#161613" stroke-width="1.5"/><path id="badge-line" d="M60 60m-45 0a45 45 0 1 1 90 0a45 45 0 1 1-90 0" fill="none"/><text font-family="Red Hat Display, sans-serif" font-weight="700" font-size="12.5" fill="#161613"><textPath href="#badge-line" textLength="278">Say it out loud · Say it out loud · </textPath></text><circle cx="60" cy="60" r="33" fill="#161613"/><path d="M60 42a6 6 0 0 0-6 6v11a6 6 0 0 0 12 0V48a6 6 0 0 0-6-6zM47 58a13 13 0 0 0 26 0M60 71v7M53 78h14" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/></svg>`;
  return {
    hands, badge,
    interviewer: wrap(face, '14 4 132 146'),
    practice: wrap(`<path d="M10 138h200"/><path d="M20 22h84a8 8 0 0 1 8 8v40a8 8 0 0 1-8 8H56L38 96V78H20a8 8 0 0 1-8-8V30a8 8 0 0 1 8-8z" ${W}/><path d="M34 42h54M34 56h34"/><path d="M130 48h68a8 8 0 0 1 8 8v36a8 8 0 0 1-8 8v18l-18-18h-50a8 8 0 0 1-8-8V56a8 8 0 0 1 8-8z" ${R}/><path d="M142 70v10M154 62v26M166 68v14M178 60v30M190 70v10" stroke="#fff"/><path d="M76 138v-14M64 138h24M62 108a14 14 0 0 0 28 0" /><rect x="68" y="88" width="16" height="30" rx="8" ${K}/>`),
    targets: wrap(`<path d="M10 138h200"/><path d="M26 16h62l22 22v96H26z" ${W}/><path d="M88 16v22h22"/><circle cx="52" cy="46" r="11" ${R}/><path d="M40 74h54M40 90h54M40 106h34"/><circle cx="164" cy="86" r="42" ${W}/><circle cx="164" cy="86" r="26" ${R}/><circle cx="164" cy="86" r="9" ${W}/><path d="M164 86l36-46M200 40l-2-16 14-12 2 14 6-2M200 40l16-2 "/>`),
    skills: wrap(`<path d="M10 138h200"/><path d="M26 100h30v38H26zM72 76h30v62H72zM164 26h30v112h-30z" ${W}/><path d="M118 52h30v86h-30z" ${R}/><path d="M179 26V4l24 8-24 8" ${K}/><path d="M32 78l36-28 34 6 40-32" stroke-dasharray="1 9"/>`),
    jobs: wrap(`<path d="M10 138h200"/><path d="M26 52h120v82H26z" ${W}/><path d="M64 52V34h44v18"/><path d="M26 52h120v30c-34 14-86 14-120 0z" ${R}/><path d="M80 82h12v14H80z" ${W}/><circle cx="164" cy="80" r="28" ${W}/><path d="M184 101l22 26" stroke-width="8"/><path d="M152 80l9 9 16-18" stroke="#161613" stroke-width="5"/>`),
    studio: wrap(`<path d="M10 138h200"/><path d="M110 60c-22-16-56-18-84-10v78c28-8 62-6 84 10z" ${W}/><path d="M110 60c22-16 56-18 84-10v78c-28-8-62-6-84 10z" ${W}/><path d="M42 72c16-3 34-2 50 5M42 90c16-3 34-2 50 5M128 77c16-7 34-8 50-5M128 95c16-7 34-8 50-5"/><path d="M98 40c-12-10-6-32 12-32s24 22 12 32v8H98z" ${R}/><path d="M80 18l-9-4M140 18l9-4M76 36l-9 3M144 36l9 3"/>`),
    history: wrap(`<path d="M10 138h200"/><path d="M24 20h132v100H24z" ${W}/><path d="M38 98l26-18 22 8 26-34 28-12" stroke="#161613" stroke-width="5"/><g ${K} ${no}><circle cx="38" cy="98" r="5"/><circle cx="64" cy="80" r="5"/><circle cx="86" cy="88" r="5"/><circle cx="112" cy="54" r="5"/><circle cx="140" cy="42" r="5"/></g><circle cx="170" cy="98" r="32" ${R}/><path d="M170 80v20l13 8" stroke="#fff"/>`),
    sarvam: wrap(`<path d="M10 138h200"/><path d="M60 40h100v98H60z" ${W}/><path d="M84 64h52v50H84z" ${R}/><path d="M98 100l12-24 12 24M103 92h14" stroke="#fff"/><path d="M60 58H36M60 78H26M60 98H36M160 58h24M160 78h34M160 98h24M84 40V18M110 40V8M136 40V18"/><g ${K} ${no}><circle cx="33" cy="58" r="5"/><circle cx="23" cy="78" r="5"/><circle cx="33" cy="98" r="5"/><circle cx="187" cy="58" r="5"/><circle cx="197" cy="78" r="5"/><circle cx="187" cy="98" r="5"/></g>`),
    settings: wrap(`<path d="M10 138h200"/><path d="M30 20h160v104H30z" ${W}/><path d="M50 46h120M50 72h120M50 98h120"/><circle cx="84" cy="46" r="10" ${R}/><circle cx="140" cy="72" r="10" ${K}/><circle cx="104" cy="98" r="10" ${R}/>`),
  };
})();

document.querySelectorAll('.panel').forEach((p) => {
  const head = p.querySelector('.pagehead');
  if (head && p.dataset.panel !== 'home' && ART[p.dataset.panel]) head.insertAdjacentHTML('beforeend', `<div class="headart">${ART[p.dataset.panel]}</div>`);
});
document.querySelector('#gate .headart').innerHTML = ART.hands('11', 'LANGUAGES');
document.querySelectorAll('.pagehead.big').forEach((h) => h.insertAdjacentHTML('beforeend', ART.badge));
