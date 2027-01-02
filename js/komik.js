/* =====================================================================
   HALAMAN KOMIK: beranda, katalog, jadwal, peringkat, pustaka, detail, baca
   ===================================================================== */
const saring = { q: '', genre: 'Semua', status: 'Semua', urut: 'Terbaru' };
let hariPilih = new Date().getDay(),
  modeRank = 0,
  babTerbaru = true;
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
let slide = 0;

/* ---------- komik ---------- */
let terakhirKomik = 0;
let halamanKomik = 1;
let komikLagi = true;
let terbaruLagi = false; // API masih punya halaman berikutnya
let galatKomik = ''; // penyebab bila daftar kosong
let komikMemuat = false;
let antrianKomik = [];
const BATAS_TAMPIL_MANHWA = 12;

function ambilUnikManhwa(items, existing = []) {
  const ids = new Set(existing.map((k) => k.id));
  const unique = [];
  for (const item of items.map(normalizeListItem)) {
    if (!item.id || ids.has(item.id)) continue;
    ids.add(item.id);
    unique.push(item);
  }
  return unique;
}

async function muatKomik(paksa) {
  if (!paksa && S.komik && Date.now() - terakhirKomik < 60000) return;
  try {
    const { items, meta } = await fetchLatest(1);
    const semua = ambilUnikManhwa(items);
    S.komikAda = true;
    S.komik = semua.slice(0, BATAS_TAMPIL_MANHWA);
    antrianKomik = semua.slice(BATAS_TAMPIL_MANHWA);
    halamanKomik = 1;
    terbaruLagi = Boolean(meta.has_next);
    komikLagi = antrianKomik.length > 0 || terbaruLagi;
    galatKomik = [meta.shinigami_error, meta.kiryuu_error].filter(Boolean).join('; ');
    terakhirKomik = Date.now();
  } catch (e) {
    console.warn('Gagal memuat Manhwa dari Shinigami API:', e);
    S.komikAda = false;
    galatKomik = e.message;
    S.komik = [];
    antrianKomik = [];
    halamanKomik = 1;
    komikLagi = false;
  }
}

async function muatKomikBerikutnya() {
  if (komikMemuat || !komikLagi) return 0;
  komikMemuat = true;
  try {
    let tambahan = antrianKomik.splice(0, BATAS_TAMPIL_MANHWA);
    let percobaan = 0;

    // Use queued entries first. Fetch the next source page only when needed.
    while (tambahan.length === 0 && terbaruLagi && percobaan < 5) {
      const halaman = halamanKomik + 1;
      const { items, meta } = await fetchLatest(halaman);
      halamanKomik = halaman;
      terbaruLagi = Boolean(meta.has_next);
      const unik = ambilUnikManhwa(items, S.komik);
      tambahan = unik.splice(0, BATAS_TAMPIL_MANHWA);
      antrianKomik.push(...unik);
      percobaan += 1;
    }

    if (tambahan.length) {
      S.komik.push(...tambahan);
      terakhirKomik = Date.now();
    }
    komikLagi = antrianKomik.length > 0 || terbaruLagi;
    return tambahan.length;
  } catch (e) {
    console.warn('Gagal memuat halaman Manhwa berikutnya:', e);
    throw e;
  } finally {
    komikMemuat = false;
  }
}

// Alamat sampul yang tersimpan memuat domain API lama, jadi diarahkan ke API yang dipakai sekarang.
const pustaka = () => {
  const p = { simpan: [], riwayat: [], dibaca: [], info: {}, ...simpanan.ambil('kv-pustaka', {}) };
  Object.values(p.info).forEach((k) => {
    k.sampul = String(k.sampul || '').replace(/^https:\/\/[^?]+(?=\/api\/image\?)/, KUROVIA_API_BASE);
  });
  return p;
};

/* Data ringkas komik disimpan bersama pustaka, supaya Tersimpan dan Riwayat
   tidak bergantung pada daftar "terbaru" yang terus berganti. */
