const glyphs={
  trophy:'<path d="M6.5 3h11v5.5a5.5 5.5 0 0 1-11 0ZM6.5 5H2v1.5Q2 12 8.3 12.5M17.5 5H22v1.5q0 5.5-6.3 6M12 14v4m-4 3h8m-6-3h4l1 3H9Z"/>',
  medal:'<path d="m5 2 4.4 7.5M19 2l-4.4 7.5M5 2h5l4 7m5-7h-5l-2 3.5"/><circle cx="12" cy="15.5" r="6.5"/><path d="m10 15.5 1.5 1.5 2.8-3"/>',
  turn:'<path d="M5 7c-7 3-4 10 7 10 12 0 14-8 4-10l2-3m-2 3 3 3M11 3v18" />',
  rack:'<path d="M3 8v11a1 1 0 001 1h16a1 1 0 001-1V8M3 14h18M7 11V5h10v6m-5 3v2" />',
  solo:'<circle cx="10" cy="10" r="7"/><path d="M16 16 21 21M10 7v6M7 10h6"/>',
  brush:'<path d="m9 13 9-10c3-2 5 0 3 3l-10 9M10 15c1 4-3 6-8 6 3-2 1-9 8-6Z"/>',
  tune:'<path d="M3 7h12m4 0h2M3 17h2m4 0h12"/><circle cx="17" cy="7" r="2.5"/><circle cx="7" cy="17" r="2.5"/>',
  cards:'<g transform="rotate(11 14 12)"><rect x="7" y="3" width="13" height="17" rx="2"/><path d="m10 14 3-4 4 5M15 7h.2"/></g><path d="M4 6 2.5 7l1 13q0 2 2 2l7-1"/>',
  down:'<path d="m6 9 6 6 6-6"/>', up:'<path d="m6 15 6-6 6 6"/>',
  pen:'<path d="m4 16-1 5 5-1L21 7q1-1 0-2l-2-2q-1-1-2 0ZM14 6l4 4M4 16l4 4M13 21h8"/>',
  cube:'<path d="m12 2 9 5v10l-9 5-9-5V7Zm0 20V12l9-5M3 7l9 5m-5-7 9 5"/>',
  sound:'<path d="M3 9v6h4l5 4V5L7 9ZM16 8q3 4 0 8M19 5q6 7 0 14"/>',
  mute:'<path d="M3 9v6h4l5 4V5L7 9Zm13 1 5 5m0-5-5 5"/>',
  help:'<circle cx="12" cy="12" r="9.5"/><path d="M9 9a3 3 0 1 1 4 2.8q-1 .4-1 2M12 17h.01" stroke-width="2.2"/>',
  gallery:'<rect x="3" y="5" width="18" height="15" rx="2.5"/><circle cx="9" cy="10" r="1.5"/><path d="m5 19 5-5 2 2 4-5 5 6"/>',
  spark:'<path d="M10 3q.7 8 8 9-7.3 1-8 9-.7-8-8-9 7.3-1 8-9Z" fill="currentColor" stroke-width="1.3"/><path d="M19 2v5m-2.5-2.5h5m-2 12v4m-2-2h4"/>',
  layers:'<path d="m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
  refresh:'<path d="M4 5v5h5M4 10a8.2 8.2 0 1 1 1 7"/>',
  undo:'<path d="M8 5 3 10l5 5m-5-5h10q8 0 8 9"/>',
  redo:'<path d="m16 5 5 5-5 5m5-5H11q-8 0-8 9"/>',
  minus:'<path d="M5 12h14"/>',plus:'<path d="M5 12h14M12 5v14"/>',
  fit:'<path d="M4 9V4h5M4 15v5h5M15 4h5v5m-5 11h5v-5"/>',
  grip:'<path d="M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01" stroke-width="3"/>',
  eye:'<path d="M2 12Q12-2 22 12 12 26 2 12Z"/><circle cx="12" cy="12" r="3"/>',
  hidden:'<path d="m3 3 18 18M9 6q7-2 13 6l-3 4M6 7l-4 5q6 9 14 6"/>',
  x:'<path d="M6 6l12 12M18 6 6 18"/>',
  trash:'<path d="M3 6h18m-13 0 1-3h6l1 3M5 6l1 13q0 2 2 2h8q2 0 2-2l1-13M10 10v7m4-7v7"/>',
  copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16q-2 0-2-2V5q0-2 2-2h9q2 0 2 2"/>',
  unlocked:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0M12 14v3"/>',
  lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 5v2"/>',
  height:'<path d="M4 4h16M4 20h16M12 7v10m-3-7 3-3 3 3m-6 4 3 3 3-3"/>',
  play:'<path d="M6 4v16l14-8Z" fill="currentColor"/>', pause:'<path d="M8 5v14m8-14v14" stroke-width="4"/>',
  mouse:'<rect x="6" y="2" width="12" height="20" rx="6"/><path d="M12 6v4"/>',
  check:'<path d="m4 13 5 5L20 6"/>',
  download:'<path d="M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5"/>',upload:'<path d="M12 3v12m-5-7 5-5 5 5M4 15v5h16v-5"/>',
  front:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 12h6m-3-3v6"/>',
  compare:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 2v20m1-8 3-3 5 6"/>',
  camera:'<path d="M3 7h4l2-3h6l2 3h4q1 0 1 2v10q0 1-2 1H4q-2 0-2-1V9q0-2 1-2Z"/><circle cx="12" cy="13" r="4"/>',
  drop:'<path d="M12 2Q5 11 5 14a7 7 0 0 0 14 0Q19 11 12 2Z"/>',
  scissors:'<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="m8 8 13 12M8 16 21 4"/>',
  center:'<circle cx="12" cy="12" r="7"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/>',
  left:'<path d="M2 12a10 5 0 1 0 20 0 10 5 0 1 0-20 0ZM7 5l-3 4 5 1"/>'
};
function icon(k){ return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">'+glyphs[k]+'</svg>'}
document.querySelectorAll('[data-i]').forEach(i=>i.outerHTML=icon(i.dataset.i));

toolArt.border=`<svg viewBox="0 0 56 56" width="56" height="56" fill="none" stroke="#473c39" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
 <g transform="rotate(-10 28 28)">
 <path fill="#c8864c" fill-rule="evenodd" d="M10 10H46V51H10ZM17 17V44H39V17Z"/>
 <path fill="#ffda79" fill-rule="evenodd" d="M10 6H46V47H10ZM17 13V40H39V13Z"/>
 <path stroke="#ac5630" stroke-width="1.5" stroke-dasharray="2.5 3" d="M13.5 10H42.5V43.5H13.5Z"/>
 <path stroke="#fff3d7" d="M12 8H44"/>
 </g>
 <g transform="rotate(12 32 28)"><path d="M22 17H41V41H22Z" fill="#fff4d3"/><path d="M22 35L29 27L33 31L36 29L41 35V41H22Z" fill="#71bda1"/><circle cx="34" cy="23" r="2.6" fill="#ff975c"/></g></svg>`;
