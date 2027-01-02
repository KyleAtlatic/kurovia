/* =====================================================================
   PENGATURAN - pakai publishable/anon key, JANGAN PERNAH service_role
   ===================================================================== */
const SB_URL = 'https://lzircolveyypixmukehe.supabase.co';
const SB_KEY = 'sb_publishable_IMFEWTeUz4r5t25U2q8YUw_AD3iMMur';

/* =====================================================================
   ALAT BANTU (teks dari pengguna selalu lewat textContent, aman dari XSS)
   ===================================================================== */
const $ = (s, r = document) => r.querySelector(s);
const IKON = {
  home: 'M3 11l9-8 9 8v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  chat: 'M21 12a8 8 0 01-11.6 7.1L4 20l1-4.6A8 8 0 1121 12z',
  user: 'M12 12a4 4 0 100-8 4 4 0 000 8zM4 21c0-8 16-8 16 0',
  search: 'M11 18a7 7 0 100-14 7 7 0 000 14zM20 20l-4-4',
  save: 'M6 3h12v18l-6-4-6 4z',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  img: 'M4 5h16v14H4zM4 16l5-5 5 5 3-3 3 3',
  mic: 'M12 3a3 3 0 00-3 3v5a3 3 0 006 0V6a3 3 0 00-3-3zM5 11a7 7 0 0014 0M12 18v3',
  send: 'M4 12l16-8-5 17-3.5-6.5z',
  play: 'M7 4l13 8-13 8z',
  pause: 'M7 4h4v16H7zM14 4h4v16h-4z',
  x: 'M6 6l12 12M18 6L6 18',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13',
  down: 'M6 9l6 6 6-6',
  info: 'M12 21a9 9 0 100-18 9 9 0 000 18zM12 11v5M12 8h.01',
  star: 'M12 2.5l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5L2.5 9.4l6.6-.9z',
  stiker: 'M12 3a9 9 0 100 18c1 0 9-8 9-9a9 9 0 00-9-9zM21 12c-6 0-9 3-9 9M8.5 9.5v.5M14.5 9.5v.5',
};
const icon = (nama, isi) => {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="i${isi ? ' fill' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="${IKON[nama]}"/></svg>`;
  return t.content.firstChild;
};
const h = (tag, attrs, ...kids) => {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(Infinity).filter((c) => c != null && c !== false));
  return el;
};
const simpanan = {
  ambil(k, d) {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  },
  taruh(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
      return true;
    } catch {
      return false;
    }
  },
};
let toastTimer;
const toast = (teks) => {
  $('.toast')?.remove();
  const el = h('div', { class: 'toast', role: 'status' }, teks);
  document.body.append(el);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.remove(), 3200);
};
const lembar = (isi, saatTutup) => {
  const veil = h('div', { class: 'veil' });
  const tutup = () => {
    if (!veil.isConnected) return;
    veil.remove();
    saatTutup?.();
  };
  veil.tutup = tutup;
  veil.append(h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true' }, isi(tutup)));
  veil.addEventListener('click', (e) => e.target === veil && tutup());
  document.body.append(veil);
  return tutup;
};
const yakin = (tanya, ya) =>
  new Promise((selesai) => {
    let jawab = false;
    lembar(
      (tutup) => [
        h('h2', null, tanya),
        h(
          'button',
          {
            class: 'btn red',
            onclick: () => {
              jawab = true;
              tutup();
            },
          },
          ya,
        ),
        h('button', { class: 'btn', onclick: tutup }, 'Batal'),
      ],
      () => selesai(jawab),
    );
  });
const jalankan = async (tombol, kerja) => {
  if (tombol) tombol.disabled = true;
  try {
    return await kerja();
  } catch (e) {
    console.error(e);
    toast(e.message || 'Gagal, coba lagi.');
  } finally {
    if (tombol) tombol.disabled = false;
  }
};
const tombol = (label, fn, kelas = '') =>
  h('button', { class: 'btn ' + kelas, type: 'button', onclick: (e) => jalankan(e.currentTarget, fn) }, label);
const kolom = (label, el) => h('label', { class: 'field' }, h('span', null, label), el);

const warna = (s) => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const jam = (t) => new Date(t).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
const hariIni = (t) => new Date(t).toDateString() === new Date().toDateString();
const tanggal = (t) => {
  if (hariIni(t)) return 'Hari ini';
  if (new Date(t).toDateString() === new Date(Date.now() - 864e5).toDateString()) return 'Kemarin';
  return new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
};
const ringkasWaktu = (t) =>
  hariIni(t) ? jam(t) : new Date(t).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
const durasi = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const aman = (u) => typeof u === 'string' && (u.startsWith('https://') || u.startsWith(SB_URL + '/'));

const kecilkan = async (file, maks = 1600) => {
  if (file.type === 'image/gif') return file;
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = () => no(new Error('Foto tidak bisa dibaca. Pilih JPG atau PNG.'));
      i.src = url;
    });
    const k = Math.min(1, maks / Math.max(img.width, img.height));
    const c = h('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.85));
  } finally {
    URL.revokeObjectURL(url);
  }
};