const ringkasKomik = (k) => {
  const nomor = k.bab.map((b) => Number(b.nomor)).filter(Number.isFinite);
  const { id, sumber, judul, sampul, status, genre, rating } = k;
  return {
    id,
    sumber,
    judul,
    sampul,
    status,
    genre,
    rating,
    bab: [],
    latest_chapter: nomor.length ? Math.max(...nomor) : null,
  };
};
const cariKomik = (id, p = pustaka()) => S.komik.find((k) => k.id === id) || p.info[id];

/* Lengkapi data pustaka lama yang belum punya info */
async function lengkapiInfo() {
  const p = pustaka();
  const kurang = [...new Set([...p.simpan, ...p.riwayat.map((r) => r.komik)])].filter((id) => !cariKomik(id, p));
  if (!kurang.length) return false;
  const dapat = await Promise.all(
    kurang.map((id) =>
      fetchDetail(id)
        .then((d) => d && ringkasKomik(dariDetail(id, d)))
        .catch(() => null),
    ),
  );
  const q = pustaka();
  dapat.filter(Boolean).forEach((k) => (q.info[k.id] = k));
  simpanan.taruh('kv-pustaka', q);
  return true;
}
const peringkatMap = () => new Map([...S.komik].sort((a, b) => b.dibaca - a.dibaca).map((k, i) => [k.id, i + 1]));
const sampulKosong =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 4"><rect width="3" height="4" fill="#1c2e5c"/></svg>',
  );
const sampul = (k) =>
  h('img', { src: aman(k.sampul) ? k.sampul : sampulKosong, alt: 'Sampul ' + k.judul, loading: 'lazy' });
const kartu = (k, rank) =>
  h(
    'a',
    { class: 'card', href: '#detail-' + k.id },
    h(
      'div',
      { class: 'cover' },
      sampul(k),
      h(
        'div',
        { class: 'flags' },
        rank ? h('span', { class: rank === 1 ? 'r1' : '' }, '#' + rank) : null,
        k.rating ? h('span', { class: 'rate' }, '★ ' + k.rating.toFixed(1)) : null,
      ),
    ),
    h('h3', null, k.judul),
    h(
      'p',
      null,
      h(
        'span',
        null,
        k.latest_chapter != null
          ? 'Bab ' + k.latest_chapter
          : k.bab.length
            ? 'Bab ' + k.bab.at(-1).nomor
            : 'Belum ada Chapter',
      ),
      h('span', null, k.status),
    ),
  );
const kisi = (list, teks, rank) =>
  list.length
    ? h(
        'div',
        { class: 'grid' },
        list.map((k) => kartu(k, rank?.get(k.id))),
      )
    : kosong(teks);
const barisKomik = (k, info, depan, tujuan) =>
  h(
    'a',
    { class: 'item-row', href: '#' + (tujuan || 'detail-' + k.id) },
    depan,
    h('div', { class: 'cover' }, sampul(k)),
    h('div', { class: 'grow' }, h('b', null, k.judul), h('div', { class: 'hint' }, info)),
  );
const genreSemua = () => [...new Set(S.komik.flatMap((k) => k.genre))].sort();
const chips = (opsi, kini, pilih) => {
  const baris = h('div', { class: 'chips' });
  baris.append(
    ...opsi.map((o, i) =>
      h(
        'button',
        {
          class: 'chip',
          'aria-pressed': String(o === kini),
          onclick: (e) => {
            baris
              .querySelectorAll('.chip')
              .forEach((b) => b.setAttribute('aria-pressed', String(b === e.currentTarget)));
            pilih(o, i);
          },
        },
        o,
      ),
    ),
  );
  return baris;
};
const petunjukKomik = () => {
  const sebab = galatKomik ? ' (' + galatKomik + ')' : '';
  if (!S.komikAda) return 'Komik gagal dimuat' + sebab + '. Periksa deployment API Vercel, lalu muat ulang.';
  return (staf() ? 'Belum ada komik. Tambahkan lewat Panel admin.' : 'Belum ada komik.') + sebab;
};

