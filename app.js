const STORAGE_KEY = 'kareem_portfolio_v2';
const DB_NAME = 'KareemPortfolioDB_v2';
const DB_STORE = 'files';

const ADMIN_PIN_KEY = 'kareem_admin_pin_v1';
const DEFAULT_PIN = '2026';
let isAdminUnlocked = sessionStorage.getItem('kareem_admin_session') === '1';

const DEFAULT_STATE = {
  profile: {
    name: 'Kareem Saleh',
    badge: 'Content Creator • Video Editor • AI Visuals',
    bio: 'مصمم جرافيك ومخرج فيديو متخصص في صناعة فيديوهات الذكاء الاصطناعي، المونتاج السينمائي، قبل وبعد، وبناء الخطط التسويقية.',
    stat1: '+48',
    stat2: '+12M',
    stat3: '3.4x',
    email: 'hello@kareemsaleh.com',
    whatsapp: 'https://wa.me/201000000000',
    portraitKey: null
  },
  brands: [
    { id: 'b_yoker', name: 'معامل يوكير', logoKey: null },
    { id: 'b_wicker', name: 'ويكر ميديا', logoKey: null },
    { id: 'b_velgo', name: 'Velgo Travel', logoKey: null },
    { id: 'b_kvents', name: 'Kvents', logoKey: null },
    { id: 'b_ujets', name: 'يوجتس / اولو', logoKey: null },
    { id: 'b_mabaret', name: 'مبرة العصافرة', logoKey: null }
  ],
  works: []
};

let state = loadState();
let activeBrandFilter = 'all';
let capturedCoverDataUrl = null;
let editingWorkId = null;
const blobCache = new Map();

function cloneDefault() {
  return JSON.parse(JSON.stringify(DEFAULT_STATE));
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefault();
    const parsed = JSON.parse(raw);
    return {
      profile: Object.assign({}, DEFAULT_STATE.profile, parsed.profile || {}),
      brands: Array.isArray(parsed.brands) && parsed.brands.length ? parsed.brands : cloneDefault().brands,
      works: Array.isArray(parsed.works) ? parsed.works : []
    };
  } catch (e) {
    return cloneDefault();
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

async function loadRemoteFallback() {
  if (localStorage.getItem(STORAGE_KEY)) return false;
  try {
    const res = await fetch('./data.json', { cache: 'no-store' });
    if (!res.ok) return false;
    const remote = await res.json();
    state = {
      profile: Object.assign({}, DEFAULT_STATE.profile, remote.profile || {}),
      brands: Array.isArray(remote.brands) && remote.brands.length ? remote.brands : cloneDefault().brands,
      works: Array.isArray(remote.works) ? remote.works : []
    };
    saveState();
    return true;
  } catch (e) {
    return false;
  }
}

function openDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(DB_STORE)) {
        req.result.createObjectStore(DB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveBlob(blob) {
  if (!blob) return null;
  const db = await openDB();
  const key = 'f_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(DB_STORE, 'readwrite');
    tx.objectStore(DB_STORE).put(blob, key);
    tx.oncomplete = () => resolve(key);
    tx.onerror = () => reject(tx.error);
  });
}

async function getBlobUrl(key) {
  if (!key) return null;
  if (blobCache.has(key)) return blobCache.get(key);
  const db = await openDB();
  return new Promise((resolve) => {
    const tx = db.transaction(DB_STORE, 'readonly');
    const req = tx.objectStore(DB_STORE).get(key);
    req.onsuccess = () => {
      if (!req.result) return resolve(null);
      const url = URL.createObjectURL(req.result);
      blobCache.set(key, url);
      resolve(url);
    };
    req.onerror = () => resolve(null);
  });
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getYouTubeEmbed(url) {
  if (!url) return null;
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{11})/);
  return m ? 'https://www.youtube.com/embed/' + m[1] : null;
}

function findBrand(brandId) {
  return state.brands.find((b) => b.id === brandId) || state.brands[0] || { id: 'default', name: 'عام', logoKey: null };
}

function postModeLabel(w) {
  if (w.mediaMode === 'video') return 'فيديو ومونتاج';
  if (w.mediaMode === 'before-after') return 'قبل وبعد';
  const count = (w.imageKeys || []).length;
  return count > 1 ? `معرض صور (${count})` : 'تصميم / بوست';
}

function isVisitorCleanView() {
  return !isAdminUnlocked;
}

function syncAdminChrome() {
  const studioBtn = document.getElementById('open-studio-btn');
  const heroEditBtn = document.getElementById('hero-edit-btn');
  if (studioBtn) studioBtn.classList.toggle('hidden', !isAdminUnlocked);
  if (heroEditBtn) heroEditBtn.classList.toggle('hidden', !isAdminUnlocked);

  document.querySelectorAll('a, button').forEach((el) => {
    if (el.textContent && el.textContent.includes('استكشف الأقسام')) {
      el.classList.add('hidden');
    }
  });
}

