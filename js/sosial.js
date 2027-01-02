/* ---------- akun ---------- */
const mintaMasuk = (v, teks) => {
  tujuanMasuk = location.hash.slice(1);
  v.append(
    atas(),
    h(
      'main',
      { class: 'page below-top' },
      kosong(teks, h('a', { class: 'btn red', href: '#masuk' }, 'Masuk atau daftar')),
    ),
  );
};

function hMasuk(v) {
  if (S.uid) return ke('profil');
  let daftar = false;
  const bingkai = h('main', { class: 'page below-top masuk' });
  const gambar = () => {
    const salah = h('p', { class: 'err', role: 'alert' });
    const isian = (id, label, attrs) => kolom(label, h('input', { class: 'input', id, required: true, ...attrs }));
    const kirim = h(
      'button',
      { class: 'btn red wide', type: 'submit', id: 'auth-submit' },
      daftar ? 'Daftar' : 'Masuk',
    );
    const form = h(
      'form',
      { class: 'pad' },
      h('h1', { style: 'font-size:24px;margin-bottom:4px' }, daftar ? 'Buat akun' : 'Selamat datang'),
      h('p', { class: 'hint', style: 'margin-bottom:18px' }, 'Untuk berteman, ngobrol, dan berkomentar.'),
      daftar
        ? isian('u', 'Nama pengguna', {
            maxlength: '20',
            autocomplete: 'username',
            placeholder: '3-20 huruf, angka, atau _',
          })
        : null,
      isian('em', 'Email', { type: 'email', autocomplete: 'email' }),
      isian('pw', 'Kata sandi', {
        type: 'password',
        minlength: '6',
        autocomplete: daftar ? 'new-password' : 'current-password',
      }),
      salah,
      kirim,
      h(
        'button',
        {
          class: 'btn wide',
          type: 'button',
          id: 'ganti-mode',
          style: 'margin-top:10px',
          onclick: () => {
            daftar = !daftar;
            gambar();
          },
        },
        daftar ? 'Sudah punya akun? Masuk' : 'Belum punya akun? Daftar',
      ),
    );
    form.onsubmit = async (e) => {
      e.preventDefault();
      salah.textContent = '';
      kirim.disabled = true;
      try {
        const email = $('#em', form).value.trim(),
          password = $('#pw', form).value;
        if (daftar) {
          const username = $('#u', form).value.trim();
          if (!/^\w{3,20}$/.test(username)) throw new Error('Nama: 3-20 huruf, angka, atau _ (tanpa spasi).');
          const d = hasil(await sb.auth.signUp({ email, password, options: { data: { username } } }));
          if (!d.session) {
            toast('Cek email untuk konfirmasi akun, lalu masuk.');
            daftar = false;
            gambar();
            return;
          }
        } else hasil(await sb.auth.signInWithPassword({ email, password }));
      } catch (err) {
        salah.textContent = galat(err).message;
      }
      kirim.disabled = false;
    };
    bingkai.replaceChildren(form);
  };
  gambar();
  v.append(atas({ aksi: [] }), bingkai);
  v.append(bawahNav('profil'));
}

/* ---------- admin pengguna ---------- */
async function aturBlokir(id) {
  const sudah = S.ban.has(id);
  if (!(await yakin(`${sudah ? 'Cabut blokir Kurovia untuk' : 'Blokir dari seluruh Kurovia'} ${pengguna(id).username}?`, sudah ? 'Cabut blokir' : 'Blokir')))
    return;
  hasil(await (sudah ? sb.from('bans').delete().eq('user_id', id) : sb.from('bans').insert({ user_id: id })));
  await muatPeran();
  toast('Berhasil.');
  kabar('peran');
}