const hero = (pilihan, rank) => {
  const kotak = h('section', { class: 'hero', 'aria-label': 'Komik pilihan' });
  let timer;
  const tampil = (i) => {
    slide = (i + pilihan.length) % pilihan.length;
    const k = pilihan[slide],
      akhir = k.bab.at(-1);
    clearTimeout(timer);
    kotak.replaceChildren(
      h('img', { class: 'bg', src: aman(k.sampul) ? k.sampul : sampulKosong, alt: '' }),
      h(
        'div',
        { class: 'meta' },
        h('span', { class: 'badge' }, 'Pilihan'),
        h('span', null, 'Top #' + rank.get(k.id)),
        k.rating ? h('span', { class: 'star' }, icon('star', true), k.rating.toFixed(1)) : null,
      ),
      h(
        'p',
        { class: 'sub' },
        `${k.status}, ${k.latest_chapter != null && k.latest_chapter !== '' ? 'Chapter terbaru ' + k.latest_chapter : k.bab.length ? k.bab.length + ' Chapter' : 'Chapter belum diketahui'}`,
      ),
      h('h1', null, k.judul),
      h('p', { class: 'clamp' }, k.sinopsis),
      h(
        'div',
        { class: 'tags' },
        k.genre.slice(0, 4).map((g) => h('span', { class: 'tag' }, g)),
      ),
      h(
        'div',
        { class: 'aksi' },
        h(
          'a',
          { class: 'btn red', href: akhir ? '#baca-' + encodeURIComponent(akhir.url || akhir.id) : '#detail-' + k.id },
          icon('play', true),
          akhir ? 'Baca Chapter ' + akhir.nomor : 'Baca sekarang',
        ),
        akhir ? h('a', { class: 'btn', href: '#detail-' + k.id }, icon('info'), 'Detail') : null,
      ),
      h(
        'div',
        { class: 'slides' },
        pilihan.map((x, n) =>
          h(
            'button',
            {
              class: 'bar' + (n === slide ? ' on' : ''),
              'aria-label': 'Tampilkan ' + x.judul,
              onclick: () => tampil(n),
            },
            h('i', null, h('b')),
          ),
        ),
        h('button', { class: 'round', 'aria-label': 'Sebelumnya', onclick: () => tampil(slide - 1) }, icon('back')),
        h('button', { class: 'round', 'aria-label': 'Berikutnya', onclick: () => tampil(slide + 1) }, icon('next')),
      ),
    );
    if (pilihan.length > 1 && !matchMedia('(prefers-reduced-motion:reduce)').matches)
      timer = setTimeout(() => tampil(slide + 1), 6000);
  };
  bersihkan.push(() => clearTimeout(timer));
  tampil(slide);
  return kotak;
};