function requestAdminAccess(onSuccess) {
  if (isAdminUnlocked) return onSuccess();
  const modal = document.getElementById('auth-modal');
  const form = document.getElementById('auth-form');
  const input = document.getElementById('auth-pin');
  const closeBtn = document.getElementById('close-auth-btn');
  const bg = document.getElementById('close-auth-bg');

  if (!modal || !form || !input) return onSuccess();

  const close = () => modal.classList.remove('open');
  modal.classList.add('open');
  input.value = '';
  input.focus();

  if (closeBtn) closeBtn.onclick = close;
  if (bg) bg.onclick = close;

  form.onsubmit = (e) => {
    e.preventDefault();
    const savedPin = localStorage.getItem(ADMIN_PIN_KEY) || DEFAULT_PIN;
    if (input.value.trim() === savedPin) {
      isAdminUnlocked = true;
      sessionStorage.setItem('kareem_admin_session', '1');
      syncAdminChrome();
      renderSections();
      close();
      onSuccess();
    } else {
      alert('الرمز السري غير صحيح.');
    }
  };
}

function bindFooterSecretTrigger() {
  const footerName = document.getElementById('footer-name');
  if (!footerName) return;
  let taps = 0;
  let timer = null;
  footerName.style.cursor = 'pointer';
  footerName.addEventListener('click', () => {
    taps += 1;
    clearTimeout(timer);
    timer = setTimeout(() => {
      taps = 0;
    }, 1500);
    if (taps >= 5) {
      taps = 0;
      const drawer = document.getElementById('studio-drawer');
      requestAdminAccess(() => drawer?.classList.add('open'));
    }
  });
}

/* ---------------- Render Profile & Brand Select ---------------- */
async function renderProfile() {
  const p = state.profile;
  document.getElementById('nav-name').textContent = p.name;
  document.getElementById('hero-name').textContent = p.name;
  document.getElementById('footer-name').textContent = p.name;
  document.getElementById('hero-badge').textContent = p.badge;
  document.getElementById('hero-bio').textContent = p.bio;
  document.getElementById('stat-projects').textContent = p.stat1;
  document.getElementById('stat-views').textContent = p.stat2;
  document.getElementById('stat-growth').textContent = p.stat3;
  document.getElementById('contact-email').href = 'mailto:' + p.email;
  document.getElementById('contact-email').textContent = p.email;
  document.getElementById('contact-whatsapp').href = p.whatsapp || '#';

  if (p.portraitKey) {
    const u = await getBlobUrl(p.portraitKey);
    if (u) document.getElementById('hero-portrait').src = u;
  }

  document.getElementById('p-name').value = p.name;
  document.getElementById('p-badge').value = p.badge;
  document.getElementById('p-bio').value = p.bio;
  document.getElementById('p-stat1').value = p.stat1;
  document.getElementById('p-stat2').value = p.stat2;
  document.getElementById('p-stat3').value = p.stat3;
  document.getElementById('p-email').value = p.email;
  document.getElementById('p-whatsapp').value = p.whatsapp;
}

async function renderBrands() {
  const grid = document.getElementById('brands-3d-grid');
  const select = document.getElementById('w-brand');
  const filterBar = document.getElementById('brand-filter-bar');
  const manageList = document.getElementById('brands-manage-list');

  const cards = await Promise.all(
    state.brands.map(async (b) => {
      const logoUrl = b.logoKey ? await getBlobUrl(b.logoKey) : null;
      const logoHtml = logoUrl ? '<img src="' + logoUrl + '" alt="' + escapeHtml(b.name) + '" />' : escapeHtml(b.name.slice(0, 2));
      return '<a href="#brand-' + b.id + '" class="brand-3d-card"><div class="brand-logo-box">' + logoHtml + '</div><strong>' + escapeHtml(b.name) + '</strong></a>';
    })
  );
  grid.innerHTML = cards.join('');

  select.innerHTML = state.brands.map((b) => '<option value="' + b.id + '">' + escapeHtml(b.name) + '</option>').join('');

  filterBar.innerHTML =
    '<button type="button" class="filter-btn ' + (activeBrandFilter === 'all' ? 'active' : '') + '" data-brand-filter="all">الكل</button>' +
    state.brands
      .map((b) => '<button type="button" class="filter-btn ' + (activeBrandFilter === b.id ? 'active' : '') + '" data-brand-filter="' + b.id + '">' + escapeHtml(b.name) + '</button>')
      .join('');

  filterBar.querySelectorAll('[data-brand-filter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeBrandFilter = btn.dataset.brandFilter;
      renderBrands();
      renderSections();
    });
  });

  manageList.innerHTML = state.brands
    .map(
      (b, idx) =>
        '<div class="list-item">' +
        '<strong>' + escapeHtml(b.name) + '</strong>' +
        '<div class="order-btns">' +
        '<button type="button" class="btn-secondary btn-sm" data-b-up="' + idx + '">↑</button>' +
        '<button type="button" class="btn-secondary btn-sm" data-b-down="' + idx + '">↓</button>' +
        '<button type="button" class="btn-danger btn-sm" data-b-del="' + idx + '">حذف</button>' +
        '</div></div>'
    )
    .join('');

  manageList.querySelectorAll('[data-b-up]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.bUp);
      if (i > 0) {
        [state.brands[i - 1], state.brands[i]] = [state.brands[i], state.brands[i - 1]];
        saveState();
        renderBrands();
        renderSections();
      }
    });
  });

  manageList.querySelectorAll('[data-b-down]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.bDown);
      if (i < state.brands.length - 1) {
        [state.brands[i + 1], state.brands[i]] = [state.brands[i], state.brands[i + 1]];
        saveState();
        renderBrands();
        renderSections();
      }
    });
  });

  manageList.querySelectorAll('[data-b-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (state.brands.length <= 1) return alert('يجب أن يبقى براند واحد على الأقل.');
      state.brands.splice(Number(btn.dataset.bDel), 1);
      saveState();
      renderBrands();
      renderSections();
    });
  });
}