/* ---------- blokir pribadi ---------- */
async function aturBlokirku(id) {
  const sudah = S.blokir.has(id);
  const nama = pengguna(id).username;
  const tanya = sudah ? `Buka blokir ${nama}?` : `Blokir ${nama}? Kalian tidak bisa saling kirim pesan, dan pertemanan dihapus.`;
  if (!(await yakin(tanya, sudah ? 'Buka blokir' : 'Blokir'))) return;
  if (sudah) hasil(await sb.from('blocks').delete().eq('blocker', S.uid).eq('blocked', id));
  else {
    hasil(await sb.from('blocks').insert({ blocked: id }));
    await hapusTeman(id);
  }
  await muatBlokir();
  toast(sudah ? 'Blokir dibuka.' : 'Pengguna diblokir.');
  kabar('teman');
}
const daftarBlokir = () =>
  lembar((tutup) => [
    h('h2', null, 'Pengguna diblokir'),
    S.blokir.size
      ? [...S.blokir].map((id) =>
          tombol('Buka blokir ' + pengguna(id).username, () => {
            tutup();
            return aturBlokirku(id);
          }),
        )
      : h('p', { class: 'hint' }, 'Belum ada yang kamu blokir.'),
    tombol('Tutup', tutup),
  ]);

/* ---------- teman & status ---------- */
const tabChat = (aktif) =>
  h(
    'nav',
    { class: 'tabs', 'aria-label': 'Bagian chat' },
    [
      ['global', 'Global'],
      ['teman', 'Privat'],
      ['suara', 'Suara'],
    ].map(([k, l]) => h('a', { href: '#' + k, 'aria-current': aktif === k ? 'page' : null }, l)),
  );
const tambahTeman = async (id) => {
  const { error } = await sb.from('friends').insert({ addressee: id });
  if (error && !/duplicate/i.test(error.message)) throw galat(error);
  await muatTeman();
  toast('Permintaan terkirim.');
  kabar('teman');
};
const terimaTeman = async (id) => {
  hasil(await sb.from('friends').update({ accepted: true }).eq('requester', id).eq('addressee', S.uid));
  await muatTeman();
  kabar('teman');
};
const hapusTeman = async (id) => {
  hasil(
    await sb
      .from('friends')
      .delete()
      .or(`and(requester.eq.${S.uid},addressee.eq.${id}),and(requester.eq.${id},addressee.eq.${S.uid})`),
  );
  await muatTeman();
  kabar('teman');
};
const statusHidup = (id) => {
  const x = S.status.get(id);
  return x && Date.now() - Date.parse(x.created_at) < 864e5 ? x : null;
};

function hGlobal(v) {
  if (!S.uid) {
    mintaMasuk(v, 'Masuk untuk membaca dan mengirim chat global.');
    v.append(bawahNav('global'));
    return;
  }
  const info = h('small');
  const ruang = ruangChat(null);
  const perbarui = () => {
    info.textContent = S.online.size
      ? `${S.online.size} online. Ketuk foto untuk lihat profil.`
      : 'Ketuk foto untuk lihat profil.';
  };
  const bersihkanSemua = async () => {
    if (!(await yakin('Hapus SEMUA pesan chat global?', 'Hapus semua'))) return;
    hasil(await sb.from('messages').delete().is('receiver', null));
    await muatChat();
    kabar('pesan');
  };
  v.append(
    h(
      'main',
      { class: 'chat with-nav' },
      h(
        'header',
        { class: 'chat-head' },
        h('div', { class: 'who' }, h('b', null, 'Chat global'), info),
        peranku() === 'owner'
          ? h(
              'button',
              {
                class: 'iconbtn',
                'aria-label': 'Bersihkan chat global',
                onclick: () => jalankan(null, bersihkanSemua),
              },
              icon('trash'),
            )
          : null,
      ),
      tabChat('global'),
      ruang.bagian,
    ),
    bawahNav('global'),
  );
  perbarui();
  ruang.gambar();
  segarkanOrang();
  bersihkan.push(ruang.tutup);
  saatData = () => {
    perbarui();
    ruang.gambar();
  };
}

