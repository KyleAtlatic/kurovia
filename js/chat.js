/* =====================================================================
   CHAT: global & pribadi - foto, video, pesan suara, stiker, balas
   ===================================================================== */
const MAKS_FILE = 25 * 1024 * 1024;
const MAKS_VN = 180;
const draf = {};
const antrean = []; /* pesan yang sedang dikirim / gagal */
let noAntre = 0;
let sedangPutar = null;

function pemutarVN(url, detik) {
  const audio = new Audio();
  audio.preload = 'metadata';
  audio.src = url;
  let total = detik || 0;
  const batang = Array.from({ length: 24 }, (_, i) => {
    const b = h('i');
    b.style.height = 5 + ((warna(url + i) * (i + 3)) % 17) + 'px';
    return b;
  });
  const label = h('small', null, total ? durasi(total) : 'VN');
  const main = h('button', { type: 'button', 'aria-label': 'Putar pesan suara' }, icon('play', true));
  const gambar = () => {
    const maju = total ? audio.currentTime / total : 0;
    batang.forEach((b, i) => b.classList.toggle('on', i / batang.length < maju));
    label.textContent = audio.currentTime ? durasi(audio.currentTime) : total ? durasi(total) : 'VN';
  };
  const ikon = () => main.replaceChildren(icon(audio.paused ? 'play' : 'pause', true));
  main.onclick = () => {
    if (!audio.paused) return audio.pause();
    if (sedangPutar && sedangPutar !== audio) sedangPutar.pause();
    sedangPutar = audio;
    audio.play().catch(() => toast('Perangkat ini tidak bisa memutar format suara tersebut.'));
  };
  audio.onloadedmetadata = () => {
    if (!total && Number.isFinite(audio.duration)) {
      total = audio.duration;
      gambar();
    }
  };
  audio.onplay = audio.onpause = ikon;
  audio.ontimeupdate = gambar;
  audio.onended = () => {
    audio.currentTime = 0;
    gambar();
    ikon();
  };
  const jalur = h(
    'div',
    {
      class: 'track',
      onclick: (e) => {
        const r = jalur.getBoundingClientRect();
        if (total)
          try {
            audio.currentTime = ((e.clientX - r.left) / r.width) * total;
          } catch {
            /* belum dimuat */
          }
      },
    },
    batang,
  );
  return h('div', { class: 'voice' }, main, jalur, label);
}

const lihatFoto = (url) => {
  const el = h(
    'div',
    { class: 'lightbox', onclick: () => el.remove() },
    h('img', { src: url, alt: 'Foto ukuran penuh' }),
  );
  document.body.append(el);
};

const isiTeks = (m) => {
  const s = m.receiver && balasanStatus(m.body);
  if (!s) return h('div', { class: 'text' }, m.body);
  return h(
    'div',
    null,
    h(
      'div',
      { class: 'kutip-status' },
      aman(s.foto) ? h('img', { src: s.foto, alt: 'Foto status' }) : null,
      h(
        'div',
        null,
        h('b', null, m.sender === S.uid ? 'Kamu membalas status' : 'Membalas statusmu'),
        h('span', null, s.teks || 'Foto'),
      ),
    ),
    h('div', { class: 'text' }, s.isi),
  );
};

/* ---------- stiker ---------- */
const koleksi = () => simpanan.ambil('kvstiker', []);
const simpanKoleksi = (a) =>
  simpanan.taruh('kvstiker', a.slice(0, 24)) || toast('Penyimpanan penuh, buang stiker lama.');

function panelStiker(kirim) {
  const a = koleksi();
  lembar((tutup) => [
    h('h2', null, 'Stiker'),
    tombol(
      'Buat stiker dari foto',
      () => {
        tutup();
        buatStiker(kirim);
      },
      'red',
    ),
    a.length
      ? h(
          'div',
          { class: 'stickers' },
          a.map((u, i) =>
            h(
              'button',
              {
                onclick: () => {
                  tutup();
                  lembar((t2) => [
                    h('img', { class: 'preview sticker', src: u, alt: 'Stiker' }),
                    tombol(
                      'Kirim stiker',
                      () => {
                        t2();
                        kirim(u);
                      },
                      'red',
                    ),
                    tombol('Buang dari koleksi', () => {
                      const x = koleksi();
                      x.splice(i, 1);
                      simpanKoleksi(x);
                      t2();
                      panelStiker(kirim);
                    }),
                    tombol('Batal', t2),
                  ]);
                },
              },
              h('img', { src: u, alt: 'Stiker ' + (i + 1) }),
            ),
          ),
        )
      : h('p', { class: 'hint' }, 'Belum ada stiker.'),
    tombol('Tutup', tutup),
  ]);
}