async function hBeranda(v) {
  await muatKomik();
  const rank = peringkatMap();
  let pilihan = S.komik.filter((k) => k.pilihan).slice(0, 5);
  if (!pilihan.length) pilihan = S.komik.slice(0, 5);
  const p = pustaka();
  const lanjut = p.riwayat.map((r) => ({ ...r, k: cariKomik(r.komik, p) })).find((r) => r.k);
  const total = Number(lanjut?.k.latest_chapter) || 0;
  const adaHitungan = S.komik.some((k) => k.dibaca > 0);
  const rel = (list, nomor) =>
    h(
      'div',
      { class: 'rel' },
      list.map((k, i) => kartu(k, nomor ? i + 1 : 0)),
    );
  const populer = h('div');
  const isiPopuler = (g) => {
    const list = [...S.komik]
      .sort((a, b) => b.dibaca - a.dibaca)
      .filter((k) => g === 'Semua' || k.genre.includes(g))
      .slice(0, 8);
    populer.replaceChildren(list.length ? rel(list, adaHitungan) : kosong('Belum ada komik di genre ini.'));
  };
  isiPopuler('Semua');
  const tamat = S.komik.filter((k) => k.status === 'Tamat').slice(0, 8);
  const waktu = (k) => Date.parse(k.diperbarui) || 0;
  const baru = [...S.komik].sort((a, b) => waktu(b) - waktu(a)).slice(0, 6);
  const akhirChat = globalTampil().slice(-2);
  const obrolanGlobal = h(
    'a',
    { class: 'lounge', href: '#global' },
    h('h2', null, 'Chat global'),
    akhirChat.length
      ? akhirChat.map((m) => h('p', null, h('b', null, pengguna(m.sender).username + ': '), cuplikan(m)))
      : h('p', null, S.uid ? 'Belum ada obrolan. Mulai duluan!' : 'Masuk untuk ngobrol dengan pembaca lain.'),
    h('span', { class: 'btn small red' }, S.uid ? 'Buka chat' : 'Masuk'),
  );
  const j = new Date().getHours();
  const salam = j < 11 ? 'Selamat pagi' : j < 15 ? 'Selamat siang' : j < 18 ? 'Selamat sore' : 'Selamat malam';
  const cariPil = h(
    'button',
    {
      class: 'cari-pil',
      type: 'button',
      onclick: () => {
        ke('katalog');
        setTimeout(() => $('#cari')?.focus(), 80);
      },
    },
    icon('search'),
    'Cari judul atau penulis',
  );
  const pintas = h(
    'nav',
    { class: 'pintas', 'aria-label': 'Pintasan' },
    [
      ['katalog', 'Katalog', 'grid'],
      ['pustaka', 'Tersimpan', 'save'],
      ['teman', 'Chat privat', 'user'],
      ['suara', 'Voice room', 'mic'],
    ].map(([t, l, i]) => h('a', { href: '#' + t }, h('span', null, icon(i)), l)),
  );
  const atasnya = atas({ polos: !!S.komik.length });
  v.append(
    atasnya,
    h(
      'main',
      { class: 'page' + (S.komik.length ? '' : ' below-top') },
      S.komik.length
        ? [
            h(
              'div',
              { class: 'sapa' },
              h('p', null, S.uid && S.me ? salam + ', ' + S.me.username : salam),
              h('h1', null, 'Mau baca apa?'),
            ),
            cariPil,
            hero(pilihan, rank),
            pintas,
            lanjut
              ? h(
                  'a',
                  { class: 'lanjut', href: '#baca-' + encodeURIComponent(lanjut.bab) },
                  h('div', { class: 'cover' }, sampul(lanjut.k)),
                  h(
                    'div',
                    { class: 'grow' },
                    h('b', null, lanjut.k.judul),
                    h('span', { class: 'hint' }, 'Lanjutkan Chapter ' + lanjut.nomor + (total ? ' dari ' + total : '')),
                    total
                      ? h(
                          'span',
                          { class: 'maju' },
                          h('i', { style: `width:${Math.min(100, (lanjut.nomor / total) * 100)}%` }),
                        )
                      : null,
                  ),
                  h('span', { class: 'putar' }, icon('play', true)),
                )
              : null,
            judulBagian(adaHitungan ? 'Paling banyak dibaca' : 'Jelajahi per genre', 'peringkat'),
            chips(['Semua', ...genreSemua()], 'Semua', isiPopuler),
            populer,
            judulBagian('Baru diperbarui', 'katalog'),
            h(
              'div',
              { class: 'grid tiga' },
              baru.map((k) => kartu(k)),
            ),
            tamat.length ? [judulBagian('Sudah tamat', 'katalog'), rel(tamat)] : null,
          ]
        : kosong(
            petunjukKomik(),
            staf() && S.komikAda ? h('a', { class: 'btn red', href: '#admin' }, 'Tambah komik') : null,
          ),
      obrolanGlobal,
      kaki(),
    ),
  );
  if (S.komik.length) {
    const gulir = () => atasnya.classList.toggle('solid', scrollY > 40);
    addEventListener('scroll', gulir, { passive: true });
    bersihkan.push(() => removeEventListener('scroll', gulir));
  }
}

const tabKatalog = (aktif) =>
  h(
    'nav',
    { class: 'tabs', 'aria-label': 'Bagian katalog' },
    [
      ['katalog', 'Jelajah'],
      ['jadwal', 'Jadwal'],
      ['peringkat', 'Peringkat'],
    ].map(([k, l]) => h('a', { href: '#' + k, 'aria-current': aktif === k ? 'page' : null }, l)),
  );