function hTeman(v) {
  if (!S.uid) {
    mintaMasuk(v, 'Masuk untuk chat privat.');
    v.append(bawahNav('global'));
    return;
  }
  const cerita = h('div', { class: 'strip' }),
    minta = h('div'),
    daftar = h('div', { class: 'list' }),
    temuan = h('div', { class: 'list' });
  let noCari = 0,
    tunda;
  const cari = h('input', {
    class: 'input',
    id: 'cari-teman',
    type: 'search',
    placeholder: 'Cari orang untuk dichat',
    'aria-label': 'Cari pengguna',
  });
  const jalanCari = async () => {
    const n = ++noCari,
      q = cari.value
        .trim()
        .replace(/^@/, '')
        .replace(/[^\w ]/g, '');
    if (!q) return temuan.replaceChildren();
    const d = hasil(await sb.from('profiles').select('*').ilike('username', `%${q}%`).neq('id', S.uid).limit(15));
    if (n !== noCari) return;
    d.forEach((p) => S.orang.set(p.id, p));
    temuan.replaceChildren(
      ...(d.length
        ? d.map((o) =>
            h(
              'div',
              { class: 'person' },
              h('a', { href: '#orang-' + o.id }, ava(o)),
              h(
                'a',
                { class: 'who', href: '#orang-' + o.id },
                h('b', null, o.username, lencana(o.id)),
                h('small', null, o.bio || ''),
              ),
              S.blokir.has(o.id) ? null : h('a', { class: 'btn small', href: '#dm-' + o.id }, 'Chat'),
              S.blokir.has(o.id)
                ? h('a', { class: 'btn small', href: '#orang-' + o.id }, 'Diblokir')
                : idTeman().includes(o.id)
                ? null
                : permintaan().includes(o.id)
                  ? tombol(
                      'Terima',
                      async () => {
                        await terimaTeman(o.id);
                        await jalanCari();
                      },
                      'small red',
                    )
                  : terkirim().includes(o.id)
                    ? h('button', { class: 'btn small', disabled: true }, 'Terkirim')
                    : tombol(
                        'Tambah',
                        async () => {
                          await tambahTeman(o.id);
                          await jalanCari();
                        },
                        'small red',
                      ),
            ),
          )
        : [kosong('Tidak ada pengguna dengan nama itu.')]),
    );
  };
  cari.oninput = () => {
    clearTimeout(tunda);
    tunda = setTimeout(() => jalankan(null, jalanCari), 300);
  };

  const gambar = () => {
    cerita.replaceChildren(
      h(
        'a',
        { class: 'story', href: '#status' },
        h('span', { class: 'add' }, icon('plus')),
        h('span', null, 'Buat status'),
      ),
      ...[S.uid, ...idTeman()]
        .filter(statusHidup)
        .map((id) =>
          h(
            'a',
            { class: 'story', href: '#lihat-' + id },
            h('span', { class: 'ring' }, ava(pengguna(id))),
            h('span', null, id === S.uid ? 'Status saya' : pengguna(id).username),
          ),
        ),
    );
    const req = permintaan();
    minta.replaceChildren(
      ...(req.length
        ? [
            judulBagian(`Permintaan teman (${req.length})`),
            ...req.map((id) =>
              h(
                'div',
                { class: 'person' },
                h('a', { href: '#orang-' + id }, ava(pengguna(id))),
                h(
                  'a',
                  { class: 'who', href: '#orang-' + id },
                  h('b', null, pengguna(id).username),
                  h('small', null, 'Ingin berteman'),
                ),
                tombol('Terima', () => terimaTeman(id), 'small red'),
                tombol('Tolak', () => hapusTeman(id), 'small'),
              ),
            ),
          ]
        : []),
    );
    const obrol = percakapan();
    daftar.replaceChildren(
      ...(obrol.length
        ? obrol.map(({ o, akhir, n }) =>
            h(
              'a',
              { class: 'person', href: '#dm-' + o.id, 'data-id': o.id },
              ava(o, S.online.has(o.id) ? 'online' : ''),
              h(
                'span',
                { class: 'who' },
                h('b', null, o.username, lencana(o.id), idTeman().includes(o.id) ? null : h('span', { class: 'asing' }, 'Bukan teman')),
                h(
                  'small',
                  { class: n ? 'new' : '' },
                  akhir ? (akhir.sender === S.uid ? 'Kamu: ' : '') + cuplikan(akhir) : 'Belum ada pesan',
                ),
              ),
              h(
                'span',
                { class: 'side' },
                akhir ? ringkasWaktu(akhir.created_at) : '',
                n ? h('span', { class: 'pill' }, n) : null,
              ),
            ),
          )
        : [kosong('Belum ada chat. Cari nama pengguna di atas.')]),
    );
  };
  v.append(
    h(
      'main',
      { class: 'page' },
      h(
        'header',
        { class: 'chat-head' },
        h('div', { class: 'who' }, h('b', null, 'Chat privat'), h('small', null, 'Chat terbaru ada di paling atas')),
      ),
      h('div', { style: 'margin-top:8px' }, tabChat('teman')),
      h('div', { class: 'pad', style: 'margin:12px 0 8px' }, cari),
      temuan,
      cerita,
      minta,
      judulBagian('Pesan'),
      daftar,
    ),
    bawahNav('global'),
  );
  gambar();
  segarkanOrang();
  saatData = gambar;
}