/* ---------------- Render Brand Sections & PDFs ---------------- */
async function renderSections() {
  const container = document.getElementById('brand-sections-container');
  const pdfGrid = document.getElementById('pdf-plans-grid');

  const visibleBrands = activeBrandFilter === 'all'
    ? state.brands
    : state.brands.filter((b) => b.id === activeBrandFilter);

  const sectionsHtml = await Promise.all(
    visibleBrands.map(async (brand) => {
      const logoUrl = brand.logoKey ? await getBlobUrl(brand.logoKey) : null;
      const items = state.works.filter((w) => {
        if (w.type === 'pdf' || w.brandId !== brand.id) return false;
        if (isVisitorCleanView() && w.visibility === 'private') return false;
        return true;
      });

      const postsHtml = (
        await Promise.all(
          items.map(async (w) => {
            const posStyle = 'object-position:' + (w.posX ?? 50) + '% ' + (w.posY ?? 50) + '%;';
            let mediaHtml = '';

            if (w.mediaMode === 'images') {
              const urls = (await Promise.all((w.imageKeys || []).map((k) => getBlobUrl(k)))).filter(Boolean);
              if (urls.length > 1) {
                const shown = urls.slice(0, 4);
                const extra = urls.length - 4;
                const countClass = 'count-' + Math.min(urls.length, 4);
                mediaHtml =
                  '<div class="multi-grid ' + countClass + '">' +
                  shown
                    .map((u, idx) => {
                      const moreBadge =
                        idx === 3 && extra > 0
                          ? '<span class="video-badge" style="inset:0;right:auto;bottom:auto;width:100%;height:100%;border-radius:0;display:grid;place-items:center;font-size:1.4rem;background:rgba(2,6,23,0.68);">+' + extra + '</span>'
                          : '';
                      return '<div style="position:relative;overflow:hidden;"><img src="' + u + '" style="' + posStyle + '" />' + moreBadge + '</div>';
                    })
                    .join('') +
                  '</div>';
              } else if (urls.length === 1) {
                mediaHtml = '<img class="cover-img" src="' + urls[0] + '" style="' + posStyle + '" />';
              }
            } else if (w.mediaMode === 'video') {
              const coverUrl = w.coverKey ? await getBlobUrl(w.coverKey) : null;
              const videoUrl = w.videoKey ? await getBlobUrl(w.videoKey) : null;
              if (coverUrl) {
                mediaHtml = '<img class="cover-img" src="' + coverUrl + '" style="' + posStyle + '" /><span class="video-badge">▶ فيديو</span>';
              } else if (videoUrl) {
                mediaHtml = '<video class="cover-img" src="' + videoUrl + '" style="' + posStyle + '" muted playsinline></video><span class="video-badge">▶ فيديو</span>';
              } else {
                mediaHtml = '<div class="cover-img" style="display:grid;place-items:center;color:#38bdf8;font-weight:800;">▶ فيديو YouTube</div>';
              }
            } else if (w.mediaMode === 'before-after') {
              const afterUrl = w.afterKey ? await getBlobUrl(w.afterKey) : null;
              mediaHtml = afterUrl
                ? '<img class="cover-img" src="' + afterUrl + '" style="' + posStyle + '" /><span class="video-badge">قبل / بعد</span>'
                : '';
            }

            const privateTag = isAdminUnlocked && w.visibility === 'private'
              ? ' • <span style="color:#fb7185;">مسودة خاصة</span>'
              : '';

            const actionsStyle = isAdminUnlocked ? 'grid-template-columns:1fr auto;' : 'grid-template-columns:1fr;';
            const editBtnHtml = isAdminUnlocked
              ? '<button type="button" class="fb-btn" data-edit-work="' + w.id + '">تعديل</button>'
              : '';

            return (
              '<article class="fb-post glass">' +
              '<div class="fb-head">' +
              (logoUrl ? '<img class="fb-avatar" src="' + logoUrl + '" />' : '<div class="fb-avatar">' + escapeHtml(brand.name.slice(0, 2)) + '</div>') +
              '<div><strong>' + escapeHtml(brand.name) + '</strong><div class="fb-sub">' + escapeHtml(postModeLabel(w)) + privateTag + '</div></div>' +
              '</div>' +
              '<div class="fb-caption"><h3>' + escapeHtml(w.title) + '</h3><p>' + escapeHtml(w.desc || '') + '</p></div>' +
              '<div class="fb-media" data-open-work="' + w.id + '">' + mediaHtml + '</div>' +
              '<div class="fb-actions" style="' + actionsStyle + '">' +
              '<button type="button" class="fb-btn" data-open-work="' + w.id + '">فتح ومعاينة العمل</button>' +
              editBtnHtml +
              '</div>' +
              '</article>'
            );
          })
        )
      ).join('');

      return (
        '<div id="brand-' + brand.id + '">' +
        '<div class="brand-section-header">' +
        (logoUrl ? '<img class="brand-section-logo" src="' + logoUrl + '" />' : '<div class="brand-logo-box">' + escapeHtml(brand.name.slice(0, 2)) + '</div>') +
        '<h3>' + escapeHtml(brand.name) + '</h3>' +
        '</div>' +
        '<div class="posts-feed">' + (postsHtml || '<p class="hint">لا توجد أعمال لهذا البراند بعد.</p>') + '</div>' +
        '</div>'
      );
    })
  );
  container.innerHTML = sectionsHtml.join('');

  const pdfs = state.works.filter(
    (w) => w.type === 'pdf' && (!isVisitorCleanView() || w.visibility !== 'private')
  );
  pdfGrid.innerHTML = pdfs.length
    ? pdfs
        .map((p) => {
          const b = findBrand(p.brandId);
          return (
            '<div class="pdf-card glass">' +
            '<div><div class="hint">' + escapeHtml(b.name) + '</div><h4>' + escapeHtml(p.title) + '</h4><p class="hint">' + escapeHtml(p.desc || '') + '</p></div>' +
            '<button type="button" class="btn-primary btn-sm" data-open-pdf="' + p.id + '">فتح الخطة PDF</button>' +
            '</div>'
          );
        })
        .join('')
    : '<p class="hint">لا توجد خطط PDF مضافة بعد.</p>';

  bindFeedEvents();
  renderManageWorksList();
}

