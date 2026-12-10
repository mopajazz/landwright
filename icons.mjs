// One 24-unit family. Tools are one plain mark each (v2.19, at the user's request): a caret up for Raise,
// a caret down for Lower, a wave for Smooth, a line for Flatten. The big label beside each mark carries the meaning.
const paths={
 path:'<path d="M4 19 20 5" stroke-width="2.6" stroke-dasharray="3.2 3.6"/>',
 river:'<path d="M9 3c8 4-3 11 6 18" stroke-width="2.6"/>',

 raise:'<path d="m5 16 7-8 7 8" stroke-width="2.8"/>',
 lower:'<path d="m5 8 7 8 7-8" stroke-width="2.8"/>',
 smooth:'<path d="M3 13c3-5 6-5 9-1s6 4 9-1" stroke-width="2.6"/>',
 flatten:'<path d="M4 18h16" stroke-width="2.8"/>',
 land:'<path d="M6 12c0-5 4-7 8-6 5 1 6 6 4 9-2 4-9 4-11 1-1-1-1-3-1-4Z" stroke-width="2.4"/>',
 paint:'<circle cx="12" cy="12" r="5.5" fill="currentColor" stroke="none"/>',
 erase:'<path d="m3 14 9-10a2 2 0 0 1 3 0l6 5a2 2 0 0 1 0 3l-8 9H9l-6-5a2 2 0 0 1 0-2Z" fill="currentColor" fill-opacity=".2"/><path d="m8 9 10 9M13 21h9"/>',
 settings:'<path d="M3 6h18M3 12h18M3 18h18"/><circle cx="8" cy="6" r="2" fill="var(--panel)"/><circle cx="16" cy="12" r="2" fill="var(--panel)"/><circle cx="9" cy="18" r="2" fill="var(--panel)"/>'
};
export function toolIcon(name){return `<svg class="tool-icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${paths[name]||paths.paint}</svg>`;}