async function hKatalog(v) {
  await muatKomik();
  const hasilnya = h('div');
  const areaMuat = h('div', { class: 'pad', style: 'display:flex;justify-content:center;padding-bottom:28px' });
  let nomorCari = 0;
  let tunda;
  let cari = { q: '', items: [], halaman: 0, lagi: false };
  bersihkan.push(() => clearTimeout(tunda));
  const ambilHasil = async (q, halaman) => {
    const { items, meta } = await searchComics(q, halaman);
    if (q !== saring.q.trim()) return; // jawaban untuk ketikan yang sudah berubah
    const lama = halaman > 1 ? cari.items : [];
    cari = {
      q,
      halaman,
      items: [...lama, ...ambilUnikManhwa(items, lama)],
      lagi: Boolean(meta.has_next),
    };
  };
  const isi = async () => {
    const q = saring.q.trim();
    const token = ++nomorCari;
    let sumber = S.komik;
    let dariApi = false;

    if (q) {
      try {
        if (cari.q !== q) {
          hasilnya.replaceChildren(kosong('Mencari…'));
          areaMuat.replaceChildren();
          await ambilHasil(q, 1);
        }
      } catch (error) {
        console.warn('Pencarian API gagal, memakai data yang sudah dimuat:', error);
      }
      if (token !== nomorCari || q !== saring.q.trim()) return;
      if (cari.q === q) {
        sumber = cari.items;
        dariApi = true;
      }
    }

    // Hasil dari API tidak disaring ulang menurut judul: sumbernya bisa cocok lewat judul lain.
    const query = dariApi ? '' : q.toLowerCase();
    const list = sumber.filter(
      (k) =>
        (!query || (k.judul + ' ' + k.penulis).toLowerCase().includes(query)) &&
        (saring.genre === 'Semua' || k.genre.includes(saring.genre)) &&
        (saring.status === 'Semua' || k.status === saring.status),
    );
    list.sort(
      {
        Terbaru: (a, b) => {
          const ta = Date.parse(a.diperbarui || '') || 0;
          const tb = Date.parse(b.diperbarui || '') || 0;
          return tb - ta;
        },
        Populer: (a, b) => b.dibaca - a.dibaca,
        Rating: (a, b) => b.rating - a.rating,
        'A-Z': (a, b) => a.judul.localeCompare(b.judul),
      }[saring.urut],
    );
    const kalauKosong = q || sumber.length ? 'Komik tidak ditemukan. Coba kata atau filter lain.' : petunjukKomik();
    hasilnya.replaceChildren(kisi(list, kalauKosong));
    areaMuat.replaceChildren();
    if (dariApi && cari.lagi) {
      const btn = h('button', { class: 'btn red', type: 'button' }, 'Muat hasil lainnya');
      btn.onclick = async () => {
        btn.disabled = true;
        btn.textContent = 'Mencari…';
        try {
          await ambilHasil(q, cari.halaman + 1);
          isi();
        } catch (error) {
          btn.disabled = false;
          btn.textContent = 'Coba Muat Lagi';
          console.warn(error);
        }
      };
      areaMuat.append(btn);
    } else if (!q && komikLagi) {
      const btn = h('button', { class: 'btn red', type: 'button' }, 'Muat Manhwa Lainnya');
      btn.onclick = async () => {
        if (komikMemuat) return;
        btn.disabled = true;
        btn.textContent = 'Memuat Manhwa...';
        try {
          const jumlah = await muatKomikBerikutnya();
          await isi();
          if (!jumlah && komikLagi) {
            btn.textContent = 'Tidak ada judul baru di halaman ini';
            btn.disabled = true;
          }
        } catch (error) {
          btn.disabled = false;
          btn.textContent = 'Coba Muat Lagi';
          console.warn(error);
        }
      };
      areaMuat.append(btn);
    } else if (!q && !komikLagi) {
      areaMuat.append(h('p', { class: 'hint' }, 'Semua Manhwa yang tersedia sudah dimuat.'));
    }
  };
  const pilih = (id, kunci, opsi, label) => {
    const el = h(
      'select',
      { class: 'input', id, 'aria-label': label },
      opsi.map((o) => h('option', { value: o }, o === 'Semua' ? 'Semua status' : o)),
    );
    el.value = saring[kunci];
    el.onchange = () => {
      saring[kunci] = el.value;
      isi();
    };
    return el;
  };
  isi();
  v.append(
    atas(),
    h(
      'main',
      { class: 'page below-top' },
      tabKatalog('katalog'),
      h(
        'div',
        { class: 'pad', style: 'margin-top:12px' },
        h('input', {
          class: 'input',
          id: 'cari',
          type: 'search',
          placeholder: 'Cari judul atau penulis',
          'aria-label': 'Cari komik',
          value: saring.q,
          oninput: (e) => {
            saring.q = e.target.value;
            clearTimeout(tunda);
            tunda = setTimeout(isi, 500); // tunggu selesai mengetik
          },
        }),
        h(
          'div',
          { class: 'row', style: 'margin:10px 0 4px;flex-wrap:nowrap' },
          pilih('f-status', 'status', ['Semua', 'Ongoing', 'Tamat', 'Hiatus'], 'Status'),
          pilih('f-urut', 'urut', ['Terbaru', 'Populer', 'Rating', 'A-Z'], 'Urutkan'),
        ),
      ),
      chips(['Semua', ...genreSemua()], saring.genre, (g) => {
        saring.genre = g;
        isi();
      }),
      h('div', { style: 'height:10px' }),
      hasilnya,
      areaMuat,
    ),
  );
}

