// A full-screen page from another site over the hub (balena variable STAGE_URL; off when it's empty).
// The page stays loaded but hidden. It asks for the screen with {stage:'open'}: the music pauses, the page
// shows and gets {stage:'ready'}. {stage:'close'} hides it again and the music goes on.
// While open it may play short fragments: {stage:'play', id, query, at (0-1 of the song), ms}, answered with
// {stage:'played', id, ok, title, artist}; {stage:'stop'} pauses. On close the earlier playlist comes back.
import { $, call } from './ui.js';

let ctx, origin, waiting = null;
const box = () => $('stage');
export const isOpen = () => !box().hidden;

export function init(c) {
  ctx = c;
  window.addEventListener('message', (e) => {
    if (!origin || e.origin !== origin || e.source !== box().firstChild?.contentWindow) return;
    if (e.data?.stage === 'open') open();
    if (e.data?.stage === 'close') close();
    if (e.data?.stage === 'play' && isOpen()) play(e.data);
    if (e.data?.stage === 'stop' && isOpen()) call(ctx.socket, 'stage:stop');
  });
}

export function setUrl(url) {
  if (!url || box().firstChild) return;
  origin = new URL(url).origin;
  const f = document.createElement('iframe');
  f.allow = 'autoplay';
  f.title = 'Stage';
  f.src = url;
  box().append(f);
}

async function open() {
  clearTimeout(waiting);
  // never in the middle of a quiz
  if (ctx.state.game?.active) return (waiting = setTimeout(open, 2000));
  if (!isOpen() && ctx.state.player?.playing) {
    sessionStorage.setItem('stage-resume', '1');
    await call(ctx.socket, 'player:cmd', { action: 'pause' });
  }
  window.dispatchEvent(new Event('wexer:activity')); // close the screensaver
  box().hidden = false;
  box().firstChild.focus();
  box().firstChild.contentWindow.postMessage({ stage: 'ready' }, origin);
}

async function play({ id, query, at, ms }) {
  const res = await call(ctx.socket, 'stage:play', { query, at, ms });
  box().firstChild?.contentWindow.postMessage({ stage: 'played', id, ...res }, origin);
}

async function close() {
  clearTimeout(waiting);
  box().hidden = true;
  window.dispatchEvent(new Event('wexer:activity'));
  const resume = sessionStorage.getItem('stage-resume');
  sessionStorage.removeItem('stage-resume');
  // the music was paused when the page opened: put the old song back (paused), then play if it was playing
  await call(ctx.socket, 'stage:restore');
  if (resume) call(ctx.socket, 'player:cmd', { action: 'play' });
}