async function hDM(v, pid) {
  if (!S.uid) return mintaMasuk(v, 'Masuk untuk chat pribadi.');
  await perlu([pid]);
  const o = S.orang.get(pid);
  if (!o || pid === S.uid) return hHilang(v);
  const foto = h('a', { href: '#orang-' + pid, 'aria-label': 'Lihat profil' }),
    ket = h('small'),
    nama = h('b');
  const ruang = ruangChat(pid);
  let tanda = '';
  const perbarui = () => {
    const x = pengguna(pid),
      t = [x.foto, x.username, S.online.has(pid)].join('|');
    if (t === tanda) return;
    tanda = t;
    foto.replaceChildren(ava(x, S.online.has(pid) ? 'online' : ''));
    nama.textContent = x.username;
    ket.textContent = S.online.has(pid) ? 'Online' : 'Ketuk untuk lihat profil';
  };
  v.append(
    h(
      'main',
      { class: 'chat' },
      h(
        'header',
        { class: 'chat-head', style: 'padding-left:6px' },
        h('button', { class: 'iconbtn', 'aria-label': 'Kembali', onclick: () => ke('teman') }, icon('back')),
        foto,
        h('a', { class: 'who', href: '#orang-' + pid }, nama, ket),
      ),
      ruang.bagian,
    ),
  );
  perbarui();
  ruang.gambar();
  segarkanOrang();
  bersihkan.push(ruang.tutup);
  saatData = () => {
    perbarui();
    ruang.gambar();
  };
}

function hBuatStatus(v) {
  if (!S.uid) return mintaMasuk(v, 'Masuk untuk membuat status.');
  const teks = h('textarea', {
    class: 'input',
    id: 'st-teks',
    rows: '4',
    maxlength: '140',
    placeholder: 'Lagi apa?',
    'aria-label': 'Isi status',
  });
  const file = h('input', { class: 'input', id: 'st-foto', type: 'file', accept: 'image/*' });
  v.append(
    atas({ kembali: 'teman', judul: 'Buat status', aksi: [] }),
    h(
      'main',
      { class: 'page below-top' },
      h(
        'div',
        { class: 'pad stack' },
        teks,
        kolom('Foto (opsional)', file),
        tombol(
          'Bagikan',
          async () => {
            const t = teks.value.trim(),
              f = file.files[0];
            if (!t && !f) throw new Error('Tulis sesuatu atau pilih foto.');
            const foto = f ? await unggah(await kecilkan(f, 1280)) : '';
            hasil(await sb.from('statuses').delete().eq('user_id', S.uid));
            hasil(await sb.from('statuses').insert({ teks: t, foto, lagu: -1 }));
            await muatStatus();
            toast('Status dibagikan.');
            ke('teman');
          },
          'red',
        ),
        h('p', { class: 'hint' }, 'Status hilang setelah 24 jam.'),
      ),
    ),
  );
}

