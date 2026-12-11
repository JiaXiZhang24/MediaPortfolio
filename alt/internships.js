const section = document.querySelector('[data-internships]');
const viewer = document.querySelector('#internshipsViewer');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

if (section && viewer) {
  const tabs = [...section.querySelectorAll('[data-internships-category]')];
  const panels = [...section.querySelectorAll('[data-internships-panel]')];
  section.classList.add('internships-is-enhanced');
  section.querySelector('.internships-tabs').setAttribute('role', 'tablist');

  function selectCategory(name, focus = false) {
    for (const tab of tabs) {
      const selected = tab.dataset.internshipsCategory === name;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-selected', String(selected));
      tab.setAttribute('aria-controls', `internships-${tab.dataset.internshipsCategory}`);
      tab.tabIndex = selected ? 0 : -1;
      if (selected && focus) tab.focus({preventScroll:true});
    }
    for (const panel of panels) {
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', `internships-tab-${panel.dataset.internshipsPanel}`);
      panel.hidden = panel.dataset.internshipsPanel !== name;
    }
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      selectCategory(tab.dataset.internshipsCategory);
    });
    tab.addEventListener('keydown', event => {
      const keys = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
      if (!keys.includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1
        : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      selectCategory(tabs[next].dataset.internshipsCategory, true);
    });
  });
  const categories = new Set(tabs.map(tab => tab.dataset.internshipsCategory));
  const requested = new URL(location.href).searchParams.get('internship-category');
  const categoryFromHash = () => location.hash.replace(/^#internships-/, '');
  selectCategory(categories.has(categoryFromHash()) ? categoryFromHash() : categories.has(requested) ? requested : 'branding');
  addEventListener('hashchange', () => {
    const category = categoryFromHash();
    if (categories.has(category)) selectCategory(category);
  });

  const viewerImage = viewer.querySelector('[data-internships-viewer-image]');
  const viewerCaption = viewer.querySelector('[data-internships-viewer-caption]');
  const viewerCount = viewer.querySelector('[data-internships-viewer-count]');
  const viewerPrevious = viewer.querySelector('[data-internships-viewer-prev]');
  const viewerNext = viewer.querySelector('[data-internships-viewer-next]');
  let currentGallery = null;
  let currentImage = 0;
  let returnFocus = null;

  function updateViewer() {
    if (!currentGallery) return;
    const item = currentGallery.images[currentImage];
    viewerImage.src = item.src;
    viewerImage.alt = item.alt;
    viewerCaption.textContent = item.caption;
    viewerCount.textContent = `${currentImage + 1} / ${currentGallery.images.length}`;
    viewerPrevious.disabled = currentImage === 0;
    viewerNext.disabled = currentImage === currentGallery.images.length - 1;
    viewer.querySelector('#internships-viewer-title').textContent = currentGallery.company;
  }
  function moveViewer(step) {
    if (!currentGallery) return;
    currentImage = Math.max(0, Math.min(currentGallery.images.length - 1, currentImage + step));
    currentGallery.goTo(currentImage, false);
    updateViewer();
  }
  function openViewer(gallery, index, trigger) {
    currentGallery = gallery;
    currentImage = index;
    returnFocus = trigger;
    updateViewer();
    document.body.classList.add('has-internships-modal');
    viewer.showModal();
  }
  viewer.querySelector('[data-internships-close]').addEventListener('click', () => viewer.close());
  viewerPrevious.addEventListener('click', () => moveViewer(-1));
  viewerNext.addEventListener('click', () => moveViewer(1));
  viewer.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    moveViewer(event.key === 'ArrowLeft' ? -1 : 1);
  });
  viewer.addEventListener('close', () => {
    document.body.classList.remove('has-internships-modal');
    const trigger = currentGallery?.triggers[currentImage] || returnFocus;
    trigger?.focus({preventScroll:true});
    currentGallery = null;
  });
  viewer.addEventListener('click', event => {
    const rect = viewer.getBoundingClientRect();
    if (event.target === viewer && (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom)) viewer.close();
  });

  section.querySelectorAll('[data-internships-gallery]').forEach(element => {
    const track = element.querySelector('.internships-slides');
    const slides = [...track.querySelectorAll('.internships-slide')];
    const previous = element.querySelector('[data-internships-prev]');
    const next = element.querySelector('[data-internships-next]');
    const count = element.querySelector('[data-internships-count]');
    const gallery = {
      company:element.dataset.company,
      triggers:slides.map(slide => slide.querySelector('[data-internships-open]')),
      images:slides.map(slide => {
        const image = slide.querySelector('img');
        return {src:image.src, alt:image.alt, caption:slide.querySelector('figcaption').textContent};
      }),
      index:0,
      goTo(index, animate = true) {
        gallery.index = Math.max(0, Math.min(slides.length - 1, index));
        track.scrollTo({left:gallery.index * track.clientWidth, behavior:animate && !reducedMotion.matches ? 'smooth' : 'instant'});
        updateControls();
      },
    };
    function updateControls() {
      count.textContent = `${gallery.index + 1} / ${slides.length}`;
      previous.disabled = gallery.index === 0;
      next.disabled = gallery.index === slides.length - 1;
      slides.forEach((slide, index) => {
        slide.setAttribute('aria-hidden', String(index !== gallery.index));
        gallery.triggers[index].tabIndex = index === gallery.index ? 0 : -1;
      });
    }
    previous.addEventListener('click', () => gallery.goTo(gallery.index - 1));
    next.addEventListener('click', () => gallery.goTo(gallery.index + 1));
    track.addEventListener('scroll', () => {
      if (!track.clientWidth) return;
      gallery.index = Math.max(0, Math.min(slides.length - 1, Math.round(track.scrollLeft / track.clientWidth)));
      updateControls();
    }, {passive:true});
    track.addEventListener('keydown', event => {
      if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      const index = event.key === 'Home' ? 0 : event.key === 'End' ? slides.length - 1
        : gallery.index + (event.key === 'ArrowRight' ? 1 : -1);
      gallery.goTo(index);
    });
    slides.forEach((slide, index) => {
      const trigger = slide.querySelector('[data-internships-open]');
      trigger.addEventListener('click', () => openViewer(gallery, index, trigger));
    });
    new ResizeObserver(() => {
      if (track.clientWidth) gallery.goTo(gallery.index, false);
    }).observe(track);
    element.querySelector('[data-internships-controls]').hidden = false;
    updateControls();
  });
}