async function hJadwal(v) {
  await muatKomik();
  const list = h('div');
  const isi = () => {
    const a = S.komik.filter((k) => k.hari === hariPilih && k.status === 'Ongoing');
    list.replaceChildren(
      ...(a.length
        ? a.map((k) =>
            barisKomik(
              k,
              `${k.bab.length ? 'Terakhir Chapter ' + k.bab.at(-1).nomor : 'Belum ada bab'}. ${k.genre.join(', ')}`,
            ),
          )
        : [kosong('Tidak ada jadwal rilis di hari ini.')]),
    );
  };
  isi();
  v.append(
    atas(),
    h(
      'main',
      { class: 'page below-top' },
      tabKatalog('jadwal'),
      h('div', { style: 'height:10px' }),
      chips(HARI, HARI[hariPilih], (_, i) => {
        hariPilih = i;
        isi();
      }),
      list,
    ),
  );
}

async function hPeringkat(v) {
  await muatKomik();
  const mode = ['Rating', 'Paling dibaca', 'Chapter terbanyak'];
  const nilai = [(k) => k.rating, (k) => k.dibaca, (k) => k.bab.length];
  const info = [
    (k) => '★ ' + k.rating.toFixed(1),
    (k) => k.dibaca.toLocaleString('id-ID') + ' kali dibaca',
    (k) => k.bab.length + ' bab',
  ];
  const list = h('div');
  const isi = () =>
    list.replaceChildren(
      ...(S.komik.length
        ? [...S.komik]
            .sort((a, b) => nilai[modeRank](b) - nilai[modeRank](a))
            .map((k, i) => barisKomik(k, info[modeRank](k), h('span', { class: 'num' }, i + 1)))
        : [kosong(petunjukKomik())]),
    );
  isi();
  v.append(
    atas(),
    h(
      'main',
      { class: 'page below-top' },
      tabKatalog('peringkat'),
      h('div', { style: 'height:10px' }),
      chips(mode, mode[modeRank], (_, i) => {
        modeRank = i;
        isi();
      }),
      list,
    ),
  );
}

async function hPustaka(v) {
  await muatKomik();
  const isi = h('main', { class: 'page below-top' });
  const gambar = () => {
    const p = pustaka();
    const tersimpan = p.simpan.map((id) => cariKomik(id, p)).filter(Boolean);
    const riwayat = p.riwayat.map((r) => ({ ...r, k: cariKomik(r.komik, p) })).filter((r) => r.k);
    isi.replaceChildren(
      judulBagian('Tersimpan'),
      kisi(tersimpan, 'Belum ada. Ketuk "Simpan" di halaman komik.'),
      judulBagian('Riwayat baca'),
      ...(riwayat.length
        ? riwayat.map((r) => barisKomik(r.k, `Terakhir bab ${r.nomor}`, null, 'baca-' + encodeURIComponent(r.bab)))
        : [kosong('Komik yang kamu baca akan muncul di sini.')]),
    );
  };
  gambar();
  v.append(atas(), isi);
  if (await lengkapiInfo()) gambar();
}