function renderManageWorksList() {
  const list = document.getElementById('manage-works-list');
  if (!list) return;
  list.innerHTML = state.works.length
    ? state.works
        .map((w, i) => {
          const b = findBrand(w.brandId);
          const vis = w.visibility === 'private' ? 'خاص' : 'عام';
          return (
            '<div class="list-item">' +
            '<div><strong>' + escapeHtml(w.title) + '</strong><div class="hint">' + escapeHtml(b.name) + ' — ' + (w.type === 'pdf' ? 'PDF' : 'عمل') + ' (' + vis + ')</div></div>' +
            '<div class="order-btns">' +
            '<button type="button" class="btn-secondary btn-sm" data-w-edit="' + i + '">تعديل</button>' +
            '<button type="button" class="btn-secondary btn-sm" data-w-up="' + i + '">↑</button>' +
            '<button type="button" class="btn-secondary btn-sm" data-w-down="' + i + '">↓</button>' +
            '<button type="button" class="btn-danger btn-sm" data-w-del="' + i + '">حذف</button>' +
            '</div></div>'
          );
        })
        .join('')
    : '<p class="hint">لا توجد أعمال.</p>';

  list.querySelectorAll('[data-w-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const w = state.works[Number(btn.dataset.wEdit)];
      if (w) openEditWorkModal(w.id);
    });
  });

  list.querySelectorAll('[data-w-up]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.wUp);
      if (i > 0) {
        [state.works[i - 1], state.works[i]] = [state.works[i], state.works[i - 1]];
        saveState();
        renderSections();
      }
    });
  });

  list.querySelectorAll('[data-w-down]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const i = Number(btn.dataset.wDown);
      if (i < state.works.length - 1) {
        [state.works[i + 1], state.works[i]] = [state.works[i], state.works[i + 1]];
        saveState();
        renderSections();
      }
    });
  });

  list.querySelectorAll('[data-w-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.works.splice(Number(btn.dataset.wDel), 1);
      saveState();
      renderSections();
    });
  });
}

function bindFeedEvents() {
  document.querySelectorAll('[data-open-work]').forEach((el) => {
    el.addEventListener('click', () => openWorkModal(el.dataset.openWork));
  });

  document.querySelectorAll('[data-edit-work]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      openEditWorkModal(btn.dataset.editWork);
    });
  });

  document.querySelectorAll('[data-open-pdf]').forEach((btn) => {
    btn.addEventListener('click', () => openWorkModal(btn.dataset.openPdf));
  });
}