function buatStiker(kirim) {
  let foto = null;
  const c = h('canvas', { class: 'stk-canvas', width: 384, height: 384 });
  const teks = h('input', { class: 'input', id: 'stk-text', maxlength: '20', placeholder: 'Teks stiker (opsional)' });
  const bentuk = h(
    'select',
    { class: 'input', id: 'stk-shape' },
    [
      ['60', 'Kotak membulat'],
      ['184', 'Bulat'],
      ['0', 'Kotak'],
    ].map(([v, l]) => h('option', { value: v }, l)),
  );
  const file = h('input', { class: 'input', id: 'stk-file', type: 'file', accept: 'image/*' });
  const gambar = () => {
    const g = c.getContext('2d'),
      t = teks.value.trim();
    g.clearRect(0, 0, 384, 384);
    g.save();
    g.beginPath();
    if (g.roundRect) g.roundRect(8, 8, 368, 368, +bentuk.value);
    else g.rect(8, 8, 368, 368);
    g.fillStyle = '#3a60a0';
    g.fill();
    g.clip();
    if (foto) {
      const z = Math.max(368 / foto.width, 368 / foto.height);
      g.drawImage(foto, 192 - (foto.width * z) / 2, 192 - (foto.height * z) / 2, foto.width * z, foto.height * z);
    }
    g.restore();
    g.lineWidth = 10;
    if (t) {
      g.font = '900 52px Impact,sans-serif';
      g.textAlign = 'center';
      g.lineJoin = 'round';
      g.strokeStyle = '#000';
      const y = foto ? 330 : 210;
      g.strokeText(t, 192, y, 340);
      g.fillStyle = '#fff';
      g.fillText(t, 192, y, 340);
    }
  };
  teks.oninput = bentuk.onchange = gambar;
  file.onchange = () => {
    if (!file.files[0]) return;
    const img = new Image(),
      url = URL.createObjectURL(file.files[0]);
    img.onload = () => {
      foto = img;
      URL.revokeObjectURL(url);
      gambar();
    };
    img.onerror = () => toast('Foto tidak bisa dibaca.');
    img.src = url;
  };
  lembar((tutup) => [
    h('h2', null, 'Buat stiker'),
    c,
    file,
    teks,
    bentuk,
    tombol(
      'Simpan stiker',
      () => {
        if (!foto && !teks.value.trim()) throw new Error('Pilih foto atau tulis teks.');
        simpanKoleksi([c.toDataURL('image/webp', 0.85), ...koleksi()]);
        tutup();
        panelStiker(kirim);
      },
      'red',
    ),
    tombol('Batal', tutup),
  ]);
  gambar();
}

