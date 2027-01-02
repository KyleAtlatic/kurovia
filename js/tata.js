/* =====================================================================
   KERANGKA: header, menu bawah, komponen umum
   ===================================================================== */
const root = document.getElementById('root');
let bersihkan = [],
  noRender = 0,
  ruteLalu = '',
  tujuanMasuk = '';

const ke = (hash) => {
  if (location.hash === '#' + hash) render();
  else location.hash = hash;
};
const logo = () => h('a', { class: 'logo', href: '#beranda' }, h('b', null, 'KURO'), 'VIA');
const kosong = (teks, ...aksi) => h('div', { class: 'empty' }, h('p', null, teks), aksi);
const judulBagian = (t, tautan) =>
  h('div', { class: 'head' }, h('h2', null, t), tautan ? h('a', { href: '#' + tautan }, 'Lihat semua') : null);

const atas = ({ kembali, judul, polos, aksi } = {}) =>
  h(
    'header',
    { class: 'top' + (polos ? '' : ' solid') },
    kembali
      ? h('button', { class: 'iconbtn', 'aria-label': 'Kembali', onclick: () => ke(kembali) }, icon('back'))
      : null,
    judul ? h('span', { class: 'title-bar' }, judul) : logo(),
    aksi || [
      h(
        'button',
        {
          class: 'iconbtn',
          'aria-label': 'Cari komik',
          onclick: () => {
            ke('katalog');
            setTimeout(() => $('#cari')?.focus(), 80);
          },
        },
        icon('search'),
      ),
      S.uid
        ? h('a', { href: '#profil', class: 'iconbtn', 'aria-label': 'Profil' }, ava(S.me))
        : h('a', { class: 'btn small red', href: '#masuk' }, 'Masuk'),
    ],
  );

const bawahNav = (aktif) =>
  h(
    'nav',
    { class: 'nav', 'aria-label': 'Menu utama' },
    [
      ['beranda', 'Beranda', 'home'],
      ['katalog', 'Katalog', 'grid'],
      ['global', 'Chat', 'chat'],
      ['pustaka', 'Pustaka', 'save'],
      ['profil', 'Profil', 'user'],
    ].map(([k, l, i]) =>
      h('a', { href: '#' + k, 'aria-current': aktif === k ? 'page' : null }, icon(i), t(l), k === 'global' ? titik : null),
    ),
  );

const kaki = () =>
  h(
    'footer',
    null,
    logo(),
    h('p', null, 'Baca Manhwa bahasa Indonesia'),
    h('p', { class: 'copy' }, `© ${new Date().getFullYear()} Kurovia`),
  );

function hHilang(v) {
  v.append(
    atas({ aksi: [] }),
    h(
      'main',
      { class: 'page below-top' },
      kosong('Halaman tidak ditemukan.', h('a', { class: 'btn red', href: '#beranda' }, 'Ke beranda')),
    ),
  );
}