async function openWorkModal(id) {
  const w = state.works.find((x) => x.id === id);
  if (!w) return;
  const modal = document.getElementById('preview-modal');
  const body = document.getElementById('modal-body');
  let mediaHtml = '';

  if (w.type === 'pdf') {
    const src = w.pdfKey ? await getBlobUrl(w.pdfKey) : w.pdfUrl;
    mediaHtml = src ? '<iframe src="' + src + '" width="100%" height="540" style="border:0;border-radius:12px;background:#fff;"></iframe>' : '';
  } else if (w.mediaMode === 'video') {
    const yt = getYouTubeEmbed(w.videoUrl);
    if (yt) {
      mediaHtml = '<iframe width="100%" height="440" src="' + yt + '" frameborder="0" allowfullscreen style="border-radius:12px;"></iframe>';
    } else {
      const src = w.videoKey ? await getBlobUrl(w.videoKey) : '';
      mediaHtml = src ? '<video controls autoplay style="width:100%;max-height:480px;border-radius:12px;background:#000;" src="' + src + '"></video>' : '';
    }
  } else if (w.mediaMode === 'before-after') {
    const bSrc = w.beforeKey ? await getBlobUrl(w.beforeKey) : '';
    const aSrc = w.afterKey ? await getBlobUrl(w.afterKey) : '';
    mediaHtml =
      '<div class="ba-wrap"><img src="' + bSrc + '" /><img class="ba-after" id="m-ba-after" src="' + aSrc + '" /></div>' +
      '<input type="range" id="m-ba-range" min="0" max="100" value="50" style="width:100%;margin-top:12px;" />';
  } else {
    const urls = (await Promise.all((w.imageKeys || []).map((k) => getBlobUrl(k)))).filter(Boolean);
    mediaHtml = urls.map((u) => '<img src="' + u + '" style="width:100%;border-radius:12px;margin-bottom:10px;" />').join('');
  }

  body.innerHTML = '<h2 style="margin-bottom:8px;">' + escapeHtml(w.title) + '</h2><p class="hint" style="margin-bottom:14px;">' + escapeHtml(w.desc || '') + '</p>' + mediaHtml;
  modal.classList.add('open');

  const r = document.getElementById('m-ba-range');
  const a = document.getElementById('m-ba-after');
  if (r && a) r.addEventListener('input', () => (a.style.clipPath = 'inset(0 0 0 ' + r.value + '%)'));
}

/* ---------------- Edit Work Modal ---------------- */
function syncEditModeFields() {
  const mode = document.getElementById('ew-media-mode')?.value || 'images';
  document.getElementById('ew-mode-images')?.classList.toggle('hidden', mode !== 'images');
  document.getElementById('ew-mode-video')?.classList.toggle('hidden', mode !== 'video');
  document.getElementById('ew-mode-ba')?.classList.toggle('hidden', mode !== 'before-after');
}

function openEditWorkModal(id) {
  if (!isAdminUnlocked) return requestAdminAccess(() => openEditWorkModal(id));
  const w = state.works.find((x) => x.id === id);
  if (!w) return;
  editingWorkId = id;

  const modal = document.getElementById('edit-work-modal');
  const brandSel = document.getElementById('ew-brand');
  brandSel.innerHTML = state.brands
    .map((b) => '<option value="' + b.id + '">' + escapeHtml(b.name) + '</option>')
    .join('');
  brandSel.value = w.brandId || state.brands[0]?.id || '';

  document.getElementById('ew-visibility').value = w.visibility || 'public';
  document.getElementById('ew-title').value = w.title || '';
  document.getElementById('ew-desc').value = w.desc || '';
  document.getElementById('ew-media-mode').value = w.mediaMode || 'images';
  document.getElementById('ew-video-url').value = w.videoUrl || '';
  document.getElementById('ew-pos-x').value = w.posX ?? 50;
  document.getElementById('ew-pos-y').value = w.posY ?? 50;
  document.getElementById('ew-pos-x-val').textContent = (w.posX ?? 50) + '%';
  document.getElementById('ew-pos-y-val').textContent = (w.posY ?? 50) + '%';
  document.getElementById('ew-append-images').checked = false;

  ['ew-images', 'ew-video-file', 'ew-cover-file', 'ew-before-file', 'ew-after-file'].forEach((fid) => {
    const el = document.getElementById(fid);
    if (el) el.value = '';
  });

  syncEditModeFields();
  modal?.classList.add('open');
}

function bindEditWorkModal() {
  const modal = document.getElementById('edit-work-modal');
  const form = document.getElementById('edit-work-form');
  if (!modal || !form) return;

  const close = () => {
    editingWorkId = null;
    modal.classList.remove('open');
  };
  document.getElementById('close-edit-btn')?.addEventListener('click', close);
  document.getElementById('close-edit-bg')?.addEventListener('click', close);

  document.getElementById('ew-media-mode')?.addEventListener('change', syncEditModeFields);
  document.getElementById('ew-pos-x')?.addEventListener('input', (e) => {
    document.getElementById('ew-pos-x-val').textContent = e.target.value + '%';
  });
  document.getElementById('ew-pos-y')?.addEventListener('input', (e) => {
    document.getElementById('ew-pos-y-val').textContent = e.target.value + '%';
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const w = state.works.find((x) => x.id === editingWorkId);
    if (!w) return;

    w.brandId = document.getElementById('ew-brand').value;
    w.visibility = document.getElementById('ew-visibility').value;
    w.title = document.getElementById('ew-title').value.trim();
    w.desc = document.getElementById('ew-desc').value.trim();
    w.mediaMode = document.getElementById('ew-media-mode').value;
    w.posX = Number(document.getElementById('ew-pos-x').value);
    w.posY = Number(document.getElementById('ew-pos-y').value);

    if (w.mediaMode === 'images') {
      const files = Array.from(document.getElementById('ew-images').files || []);
      if (files.length) {
        const newKeys = [];
        for (const f of files) newKeys.push(await saveBlob(f));
        const append = document.getElementById('ew-append-images').checked;
        w.imageKeys = append ? [...(w.imageKeys || []), ...newKeys] : newKeys;
      }
    } else if (w.mediaMode === 'video') {
      const vf = document.getElementById('ew-video-file').files[0];
      const cf = document.getElementById('ew-cover-file').files[0];
      if (vf) w.videoKey = await saveBlob(vf);
      if (cf) w.coverKey = await saveBlob(cf);
      w.videoUrl = document.getElementById('ew-video-url').value.trim();
    } else if (w.mediaMode === 'before-after') {
      const bf = document.getElementById('ew-before-file').files[0];
      const af = document.getElementById('ew-after-file').files[0];
      if (bf) w.beforeKey = await saveBlob(bf);
      if (af) w.afterKey = await saveBlob(af);
    }

    saveState();
    await renderSections();
    close();
    alert('تم حفظ التعديلات.');
  });
}

