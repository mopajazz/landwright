// The app/ modules import each other as 'lw/…' through the page's import map.
// This gives Node the same mapping.
import {registerHooks} from 'node:module';
const base=new URL('../../app/lw/',import.meta.url);
registerHooks({resolve:(id,context,next)=>next(id.startsWith('lw/')?new URL(id.slice(3),base).href:id,context)});
export const {coastStroke}=await import('lw/brushes.mjs');