/* ---------- ruang chat: pid = null untuk global ---------- */
function ruangChat(pid) {
  const kunci = pid || 'global';
  const daftar = h('div', { class: 'msgs', 'aria-live': 'polite' });
  const keBawah = h(
    'button',
    { class: 'btn small red to-bottom', hidden: true, onclick: () => bawah() },
    icon('down'),
    'Pesan baru',
  );
  const bungkus = h('div', { class: 'msg-wrap' }, daftar, keBawah);
  const simpul = new Map(),
    pemisah = new Map();
  let aktif = true,
    pertama = true,
    balasKe = null,
    akhirSebelum = null;

  const sumber = () => [
    ...(pid ? obrolan(pid) : globalTampil()),
    ...antrean.filter((m) => m.receiver === pid && m.sender === S.uid),
  ];
  const dekatBawah = () => daftar.scrollHeight - daftar.scrollTop - daftar.clientHeight < 120;
  const bawah = () => {
    daftar.scrollTop = daftar.scrollHeight;
    keBawah.hidden = true;
  };
  daftar.onscroll = () => {
    if (dekatBawah()) keBawah.hidden = true;
  };

  const cari = (id) => [...S.global, ...S.dm].find((m) => m.id === id);
  const ringkas = (m) => (m ? `${pengguna(m.sender).username}: ${cuplikan(m)}` : 'Pesan sudah dihapus');

  const isi = (m) => {
    if (!['img', 'video', 'vn', 'stiker'].includes(m.kind)) return isiTeks(m);
    if (!m.lokal && !aman(m.body) && !(m.kind === 'stiker' && m.body.startsWith('data:image/')))
      return h('div', { class: 'hint' }, 'Media tidak tersedia');
    const [url, d] = m.body.split('#d=');
    const tempel = () => {
      if (pertama || dekatBawah()) bawah();
    };
    if (m.kind === 'img')
      return h('img', { class: 'photo', src: url, alt: 'Foto', onload: tempel, onclick: () => lihatFoto(url) });
    if (m.kind === 'stiker') return h('img', { class: 'sticker', src: url, alt: 'Stiker', onload: tempel });
    if (m.kind === 'video')
      return h('video', { src: url, controls: true, playsinline: true, preload: 'metadata', onloadedmetadata: tempel });
    return pemutarVN(url, Number(d) || 0);
  };

  const hapus = async (m) => {
    if (!(await yakin('Hapus pesan ini?', 'Hapus'))) return;
    await jalankan(null, async () => {
      const d = hasil(await sb.from('messages').delete().eq('id', m.id).select('id'));
      if (!d.length) throw new Error('Database belum mengizinkan menghapus pesan ini.');
      buangPesan(m.id);
    });
  };

  const menu = (m) => {
    if (m.lokal) {
      if (!m.gagal) return;
      return lembar((tutup) => [
        h('h2', null, 'Pesan belum terkirim'),
        tombol(
          'Kirim ulang',
          () => {
            tutup();
            m.ulang();
          },
          'red',
        ),
        tombol('Buang', () => {
          tutup();
          antrean.splice(antrean.indexOf(m), 1);
          gambar();
        }),
      ]);
    }
    const saya = m.sender === S.uid;
    lembar((tutup) => {
      const item = (label, fn) =>
        tombol(
          label,
          () => {
            tutup();
            return fn();
          },
          'item',
        );
      return [
        h('h2', null, saya ? 'Pesan kamu' : pengguna(m.sender).username),
        item('Balas', () => {
          aturBalas(m);
          input.focus();
        }),
        !['img', 'video', 'vn', 'stiker'].includes(m.kind)
          ? item('Salin teks', () =>
              navigator.clipboard.writeText(balasanStatus(m.body)?.isi ?? m.body).then(
                () => toast('Disalin.'),
                () => toast('Tidak bisa menyalin.'),
              ),
            )
          : null,
        m.kind === 'stiker'
          ? item('Simpan stiker', () => {
              simpanKoleksi([m.body, ...koleksi().filter((u) => u !== m.body)]);
              toast('Stiker disimpan.');
            })
          : null,
        !saya && !pid
          ? item('Chat pribadi', () => {
              location.hash = 'dm-' + m.sender;
            })
          : null,
        !saya
          ? item('Lihat profil', () => {
              location.hash = 'orang-' + m.sender;
            })
          : null,
        !saya ? item(S.blokir.has(m.sender) ? 'Buka blokir' : 'Blokir', () => aturBlokirku(m.sender)) : null,
        saya || (!pid && bisaAtur(m.sender)) ? item('Hapus pesan', () => hapus(m)) : null,
        !pid && bisaAtur(m.sender)
          ? item(S.ban.has(m.sender) ? 'Cabut blokir Kurovia' : 'Blokir dari Kurovia', () => aturBlokir(m.sender))
          : null,
        tombol('Tutup', tutup),
      ];
    });
  };

  const buatSimpul = (m) => {
    const saya = m.sender === S.uid;
    const foto = h('a', { href: saya ? '#profil' : '#orang-' + m.sender });
    const nama = !saya && !pid ? h('a', { class: 'name', href: '#orang-' + m.sender }) : null;
    const waktu = h('time', { datetime: m.created_at });
    const kutip = m.reply_to
      ? h(
          'button',
          {
            class: 'quote',
            onclick: () => {
              const t = simpul.get(m.reply_to)?.el;
              if (!t) return toast('Pesan asli sudah tidak ada di layar.');
              t.scrollIntoView({ block: 'center', behavior: 'smooth' });
              t.classList.add('flash');
              setTimeout(() => t.classList.remove('flash'), 1200);
            },
          },
          ringkas(cari(m.reply_to)),
        )
      : null;
    const kotak = h(
      'div',
      {
        class: 'bubble',
        tabindex: '0',
        onclick: (e) => !e.target.closest('a,button,video,.photo,.voice') && menu(m),
        oncontextmenu: (e) => {
          e.preventDefault();
          menu(m);
        },
        onkeydown: (e) => e.key === 'Enter' && e.target === kotak && menu(m),
      },
      nama,
      kutip,
      isi(m),
      waktu,
    );
    const el = h('div', { class: 'msg' + (saya ? ' mine' : '') + (m.kind === 'stiker' ? ' stk' : '') }, foto, kotak);
    return { el, foto, nama, waktu, tanda: '' };
  };

  function gambar() {
    if (!aktif) return;
    const pesan = sumber();
    const tempel = pertama || dekatBawah();
    let ref = daftar.firstChild;
    const taruh = (el) => {
      if (el === ref) ref = ref.nextSibling;
      else daftar.insertBefore(el, ref);
    };
    let hariLalu = '';
    const ada = new Set();
    for (const m of pesan) {
      const hari = new Date(m.created_at).toDateString();
      if (hari !== hariLalu) {
        hariLalu = hari;
        if (!pemisah.has(hari)) pemisah.set(hari, h('div', { class: 'day' }, tanggal(m.created_at)));
        taruh(pemisah.get(hari));
      }
      let n = simpul.get(m.id);
      if (!n) {
        n = buatSimpul(m);
        simpul.set(m.id, n);
      }
      ada.add(m.id);
      /* foto profil, nama, dan lencana diperbarui bila berubah */
      const o = pengguna(m.sender);
      const tanda = [o.foto, o.username, S.peran.get(m.sender)].join('|');
      if (n.tanda !== tanda) {
        n.tanda = tanda;
        n.foto.replaceChildren(ava(o));
        n.foto.setAttribute('aria-label', 'Profil ' + o.username);
        n.nama?.replaceChildren(o.username, lencana(m.sender) || '');
      }
      n.waktu.textContent = m.lokal ? m.status : jam(m.created_at);
      n.el.classList.toggle('gagal', !!m.gagal);
      taruh(n.el);
    }
    while (ref) {
      const berikut = ref.nextSibling;
      ref.remove();
      ref = berikut;
    }
    for (const id of simpul.keys()) if (!ada.has(id)) simpul.delete(id);
    if (!pesan.length)
      daftar.append(
        h(
          'div',
          { class: 'empty' },
          pid ? 'Belum ada pesan. Sapa duluan!' : 'Chat global masih sepi. Kirim pesan pertama!',
        ),
      );
    const akhir = pesan.at(-1);
    if (akhir && akhir.id !== akhirSebelum) {
      if (tempel || akhir.sender === S.uid) {
        bawah();
        requestAnimationFrame(bawah);
      } else if (akhirSebelum !== null) keBawah.hidden = false;
      akhirSebelum = akhir.id;
    }
    pertama = false;
    if (pid && !document.hidden) tandaiDibaca(pid);
  }

  /* ---------- kirim ---------- */
  function kirim({ kind = '', body = '', blob, detik }) {
    const lokal = blob ? URL.createObjectURL(blob) + (detik ? '#d=' + detik : '') : body;
    const t = {
      id: 't' + ++noAntre,
      lokal: true,
      sender: S.uid,
      receiver: pid,
      kind,
      body: lokal,
      reply_to: balasKe?.id || null,
      created_at: new Date().toISOString(),
    };
    t.ulang = async () => {
      t.gagal = false;
      t.status = 'Mengirim…';
      gambar();
      try {
        let nilai = body;
        if (blob) nilai = await unggah(blob); // messages.body bertipe tautan; fragment #d= melanggar tautan_check.
        const baris = { body: nilai, receiver: pid };
        if (kind) baris.kind = kind;
        if (t.reply_to) baris.reply_to = t.reply_to;
        const data = hasil(await sb.from('messages').insert(baris).select().single());
        antrean.splice(antrean.indexOf(t), 1);
        await terimaPesan(data);
      } catch (e) {
        console.error(e);
        t.gagal = true;
        t.status = 'Gagal, ketuk untuk kirim ulang';
        toast(pid && /aturan database/.test(e.message) ? 'Pesan tidak bisa dikirim ke pengguna ini.' : e.message);
      }
      gambar();
    };
    antrean.push(t);
    aturBalas(null);
    t.ulang();
    bawah();
  }

  const barBalas = h('div', { class: 'reply-bar', hidden: true });
  function aturBalas(m) {
    balasKe = m;
    barBalas.hidden = !m;
    barBalas.replaceChildren(
      ...(m
        ? [
            h('span', null, 'Membalas ' + ringkas(m)),
            h('button', { class: 'iconbtn', 'aria-label': 'Batal balas', onclick: () => aturBalas(null) }, icon('x')),
          ]
        : []),
    );
  }

  const input = h('textarea', {
    class: 'input',
    id: 'chat-input',
    rows: '1',
    maxlength: '1000',
    placeholder: 'Tulis pesan…',
    'aria-label': 'Tulis pesan',
  });
  input.value = draf[kunci] || '';
  const utama = h('button', { class: 'send', type: 'button' });
  const sinkron = () => {
    const mengetik = !!input.value.trim();
    utama.replaceChildren(icon(mengetik ? 'send' : 'mic', mengetik));
    utama.setAttribute('aria-label', mengetik ? 'Kirim pesan' : 'Rekam pesan suara');
    input.style.height = 'auto';
    input.style.height = Math.min(120, input.scrollHeight + 2) + 'px';
  };
  const kirimTeks = () => {
    const body = input.value.trim();
    if (!body) return;
    input.value = '';
    draf[kunci] = '';
    sinkron();
    input.focus();
    kirim({ body });
  };
  input.oninput = () => {
    draf[kunci] = input.value;
    sinkron();
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey && matchMedia('(pointer:fine)').matches) {
      e.preventDefault();
      kirimTeks();
    }
  };

  const file = h('input', { type: 'file', id: 'chat-file', accept: 'image/*,video/*', hidden: true });
  file.onchange = () =>
    jalankan(null, async () => {
      const dipilih = file.files[0];
      file.value = '';
      if (!dipilih) return;
      const kind = dipilih.type.startsWith('video/') ? 'video' : dipilih.type.startsWith('image/') ? 'img' : null;
      if (!kind) throw new Error('Pilih foto atau video.');
      const blob = kind === 'img' ? await kecilkan(dipilih) : dipilih;
      if (blob.size > MAKS_FILE) throw new Error('File terlalu besar. Maksimal 25 MB.');
      const url = URL.createObjectURL(blob);
      lembar(
        (tutup) => [
          h('h2', null, kind === 'img' ? 'Kirim foto' : 'Kirim video'),
          kind === 'img'
            ? h('img', { class: 'preview', src: url, alt: 'Pratinjau' })
            : h('video', { class: 'preview', src: url, controls: true, playsinline: true }),
          h(
            'button',
            {
              class: 'btn red',
              id: 'send-media',
              onclick: () => {
                tutup();
                kirim({ kind, blob });
              },
            },
            'Kirim',
          ),
          tombol('Batal', tutup),
        ],
        () => URL.revokeObjectURL(url),
      );
    });

  const kirimStiker = (src) =>
    jalankan(null, async () => {
      if (src.startsWith('data:')) kirim({ kind: 'stiker', blob: await (await fetch(src)).blob() });
      else kirim({ kind: 'stiker', body: src });
    });

  /* ---------- pesan suara ---------- */
  const komposer = h('div', { class: 'composer' });
  let rekaman = null,
    meminta = false;
  const tempelFile = h(
    'button',
    { class: 'iconbtn', type: 'button', 'aria-label': 'Kirim foto atau video', onclick: () => file.click() },
    icon('img'),
  );
  const tombolStiker = h(
    'button',
    { class: 'iconbtn', type: 'button', 'aria-label': 'Stiker', onclick: () => panelStiker(kirimStiker) },
    icon('stiker'),
  );
  const diam = () => {
    komposer.replaceChildren(tempelFile, h('div', { class: 'input-wrap' }, input, tombolStiker), utama, file);
    sinkron();
  };

  async function rekam() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
      return toast('Browser ini belum bisa merekam suara. Coba Chrome terbaru.');
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      return toast('Izinkan akses mikrofon dulu di browser.');
    }
    if (!aktif) return stream.getTracks().forEach((t) => t.stop());
    const tipe = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/webm'].find((t) =>
      MediaRecorder.isTypeSupported(t),
    );
    const rec = new MediaRecorder(stream, tipe ? { mimeType: tipe, audioBitsPerSecond: 48000 } : undefined);
    const potongan = [],
      mulai = Date.now();
    let dikirim = false;
    const label = h('span', null, '0:00');
    const timer = setInterval(() => {
      const s = (Date.now() - mulai) / 1000;
      label.textContent = durasi(s);
      if (s >= MAKS_VN) rekaman?.(true);
    }, 250);
    rec.ondataavailable = (e) => e.data.size && potongan.push(e.data);
    rec.onstop = () => {
      clearInterval(timer);
      stream.getTracks().forEach((t) => t.stop());
      rekaman = null;
      if (!aktif) return;
      diam();
      const detik = Math.round((Date.now() - mulai) / 1000);
      if (!dikirim) return;
      if (detik < 1) return toast('Terlalu pendek.');
      kirim({
        kind: 'vn',
        blob: new Blob(potongan, { type: (rec.mimeType || tipe || 'audio/webm').split(';')[0] }),
        detik,
      });
    };
    rekaman = (simpan) => {
      dikirim = simpan;
      if (rec.state !== 'inactive') rec.stop();
    };
    rec.start();
    komposer.replaceChildren(
      h(
        'button',
        {
          class: 'iconbtn',
          type: 'button',
          id: 'vn-cancel',
          'aria-label': 'Batalkan rekaman',
          onclick: () => rekaman?.(false),
        },
        icon('trash'),
      ),
      h('div', { class: 'rec' }, h('i'), label, h('span', { class: 'hint' }, 'Merekam…')),
      h(
        'button',
        {
          class: 'send',
          type: 'button',
          id: 'vn-send',
          'aria-label': 'Kirim pesan suara',
          onclick: () => rekaman?.(true),
        },
        icon('send', true),
      ),
    );
  }
  utama.onclick = async () => {
    if (input.value.trim()) return kirimTeks();
    if (meminta || rekaman) return;
    meminta = true;
    await rekam();
    meminta = false;
  };

  const kunciKirim = () => {
    if (S.ban.has(S.uid)) return 'Akunmu sedang diblokir admin.';
    if (pid && S.blokir.has(pid)) return 'Kamu memblokir pengguna ini. Buka blokir di profilnya untuk mengirim pesan.';
    return '';
  };
  let alasanSekarang = null;
  const aturKomposer = () => {
    const alasan = kunciKirim();
    if (alasan === alasanSekarang) return;
    alasanSekarang = alasan;
    if (alasan) {
      rekaman?.(false);
      komposer.replaceChildren(h('p', { class: 'hint', style: 'padding:8px 6px' }, alasan));
    } else diam();
  };
  aturKomposer();

  return {
    bagian: [bungkus, barBalas, komposer],
    gambar: () => {
      aturKomposer();
      gambar();
    },
    tutup() {
      aktif = false;
      rekaman?.(false);
      sedangPutar?.pause();
      daftar.querySelectorAll('video').forEach((v) => v.pause());
    },
  };
}