/* ---------------- Studio Events & Cover Capture ---------------- */
function bindStudioEvents() {
  const drawer = document.getElementById('studio-drawer');
  const openDrawer = () => requestAdminAccess(() => drawer.classList.add('open'));
  const closeDrawer = () => drawer.classList.remove('open');

  document.getElementById('open-studio-btn')?.addEventListener('click', openDrawer);
  document.getElementById('hero-edit-btn')?.addEventListener('click', openDrawer);
  document.getElementById('close-drawer-btn')?.addEventListener('click', closeDrawer);
  document.getElementById('close-drawer-bg')?.addEventListener('click', closeDrawer);

  const modal = document.getElementById('preview-modal');
  const closeModal = () => {
    modal.classList.remove('open');
    document.getElementById('modal-body').innerHTML = '';
  };
  document.getElementById('close-modal-btn')?.addEventListener('click', closeModal);
  document.getElementById('close-modal-bg')?.addEventListener('click', closeModal);

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.pane').forEach((p) => p.classList.remove('active'));
      btn.classList.add('active');
      document.querySelector('.pane[data-pane="' + btn.dataset.tab + '"]').classList.add('active');
    });
  });

  const wType = document.getElementById('w-type');
  const wMode = document.getElementById('w-media-mode');
  const syncFormVisibility = () => {
    const isPdf = wType.value === 'pdf';
    document.getElementById('post-fields').classList.toggle('hidden', isPdf);
    document.getElementById('pdf-fields').classList.toggle('hidden', !isPdf);
    document.getElementById('mode-images').classList.toggle('hidden', wMode.value !== 'images');
    document.getElementById('mode-video').classList.toggle('hidden', wMode.value !== 'video');
    document.getElementById('mode-ba').classList.toggle('hidden', wMode.value !== 'before-after');
  };
  wType.addEventListener('change', syncFormVisibility);
  wMode.addEventListener('change', syncFormVisibility);

  const vidPreview = document.getElementById('cover-video-preview');
  const coverImg = document.getElementById('cover-framed-preview');
  const posX = document.getElementById('w-pos-x');
  const posY = document.getElementById('w-pos-y');

  document.getElementById('w-video-file').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    vidPreview.src = URL.createObjectURL(file);
    capturedCoverDataUrl = null;
  });

  document.getElementById('capture-frame-btn').addEventListener('click', () => {
    if (!vidPreview.videoWidth) return alert('اختر ملف فيديو أولاً.');
    const canvas = document.createElement('canvas');
    canvas.width = vidPreview.videoWidth;
    canvas.height = vidPreview.videoHeight;
    canvas.getContext('2d').drawImage(vidPreview, 0, 0);
    capturedCoverDataUrl = canvas.toDataURL('image/jpeg', 0.88);
    coverImg.src = capturedCoverDataUrl;
    coverImg.classList.remove('hidden');
  });

  document.getElementById('w-cover-upload').addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      capturedCoverDataUrl = reader.result;
      coverImg.src = capturedCoverDataUrl;
      coverImg.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
  });

  const updateCoverFraming = () => {
    document.getElementById('pos-x-val').textContent = posX.value + '%';
    document.getElementById('pos-y-val').textContent = posY.value + '%';
    coverImg.style.objectPosition = posX.value + '% ' + posY.value + '%';
  };
  posX.addEventListener('input', updateCoverFraming);
  posY.addEventListener('input', updateCoverFraming);

  document.getElementById('work-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const type = wType.value;
    const brandId = document.getElementById('w-brand').value;
    const title = document.getElementById('w-title').value.trim();
    const desc = document.getElementById('w-desc').value.trim();
    const visibility = document.getElementById('w-visibility')?.value || 'public';
    const posXVal = Number(posX.value);
    const posYVal = Number(posY.value);

    const item = {
      id: 'w_' + Date.now(),
      type,
      brandId,
      title,
      desc,
      visibility,
      mediaMode: wMode.value,
      imageKeys: [],
      videoKey: null,
      videoUrl: '',
      coverKey: null,
      beforeKey: null,
      afterKey: null,
      pdfKey: null,
      pdfUrl: '',
      posX: posXVal,
      posY: posYVal
    };

    if (type === 'pdf') {
      const pf = document.getElementById('w-pdf-file').files[0];
      if (pf) item.pdfKey = await saveBlob(pf);
      item.pdfUrl = document.getElementById('w-pdf-url').value.trim();
    } else if (wMode.value === 'images') {
      const files = Array.from(document.getElementById('w-images').files || []);
      for (const f of files) item.imageKeys.push(await saveBlob(f));
    } else if (wMode.value === 'video') {
      const vf = document.getElementById('w-video-file').files[0];
      if (vf) item.videoKey = await saveBlob(vf);
      item.videoUrl = document.getElementById('w-video-url').value.trim();
      if (capturedCoverDataUrl) {
        const res = await fetch(capturedCoverDataUrl);
        item.coverKey = await saveBlob(await res.blob());
      }
    } else if (wMode.value === 'before-after') {
      const bf = document.getElementById('w-before-file').files[0];
      const af = document.getElementById('w-after-file').files[0];
      if (bf) item.beforeKey = await saveBlob(bf);
      if (af) item.afterKey = await saveBlob(af);
    }

    state.works.unshift(item);
    saveState();
    await renderSections();
    e.target.reset();
    capturedCoverDataUrl = null;
    coverImg.classList.add('hidden');
    syncFormVisibility();
    alert('تم النشر بنجاح!');
  });

  document.getElementById('brand-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('b-name').value.trim();
    if (!name) return;
    const logoFile = document.getElementById('b-logo').files[0];
    const logoKey = logoFile ? await saveBlob(logoFile) : null;
    state.brands.push({ id: 'b_' + Date.now(), name, logoKey });
    saveState();
    await renderBrands();
    await renderSections();
    e.target.reset();
  });

  document.getElementById('profile-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const photo = document.getElementById('p-photo').files[0];
    if (photo) state.profile.portraitKey = await saveBlob(photo);
    state.profile.name = document.getElementById('p-name').value.trim() || state.profile.name;
    state.profile.badge = document.getElementById('p-badge').value.trim();
    state.profile.bio = document.getElementById('p-bio').value.trim();
    state.profile.stat1 = document.getElementById('p-stat1').value.trim();
    state.profile.stat2 = document.getElementById('p-stat2').value.trim();
    state.profile.stat3 = document.getElementById('p-stat3').value.trim();
    state.profile.email = document.getElementById('p-email').value.trim();
    state.profile.whatsapp = document.getElementById('p-whatsapp').value.trim();
    saveState();
    await renderProfile();
    alert('تم حفظ البيانات.');
  });

  const frame = document.getElementById('brands-3d-frame');
  const stage = document.getElementById('brands-3d-grid');
  if (frame && stage) {
    frame.addEventListener('mousemove', (e) => {
      const r = frame.getBoundingClientRect();
      const rx = ((e.clientY - r.top) / r.height - 0.5) * -8;
      const ry = ((e.clientX - r.left) / r.width - 0.5) * 10;
      stage.style.transform = 'rotateX(' + rx.toFixed(1) + 'deg) rotateY(' + ry.toFixed(1) + 'deg)';
    });
    frame.addEventListener('mouseleave', () => {
      stage.style.transform = 'rotateX(0deg) rotateY(0deg)';
    });
  }

  document.getElementById('export-json-btn')?.addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'kareem-portfolio-backup.json';
    a.click();
  });

  document.getElementById('import-json-input')?.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(reader.result);
        state = {
          profile: Object.assign({}, DEFAULT_STATE.profile, parsed.profile || {}),
          brands: Array.isArray(parsed.brands) && parsed.brands.length ? parsed.brands : cloneDefault().brands,
          works: Array.isArray(parsed.works) ? parsed.works : []
        };
        saveState();
        await renderProfile();
        await renderBrands();
        await renderSections();
        alert('تم الاستيراد بنجاح.');
      } catch (err) {
        alert('ملف JSON غير صالح.');
      }
    };
    reader.readAsText(file);
  });

  document.getElementById('reset-all-btn')?.addEventListener('click', async () => {
    if (!confirm('حذف كل البيانات والعودة للوضع الافتراضي؟')) return;
    localStorage.removeItem(STORAGE_KEY);
    const db = await openDB();
    db.transaction(DB_STORE, 'readwrite').objectStore(DB_STORE).clear();
    state = cloneDefault();
    await renderProfile();
    await renderBrands();
    await renderSections();
  });
}