const formBalas = (id, x) => {
  const isian = h('input', {
    class: 'input',
    id: 'balas-status',
    maxlength: '500',
    placeholder: 'Balas status…',
    'aria-label': 'Balas status',
  });
  const kirim = tombol(
    'Kirim',
    async () => {
      const teks = isian.value.trim();
      if (!teks) throw new Error('Tulis balasanmu dulu.');
      const body = `↪ Status: ${(x.teks || '').replace(/\s+/g, ' ')}\n${x.foto || ''}\n${teks}`;
      const data = hasil(await sb.from('messages').insert({ body, receiver: id }).select().single());
      await terimaPesan(data);
      ke('dm-' + id);
    },
    'red',
  );
  isian.onkeydown = (e) => e.key === 'Enter' && kirim.click();
  return h('div', { class: 'balas-status' }, isian, kirim);
};

const dilaporkanLihat = new Set();
function hLihatStatus(v, id) {
  if (!S.uid) return mintaMasuk(v, 'Masuk untuk melihat status.');
  const x = statusHidup(id);
  if (!x) return ke('teman');
  const o = pengguna(id),
    saya = id === S.uid;
  const kunci = S.uid + id + x.created_at;
  if (!saya && !dilaporkanLihat.has(kunci)) {
    dilaporkanLihat.add(kunci);
    sb.from('status_views')
      .upsert({ owner: id, status_at: x.created_at }, { onConflict: 'owner,viewer,status_at', ignoreDuplicates: true })
      .then(({ error }) => error && dilaporkanLihat.delete(kunci));
  }
  const penonton = h('div');
  const gambar = () => {
    if (!saya) return;
    const a = S.dilihat.filter((y) => y.status_at === x.created_at);
    penonton.replaceChildren(
      h('b', null, `Dilihat ${a.length} orang`),
      ...a.map((y) =>
        h(
          'div',
          { class: 'comment' },
          ava(pengguna(y.viewer)),
          h('div', null, pengguna(y.viewer).username),
          h('small', { class: 'hint' }, jam(y.seen_at)),
        ),
      ),
    );
  };
  const hapus = async () => {
    if (await yakin('Hapus status ini?', 'Hapus')) {
      hasil(await sb.from('statuses').delete().eq('user_id', id));
      await muatStatus();
      ke('teman');
    }
  };
  v.append(
    h(
      'main',
      { class: 'view-status' },
      h(
        'div',
        { class: 'row', style: 'flex-wrap:nowrap' },
        ava(o),
        h(
          'div',
          { style: 'flex:1' },
          h('b', null, o.username),
          h('div', { class: 'hint' }, tanggal(x.created_at) + ', ' + jam(x.created_at)),
        ),
        h('button', { class: 'iconbtn', 'aria-label': 'Tutup', onclick: () => ke('teman') }, icon('x')),
      ),
      h(
        'div',
        { class: 'mid' },
        aman(x.foto) ? h('img', { src: x.foto, alt: 'Foto status' }) : null,
        h('p', null, x.teks || ''),
      ),
      saya
        ? [penonton, tombol('Hapus status', hapus)]
        : formBalas(id, x),
      !saya && bisaAtur(id) ? tombol('Hapus status (admin)', hapus) : null,
    ),
  );
  gambar();
  saatData = (j) => j === 'status' && gambar();
}

