'use strict';

const form = document.querySelector('#acceso');
const password = document.querySelector('#clave');
const submit = document.querySelector('#abrir');
const status = document.querySelector('#estado');
const entrance = document.querySelector('#entrada');
const guide = document.querySelector('#guia');
const frame = document.querySelector('#recorrido');
const close = document.querySelector('#cerrar');
const keyPattern = /^[A-Za-z0-9_-]{43}$/;
const guideRoutes = /^#(?:paris|venecia|florencia|roma|barcelona|madrid)(?:\?dia=\d{2}(?:&plan=orsay)?)?$/;
let guideUrl;

const message = text => { status.textContent = text; };
const setBusy = busy => {
  submit.disabled = busy;
  form.setAttribute('aria-busy', String(busy));
};
const decode = value => Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='), c => c.charCodeAt(0));

function lock() {
  if (!guideUrl) return;
  frame.removeAttribute('src');
  URL.revokeObjectURL(guideUrl);
  guideUrl = undefined;
  guide.hidden = true;
  entrance.hidden = false;
  password.focus();
  message('');
}

close.addEventListener('click', lock);
window.addEventListener('pagehide', lock);

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  if (!window.isSecureContext || !window.crypto?.subtle || !window.DecompressionStream) {
    message('Abrí la dirección HTTPS con un navegador actualizado para consultar la guía.');
    return;
  }
  const enteredKey = password.value.trim();
  if (!keyPattern.test(enteredKey)) {
    message('Pegá la clave familiar completa.');
    return;
  }
  setBusy(true);
  message('Cargando la guía…');
  try {
    const response = await fetch('./guia.cifrada', { cache: 'no-store', credentials: 'omit', redirect: 'error' });
    if (!response.ok) throw new Error('download');
    const payload = new Uint8Array(await response.arrayBuffer());
    if (payload.length <= 28 || payload.length > 25 * 1024 * 1024) throw new Error('download');

    const key = await crypto.subtle.importKey('raw', decode(enteredKey), 'AES-GCM', false, ['decrypt']);
    let bytes;
    try {
      bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: payload.subarray(0, 12) }, key, payload.subarray(12));
    } catch {
      message('La clave no abrió la guía. Revisá si copiaste todos los caracteres.');
      return;
    }
    const decompressed = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const html = await new Response(decompressed).text();
    guideUrl = URL.createObjectURL(new Blob([html], { type: 'text/html; charset=utf-8' }));
    const route = guideRoutes.test(location.hash) ? location.hash : '';
    frame.src = guideUrl + route;
    entrance.hidden = true;
    guide.hidden = false;
    close.focus();
    message('');
  } catch {
    message('No se pudo cargar la guía. Confirmá que los dos archivos estén publicados y volvé a intentar.');
  } finally {
    password.value = '';
    setBusy(false);
  }
});