/* ---------------- Real Brand/App Icons & 3D Portrait ---------------- */
const BRAND_ICONS = {
  facebook: { label: 'Facebook', href: 'https://facebook.com', color: '#1877F2', svg: '<path fill="currentColor" d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z"/>' },
  instagram: { label: 'Instagram', href: 'https://instagram.com', color: '#E1306C', svg: '<rect x="3" y="3" width="18" height="18" rx="5" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="17.5" cy="6.5" r="1.3" fill="currentColor"/>' },
  tiktok: { label: 'TikTok', href: 'https://tiktok.com', color: '#22D3EE', svg: '<path fill="currentColor" d="M16.6 5.82A4.28 4.28 0 0 1 15 2.5h-3.1v12.4a2.58 2.58 0 0 1-2.58 2.57 2.58 2.58 0 0 1-2.58-2.57 2.58 2.58 0 0 1 2.58-2.58c.26 0 .51.04.75.11V9.7a5.68 5.68 0 0 0-.75-.05A5.68 5.68 0 0 0 3.64 15.33 5.68 5.68 0 0 0 9.32 21a5.68 5.68 0 0 0 5.68-5.67V9.04a7.35 7.35 0 0 0 4.3 1.38V7.32a4.3 4.3 0 0 1-2.7-1.5Z"/>' },
  youtube: { label: 'YouTube', href: 'https://youtube.com', color: '#FF0033', svg: '<path fill="currentColor" d="M21.6 7.2a2.7 2.7 0 0 0-1.9-1.9C18 4.8 12 4.8 12 4.8s-6 0-7.7.5A2.7 2.7 0 0 0 2.4 7.2 28.4 28.4 0 0 0 2 12a28.4 28.4 0 0 0 .4 4.8 2.7 2.7 0 0 0 1.9 1.9c1.7.5 7.7.5 7.7.5s6 0 7.7-.5a2.7 2.7 0 0 0 1.9-1.9A28.4 28.4 0 0 0 22 12a28.4 28.4 0 0 0-.4-4.8ZM10 15.2V8.8l5.4 3.2-5.4 3.2Z"/>' },
  behance: { label: 'Behance', href: 'https://behance.net', color: '#3B82F6', svg: '<path fill="currentColor" d="M8.8 11.4c.9-.4 1.4-1.1 1.4-2.2 0-1.9-1.4-2.7-3.6-2.7H2v11h4.8c2.4 0 4-1.1 4-3.2 0-1.5-.7-2.5-2-2.9ZM4.7 8.7h1.7c.9 0 1.4.4 1.4 1.2s-.5 1.2-1.4 1.2H4.7V8.7Zm1.9 6.6H4.7v-2.7h2c1.1 0 1.6.5 1.6 1.3 0 .9-.6 1.4-1.7 1.4ZM15.5 7.6h4.6V9h-4.6V7.6Zm2.4 2.4c-2.4 0-4 1.7-4 4s1.6 3.9 4.1 3.9c1.8 0 3.1-.8 3.6-2.2h-2.1c-.3.5-.8.8-1.5.8-1.1 0-1.8-.6-1.9-1.7h5.7c.1-.3.1-.7.1-1 0-2.7-1.6-4.7-4-4.7Zm-1.8 3.2c.2-.9.8-1.5 1.8-1.5s1.6.6 1.8 1.5h-3.6Z"/>' },
  linkedin: { label: 'LinkedIn', href: 'https://linkedin.com', color: '#0A66C2', svg: '<path fill="currentColor" d="M6.9 8.5H3.6V19h3.3V8.5ZM5.25 3.5A1.9 1.9 0 1 0 5.3 7.3a1.9 1.9 0 0 0-.05-3.8ZM20.4 13c0-2.8-1.5-4.1-3.5-4.1-1.6 0-2.3.9-2.7 1.5V8.5h-3.3V19h3.3v-5.5c0-1.4.8-2.4 2-2.4s1.7.8 1.7 2.3V19h3.3V13Z"/>' },
  premiere: { label: 'Premiere Pro', href: '#works', color: '#9999FF', svg: '<text x="12" y="16" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">Pr</text>' },
  aftereffects: { label: 'After Effects', href: '#works', color: '#D8B4FE', svg: '<text x="12" y="16" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">Ae</text>' },
  photoshop: { label: 'Photoshop', href: '#works', color: '#38BDF8', svg: '<text x="12" y="16" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">Ps</text>' },
  ai: { label: 'AI Visuals', href: '#works', color: '#34D399', svg: '<text x="12" y="16" text-anchor="middle" font-size="11" font-weight="700" fill="currentColor">AI</text>' }
};