/* ---------- profil ---------- */
const bannerku = (o) => o.banner || (o.id === S.uid ? simpanan.ambil('kvp-' + o.username, {}).banner : '') || '';
const kepalaProfil = (o) => {
  const b = bannerku(o);
  return [
    h('div', { class: 'banner' }, aman(b) || b.startsWith('data:image/') ? h('img', { src: b, alt: '' }) : null),
    h(
      'div',
      { class: 'profile over pad' },
      ava(o, 'big' + (S.online.has(o.id) ? ' online' : '')),
      h('h1', null, o.username),
      h('p', null, lencana(o.id), S.ban.has(o.id) ? h('span', { class: 'hint' }, ' Diblokir') : null),
    ),
  ];
};
const tentang = (o) =>
  h('div', { class: 'box' }, h('h3', null, 'Tentang'), h('p', { class: 'about' }, o.bio || 'Belum ada keterangan.'));

function hProfil(v) {
  if (!S.uid) {
    mintaMasuk(v, 'Masuk untuk melihat profil kamu.');
    v.append(bawahNav('profil'));
    return;
  }
  const gambar = () => {
    v.replaceChildren(
      atas({ kembali: 'beranda', judul: 'Profil', aksi: [] }),
      h(
        'main',
        { class: 'page', style: 'padding-top:var(--top)' },
        kepalaProfil(S.me),
        h(
          'div',
          { class: 'stats' },
          [
            ['teman', idTeman().length, 'Teman'],
            ['pustaka', pustaka().simpan.length, 'Tersimpan'],
            ['pustaka', pustaka().dibaca.length, 'Bab dibaca'],
          ].map(([ke2, n, l]) => h('a', { href: '#' + ke2 }, h('b', null, n), h('small', null, l))),
        ),
        tentang(S.me),
        h(
          'div',
          { class: 'pad stack' },
          h('a', { class: 'btn red', href: '#ubah', id: 'ubah-profil' }, 'Ubah profil'),
          tombol(`Pengguna diblokir (${S.blokir.size})`, daftarBlokir),
          staf() ? h('a', { class: 'btn', href: '#admin' }, 'Panel admin') : null,
          tombol(
            'Keluar',
            async () => {
              hasil(await sb.auth.signOut());
              ke('beranda');
            },
            'keluar',
          ),
        ),
      ),
      bawahNav('profil'),
    );
  };
  gambar();
  saatData = (j) => ['orang', 'peran', 'teman'].includes(j) && gambar();
}

function hUbah(v) {
  if (!S.uid) return mintaMasuk(v, 'Masuk dulu ya.');
  const nama = h('input', { class: 'input', id: 'nm', maxlength: '20', value: S.me.username });
  const bio = h('textarea', { class: 'input', id: 'bio', rows: '4', maxlength: '200' });
  bio.value = S.me.bio || '';
  const foto = h('input', { class: 'input', id: 'f-foto', type: 'file', accept: 'image/*' });
  const banner = h('input', { class: 'input', id: 'f-banner', type: 'file', accept: 'image/*' });
  const pratinjau = h('div', { style: 'text-align:center;margin-bottom:12px' }, ava(S.me, 'big'));
  foto.onchange = () => {
    if (foto.files[0])
      pratinjau.replaceChildren(
        h('span', { class: 'ava big' }, h('img', { src: URL.createObjectURL(foto.files[0]), alt: 'Foto baru' })),
      );
  };
  v.append(
    atas({ kembali: 'profil', judul: 'Ubah profil', aksi: [] }),
    h(
      'main',
      { class: 'page below-top' },
      h(
        'div',
        { class: 'pad' },
        pratinjau,
        kolom('Foto profil', foto),
        kolom('Foto sampul', banner),
        kolom('Nama pengguna', nama),
        kolom('Tentang saya', bio),
        tombol(
          'Simpan',
          async () => {
            const username = nama.value.trim();
            if (!/^\w{3,20}$/.test(username)) throw new Error('Nama: 3-20 huruf, angka, atau _ (tanpa spasi).');
            const ubah = { username, bio: bio.value.trim() };
            if (foto.files[0]) ubah.foto = await unggah(await kecilkan(foto.files[0], 512));
            let sampulBaru = null;
            if (banner.files[0]) {
              const kecil = await kecilkan(banner.files[0], 1000);
              if ('banner' in S.me) ubah.banner = await unggah(kecil);
              else
                sampulBaru = await new Promise((ok) => {
                  const r = new FileReader();
                  r.onload = () => ok(r.result);
                  r.readAsDataURL(kecil);
                });
            }
            const d = hasil(await sb.from('profiles').update(ubah).eq('id', S.uid).select());
            if (!d.length) throw new Error('Database belum mengizinkan mengubah profil.');
            /* sampul tanpa kolom database disimpan di HP ini */
            const lama = simpanan.ambil('kvp-' + S.me.username, {});
            simpanan.taruh('kvp-' + username, { ...lama, ...(sampulBaru ? { banner: sampulBaru } : {}) });
            S.me = d[0];
            S.orang.set(S.uid, d[0]);
            toast('Profil disimpan.');
            ke('profil');
          },
          'red wide',
        ),
      ),
    ),
  );
}