async function hDetail(v, id) {
  let detail;
  try {
    detail = await fetchDetail(id);
  } catch (error) {
    console.warn('Gagal memuat detail komik:', error);
    return hHilang(v);
  }
  if (!detail) return hHilang(v);

  await muatKomik(); // dipakai bagian "Mungkin kamu suka", juga saat halaman ini dimuat ulang
  const k = dariDetail(id, detail);

  // Simpan detail aktif agar reader dapat mencari bab sebelumnya/berikutnya.
  window.__currentKomik = k;

  const p = pustaka();
  const terakhir = p.riwayat.find((r) => r.komik === k.id);
  const simpan = h('button', { class: 'btn', id: 'simpan' });
  const cat = () => {
    const on = pustaka().simpan.includes(k.id);
    simpan.replaceChildren(icon('save', on), on ? 'Tersimpan' : 'Simpan');
  };
  simpan.onclick = () => {
    const q = pustaka();
    q.simpan = q.simpan.includes(k.id) ? q.simpan.filter((x) => x !== k.id) : [...q.simpan, k.id];
    q.info[k.id] = ringkasKomik(k);
    simpanan.taruh('kv-pustaka', q);
    cat();
  };
  cat();

  const daftarBab = h('div', { class: 'chapters' });
  let cariBab = '';
  const isiBab = () => {
    const a = k.bab
      .filter((b) => String(b.nomor).startsWith(cariBab))
      .sort((x, y) => {
        const nx = Number(x.nomor),
          ny = Number(y.nomor);
        if (Number.isFinite(nx) && Number.isFinite(ny) && nx !== ny) return nx - ny;
        return String(x.nomor).localeCompare(String(y.nomor), undefined, { numeric: true });
      });
    if (babTerbaru) a.reverse();
    daftarBab.replaceChildren(
      ...a.map((b) =>
        h(
          'a',
          {
            href: '#baca-' + encodeURIComponent(b.url || b.id),
            class: p.dibaca.includes(b.id) ? 'seen' : '',
          },
          h('span', null, `Chapter ${b.nomor}${b.judul ? ': ' + b.judul : ''}`),
          h('small', null, b.dibuat ? ringkasWaktu(b.dibuat) : ''),
        ),
      ),
    );
  };
  isiBab();

  const urut = h(
    'button',
    {
      class: 'btn small',
      onclick: () => {
        babTerbaru = !babTerbaru;
        urut.textContent = babTerbaru ? 'Terbaru' : 'Terlama';
        isiBab();
      },
    },
    babTerbaru ? 'Terbaru' : 'Terlama',
  );

  const mirip = S.komik.filter((x) => x.id !== k.id && x.genre.some((g) => k.genre.includes(g))).slice(0, 3);

  v.append(
    atas({ kembali: 'katalog', judul: k.judul, aksi: [] }),
    h(
      'main',
      { class: 'page below-top' },
      h(
        'div',
        { class: 'detail pad' },
        h('div', { class: 'cover' }, sampul(k)),
        h(
          'div',
          null,
          h('h1', null, k.judul),
          h('p', { class: 'hint' }, [k.penulis, k.status].filter(Boolean).join(', ')),
          h(
            'div',
            { class: 'meta', style: 'margin-top:6px' },
            k.rating ? h('span', { class: 'star' }, icon('star', true), k.rating.toFixed(1)) : null,
            h('span', { class: 'hint' }, `${k.dibaca.toLocaleString('id-ID')} kali dibaca`),
          ),
        ),
      ),
      h(
        'div',
        { class: 'pad' },
        h(
          'div',
          { class: 'tags' },
          k.genre.map((g) => h('span', { class: 'tag' }, g)),
        ),
        h('p', { style: 'color:#c8d4f0' }, k.sinopsis),
        h(
          'div',
          { class: 'row', style: 'margin-top:16px' },
          k.bab.length
            ? h(
                'a',
                {
                  class: 'btn red',
                  style: 'flex:1',
                  href:
                    '#baca-' +
                    encodeURIComponent(
                      terakhir && k.bab.some((b) => b.id === terakhir.bab)
                        ? k.bab.find((b) => b.id === terakhir.bab)?.url || terakhir.bab
                        : k.bab[0].url || k.bab[0].id,
                    ),
                },
                icon('play', true),
                terakhir ? `Lanjut Chapter ${terakhir.nomor}` : 'Mulai baca',
              )
            : null,
          simpan,
        ),
      ),
      h('div', { class: 'head' }, h('h2', null, 'Daftar Chapter'), urut),
      k.bab.length
        ? [
            h(
              'div',
              { class: 'pad', style: 'margin-bottom:10px' },
              h('input', {
                class: 'input',
                inputmode: 'numeric',
                placeholder: 'Cari nomor Chapter',
                'aria-label': 'Cari nomor bab',
                oninput: (e) => {
                  cariBab = e.target.value.trim();
                  isiBab();
                },
              }),
            ),
            daftarBab,
          ]
        : kosong('Chapter belum tersedia.'),
      mirip.length ? [judulBagian('Mungkin kamu suka'), kisi(mirip, '')] : null,
    ),
  );
}

