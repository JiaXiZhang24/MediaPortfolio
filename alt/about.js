const gallery = document.querySelector('#portraitGallery');
const portrait = document.querySelector('#portraitImage');
const count = document.querySelector('#portraitCount');
const status = document.querySelector('#galleryStatus');
const photos = [
  ['portrait-cover.png', "Cathy's blue-toned portrait, as designed on her personal card"],
  ['portrait-1.jpg', 'Cathy in a white dress on an outdoor stair landing'],
  ['portrait-2.jpg', 'A softly lit portrait of Cathy beside a window'],
  ['portrait-3.jpg', 'Cathy in sunglasses beside her laptop'],
  ['portrait-4.jpg', 'Cathy against a blue portrait backdrop'],
];
let current = 0;
let request = 0;
async function showPhoto(step) {
  current = (current + step + photos.length) % photos.length;
  const selected = current;
  const token = ++request;
  const next = new Image();
  const source=photos[selected][0];
  next.src = document.documentElement.dataset.homeSection==='about'?`assets/about/previews/${source.replace(/\.(png|jpg)$/i,'.webp')}`:`assets/about/${source}`;
  try { await next.decode(); } catch { return; }
  if (token !== request) return;
  portrait.src = next.src;
  portrait.alt = photos[selected][1];
  count.textContent = `${String(selected + 1).padStart(2, '0')} / 05`;
  status.textContent = `Photo ${selected + 1} of ${photos.length}. ${photos[selected][1]}.`;
}
document.querySelector('#previousPortrait').addEventListener('click', () => showPhoto(-1));
document.querySelector('#nextPortrait').addEventListener('click', () => showPhoto(1));
gallery.addEventListener('keydown', event => {
  if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
  event.preventDefault();
  showPhoto(event.key === 'ArrowLeft' ? -1 : 1);
});
let gesture;
gallery.addEventListener('pointerdown', event => {
  if (!event.isPrimary || event.target.closest('button') || (event.pointerType === 'mouse' && event.button !== 0)) return;
  gesture = {id:event.pointerId,x:event.clientX,y:event.clientY};
  gallery.setPointerCapture(event.pointerId);
});
gallery.addEventListener('pointerup', event => {
  if (!gesture || gesture.id !== event.pointerId) return;
  const dx = event.clientX - gesture.x;
  const dy = event.clientY - gesture.y;
  gesture = null;
  if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy) * 1.3) showPhoto(dx < 0 ? 1 : -1);
});
gallery.addEventListener('pointercancel', () => { gesture = null; });
let lastWheel = 0;
gallery.addEventListener('wheel', event => {
  if (Math.abs(event.deltaX) < 10 || Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
  event.preventDefault();
  if (performance.now() - lastWheel < 500) return;
  lastWheel = performance.now();
  showPhoto(event.deltaX > 0 ? 1 : -1);
}, {passive:false});
const dialog = document.querySelector('#unicornDialog');
document.querySelectorAll('.unicorn-stamp').forEach(button => {
  button.addEventListener('click', () => dialog.showModal());
});
document.querySelector('#closeUnicorn').addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  const bounds = dialog.getBoundingClientRect();
  if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) dialog.close();
});