async function hOrang(v, id) {
  if (!S.uid) return mintaMasuk(v, 'Masuk untuk melihat profil pengguna.');
  if (id === S.uid) return ke('profil');
  const o = hasil(await sb.from('profiles').select('*').eq('id', id).maybeSingle());
  if (!o) return hHilang(v);
  S.orang.set(o.id, o);
  const gambar = () => {
    const x = pengguna(id);
    const aksi = idTeman().includes(id)
      ? [
          tombol('Hapus teman', async () => {
            if (await yakin(`Hapus ${x.username} dari teman?`, 'Hapus')) await hapusTeman(id);
          }),
        ]
      : permintaan().includes(id)
        ? [tombol('Terima pertemanan', () => terimaTeman(id), 'red'), tombol('Tolak', () => hapusTeman(id))]
        : terkirim().includes(id)
          ? [tombol('Batalkan permintaan', () => hapusTeman(id))]
          : [tombol('Tambah teman', () => tambahTeman(id))];
    const kelola = bisaAtur(id)
      ? h(
          'div',
          { class: 'box stack' },
          h('h3', null, 'Kelola pengguna'),
          tombol(S.ban.has(id) ? 'Cabut blokir Kurovia' : 'Blokir dari Kurovia', () => aturBlokir(id)),
          tombol('Hapus semua chat globalnya', async () => {
            if (await yakin('Hapus semua chat global pengguna ini?', 'Hapus')) {
              hasil(await sb.from('messages').delete().eq('sender', id).is('receiver', null));
              await muatChat();
              toast('Berhasil.');
            }
          }),
          peranku() === 'owner'
            ? tombol(S.peran.get(id) ? 'Cabut admin' : 'Jadikan admin', async () => {
                hasil(
                  await (S.peran.get(id)
                    ? sb.from('roles').delete().eq('user_id', id)
                    : sb.from('roles').insert({ user_id: id, role: 'admin' })),
                );
                await muatPeran();
                toast('Berhasil.');
                kabar('peran');
              })
            : null,
        )
      : null;
    v.replaceChildren(
      atas({ kembali: 'teman', judul: x.username, aksi: [] }),
      h(
        'main',
        { class: 'page', style: 'padding-top:var(--top)' },
        kepalaProfil(x),
        h('div', { class: 'row pad', style: 'justify-content:center;margin:14px 0' }, S.blokir.has(id)
          ? tombol('Buka blokir', () => aturBlokirku(id), 'red')
          : [h('a', { class: 'btn red', href: '#dm-' + id }, 'Kirim pesan'), aksi, tombol('Blokir', () => aturBlokirku(id))]),
        tentang(x),
        kelola,
      ),
    );
  };
  gambar();
  saatData = (j) => ['teman', 'peran', 'orang'].includes(j) && gambar();
}