async function hBaca(v, id) {
  let chapterUrl;
  try {
    chapterUrl = decodeURIComponent(id);
  } catch {
    chapterUrl = id;
  }

  // Pakai detail yang sedang aktif hanya bila memang memuat bab ini.
  const aktif = window.__currentKomik;
  let k = aktif?.bab.some((b) => (b.url || b.id) === chapterUrl) ? aktif : null;
  // Selain itu (muat ulang, atau dibuka dari riwayat), pulihkan dari riwayat baca.
  if (!k) {
    const saved = pustaka().riwayat.find((r) => r.bab === chapterUrl);
    if (saved) {
      try {
        const detail = await fetchDetail(saved.komik);
        if (detail) k = window.__currentKomik = dariDetail(saved.komik, detail);
      } catch (error) {
        console.warn('Gagal memulihkan detail komik:', error);
      }
    }
  }
  if (!k) return hHilang(v);

  let images;
  try {
    images = await fetchChapterImages(chapterUrl);
  } catch (error) {
    console.warn('Gagal memuat halaman bab:', error);
    return hHilang(v);
  }

  const i = k.bab.findIndex((b) => (b.url || b.id) === chapterUrl);
  if (i < 0) return hHilang(v);

  const bab = k.bab[i];
  const lalu = k.bab[i - 1];
  const lanjut = k.bab[i + 1];
  const babId = bab.id;
  const nomor = bab.nomor;

  const p = pustaka();
  p.riwayat = [{ komik: k.id, bab: babId, nomor }, ...p.riwayat.filter((r) => r.komik !== k.id)].slice(0, 30);
  p.dibaca = [...new Set([...p.dibaca, babId])].slice(-800);
  p.info[k.id] = ringkasKomik(k);
  simpanan.taruh('kv-pustaka', p);

  const pilih = h(
    'select',
    {
      class: 'input',
      id: 'pilih-bab',
      'aria-label': 'Pilih bab',
      style: 'width:auto;min-height:38px;padding:4px 8px',
    },
    k.bab.map((b) => h('option', { value: b.url || b.id }, 'Chapter ' + b.nomor)),
  );
  pilih.value = chapterUrl;
  pilih.onchange = () => ke('baca-' + encodeURIComponent(pilih.value));

  v.append(
    atas({ kembali: 'detail-' + k.id, judul: k.judul, aksi: [pilih] }),
    h(
      'main',
      { class: 'reader', style: 'padding-top:var(--top)' },
      images.filter(aman).map((src, n) => h('img', { src, alt: 'Halaman ' + (n + 1), loading: n > 1 ? 'lazy' : null })),
      h(
        'div',
        { class: 'reader-end' },
        lalu
          ? h('a', { class: 'btn', href: '#baca-' + encodeURIComponent(lalu.url || lalu.id) }, 'Sebelumnya')
          : h('a', { class: 'btn', href: '#detail-' + k.id }, 'Daftar bab'),
        lanjut
          ? h('a', { class: 'btn red', href: '#baca-' + encodeURIComponent(lanjut.url || lanjut.id) }, 'Berikutnya')
          : h('a', { class: 'btn red', href: '#global' }, 'Bahas di chat'),
      ),
      h(
        'div',
        { class: 'pad', style: 'padding-bottom:40px' },
        h('p', { class: 'hint' }, 'Komentar bab dinonaktifkan sementara.'),
      ),
    ),
  );
}