function renderIconRow(containerId, keys) {
  const el = document.getElementById(containerId);
  if (!el) return;
  el.innerHTML = keys
    .map((k) => BRAND_ICONS[k])
    .filter(Boolean)
    .map(
      (ic) =>
        '<a class="stack-icon" href="' + ic.href + '" target="_blank" rel="noopener" title="' + ic.label + '" style="color:' + ic.color + '">' +
        '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">' + ic.svg + '</svg>' +
        '</a>'
    )
    .join('');
}

function renderIcons() {
  renderIconRow('hero-social-icons', ['facebook', 'instagram', 'tiktok', 'youtube', 'behance', 'linkedin']);
  renderIconRow('hero-edit-icons', ['premiere', 'aftereffects', 'photoshop']);
  renderIconRow('hero-ai-icons', ['ai']);
  renderIconRow('footer-social-icons', ['facebook', 'instagram', 'tiktok', 'youtube', 'behance', 'linkedin']);
  renderIconRow('footer-tools-icons', ['premiere', 'aftereffects', 'photoshop', 'ai']);
}

async function init() {
  await loadRemoteFallback();
  renderIcons();
  bindFooterSecretTrigger();
  syncAdminChrome();
  bindStudioEvents();
  bindEditWorkModal();
  await renderProfile();
  await renderBrands();
  await renderSections();
}

init();