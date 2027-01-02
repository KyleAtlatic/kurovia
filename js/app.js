/* ---------- router ---------- */
/* [fungsi, tab menu bawah yang ditambahkan otomatis] */
const HAL = {
  beranda: [hBeranda, 'beranda'],
  katalog: [hKatalog, 'katalog'],
  jadwal: [hJadwal, 'katalog'],
  peringkat: [hPeringkat, 'katalog'],
  pustaka: [hPustaka, 'pustaka'],
  detail: [hDetail, 'katalog'],
  baca: [hBaca],
  masuk: [hMasuk],
  global: [hGlobal],
  teman: [hTeman],
  dm: [hDM],
  status: [hBuatStatus],
  lihat: [hLihatStatus],
  suara: [hSuara, 'global'],
  ruang: [hRuang, 'global'],
  profil: [hProfil],
  ubah: [hUbah],
  orang: [hOrang],
  admin: [hAdmin],
};
async function render() {
  const no = ++noRender;
  if (!S.siap) return;
  const hash = location.hash.slice(1) || 'beranda';
  const potong = hash.indexOf('-');
  const nama = potong < 0 ? hash : hash.slice(0, potong);
  const arg = potong < 0 ? '' : hash.slice(potong + 1);
  const [hal, tab] = HAL[nama] || [hBeranda, 'beranda'];
  bersihkan.forEach((f) => f());
  bersihkan = [];
  saatData = null;
  document.querySelectorAll('.veil').forEach((e) => e.tutup?.());
  document.querySelectorAll('.lightbox').forEach((e) => e.remove());
  const v = h('div');
  const punyaku = bersihkan;
  root.replaceChildren(v);
  if (tab) v.append(bawahNav(tab));
  if (hash !== ruteLalu) scrollTo(0, 0);
  ruteLalu = hash;
  try {
    await hal(v, arg);
  } catch (e) {
    console.error(e);
    v.append(
      h(
        'div',
        { class: 'empty', style: 'margin-top:90px' },
        h('p', null, 'Halaman gagal dimuat. ' + galat(e).message),
        h('button', { class: 'btn red', onclick: render }, 'Coba lagi'),
      ),
    );
  }
  if (no !== noRender) punyaku.forEach((f) => f());
}

/* ---------- mulai ---------- */
let antreSesi = Promise.resolve();
async function sesi(s) {
  const id = s?.user?.id || '';
  if (S.siap && id === S.uid) return;
  Object.assign(S, {
    uid: id,
    siap: false,
    me: null,
    orang: new Map(),
    peran: new Map(),
    ban: new Set(),
    blokir: new Set(),
    teman: [],
    global: [],
    dm: [],
    status: new Map(),
    dilihat: [],
  });
  antrean.length = 0;
  if (id) {
    try {
      await perlu([id]);
      S.me = S.orang.get(id);
      if (!S.me) throw new Error('Profil akun ini belum ada di database.');
      await Promise.all([muatPeran(), muatTeman(), muatChat(), muatStatus(), muatBlokir()]);
      const kunci = 'kv-baca-' + id;
      baca = simpanan.ambil(kunci, null);
      if (!baca) {
        baca = {};
        S.dm.forEach((m) => {
          if (m.receiver === id) baca[m.sender] = Math.max(baca[m.sender] || 0, m.id);
        });
        simpanan.taruh(kunci, baca);
      }
    } catch (e) {
      console.error(e);
      toast(galat(e).message);
      if (!S.me) S.me = { id, username: s.user.email?.split('@')[0] || 'pengguna', bio: '', foto: '' };
    }
  }
  S.siap = true;
  perbaruiTitik();
  dengarkan();
  if (id && location.hash === '#masuk') {
    const t = tujuanMasuk || 'beranda';
    tujuanMasuk = '';
    location.hash = t;
    return;
  }
  render();
}

function mulai() {
  if (!sb) {
    root.replaceChildren(
      h(
        'div',
        { class: 'empty', style: 'margin-top:90px' },
        h('p', null, 'Gagal memuat. Cek koneksi internet.'),
        h('button', { class: 'btn red', onclick: () => location.reload() }, 'Muat ulang'),
      ),
    );
    return;
  }
  root.replaceChildren(h('div', { class: 'empty', style: 'margin-top:90px' }, 'Memuat Kurovia…'));
  addEventListener('hashchange', render);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && S.uid) {
      terakhirAmbil = 0;
      segarkanOrang();
    }
  });
  sb.auth.onAuthStateChange((_, s) =>
    setTimeout(() => {
      antreSesi = antreSesi.then(() => sesi(s)).catch(console.error);
    }, 0),
  );
}

mulai();
