/* ---------- voice room: audio WebRTC antar-peserta, sinyal lewat Supabase Realtime ---------- */
const ICE = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] },
  // Server TURN (opsional): { urls: 'turn:HOST:3478', username: 'USER', credential: 'SANDI' },
];
const MAKS_ORANG = 8;
let vr = null,
  vrGambar = null,
  vrSibuk = false,
  lobi = null,
  lobiSiap = null,
  lobiUid = '';
// ICE candidate bisa tiba sebelum offer di jaringan lambat; simpan sampai peer siap.
const iceTertunda = new Map();

async function kanalPrivat(nama, opsi = {}) {
  const { data } = await sb.auth.getSession();
  sb.realtime.setAuth(data.session?.access_token);
  return sb.channel(nama, { config: { private: true, ...opsi } });
}
const sambung = (c, saatSiap) =>
  new Promise((ok, no) =>
    c.subscribe((st) => {
      if (st === 'SUBSCRIBED') {
        saatSiap?.();
        ok();
      } else if (st === 'CHANNEL_ERROR' || st === 'TIMED_OUT')
        no(
          new Error(
            'Tidak bisa tersambung ke room. Mungkin kamu dikeluarkan, atau tambahan-voice.sql belum dijalankan.',
          ),
        );
    }),
  );
const lacak = () => vr && lobi?.track({ room: vr.id, mic: vr.mic, tangan: !!vr.tangan });
const anggota = (id) =>
  Object.entries(lobi?.presenceState() || {})
    .map(([uid, m]) => ({ id: uid, ...m.at(-1) }))
    .filter((a) => a.room === id);
function tutupLobi() {
  if (lobi) sb.removeChannel(lobi);
  lobi = lobiSiap = null;
}
function bukaLobi() {
  return (lobiSiap ||= (async () => {
    lobiUid = S.uid;
    lobi = await kanalPrivat('vr-lobi', { presence: { key: S.uid } });
    lobi
      .on('presence', { event: 'sync' }, async () => {
        await perlu(Object.keys(lobi?.presenceState() || {}));
        bunyiHadir();
        vrGambar?.();
      })
      .on('presence', { event: 'leave' }, ({ key }) =>
        setTimeout(() => {
          if (vr && !anggota(vr.id).some((a) => a.id === key)) putus(key);
        }, 4000),
      );
    await sambung(lobi, lacak);
  })().catch((e) => {
    tutupLobi();
    throw e;
  }));
}

function nada(a, b) {
  if (!vr || vr.tuli) return;
  const o = vr.ctx.createOscillator(), g = vr.ctx.createGain(), t = vr.ctx.currentTime;
  o.frequency.setValueAtTime(a, t);
  o.frequency.setValueAtTime(b, t + 0.09);
  g.gain.setValueAtTime(0.07, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.25);
  o.connect(g).connect(vr.ctx.destination);
  o.start(t);
  o.stop(t + 0.25);
}
/* bunyi kecil saat ada yang masuk atau keluar */
function bunyiHadir() {
  if (!vr) return;
  const kini = anggota(vr.id).map((a) => a.id);
  if (vr.hadir) {
    const baru = kini.filter((i) => i !== S.uid && !vr.hadir.includes(i));
    baru.forEach((i) => tambahPesan(i));
    if (baru.length) nada(660, 880);
    else if (vr.hadir.some((i) => !kini.includes(i))) nada(520, 390);
  }
  vr.hadir = kini;
}
function aturTangan() {
  if (!vr) return;
  vr.tangan = !vr.tangan;
  lacak();
  vrGambar?.();
}
async function bagikanRoom(room) {
  const url = location.href.split('#')[0] + '#ruang-' + room.id;
  if (navigator.share) return navigator.share({ title: room.nama, url }).catch(() => {});
  await navigator.clipboard.writeText(url);
  toast('Link room disalin.');
}

let vrChat = null,
  pesanTerakhir = 0;
/* chat room hanya lewat broadcast: tidak disimpan di database */
function tambahPesan(id, teks) {
  if (!vr || S.blokir.has(id)) return;
  (vr.chat ||= []).push({ id, teks });
  if (vr.chat.length > 60) vr.chat.shift();
  vrChat?.();
}
async function kirimPesan(input) {
  const teks = input.value.trim().slice(0, 200);
  if (!teks || !vr || Date.now() - pesanTerakhir < 500) return;
  pesanTerakhir = Date.now();
  input.value = '';
  tambahPesan(S.uid, teks);
  await kirimSinyal('pesan', { teks });
}

const kirimSinyal = (event, data = {}) =>
  vr?.kanal?.send({ type: 'broadcast', event, payload: { ...data, dari: S.uid } });
function pantau(id, stream) {
  const an = vr.ctx.createAnalyser();
  an.fftSize = 512;
  vr.ctx.createMediaStreamSource(stream).connect(an);
  vr.level.set(id, an);
}
function putus(id) {
  const p = vr?.peer.get(id);
  if (!p) return;
  p.pc.close();
  p.audio.srcObject = null;
  vr.peer.delete(id);
  vr.level.delete(id);
  iceTertunda.delete(id);
}
function buatPeer(id) {
  const kandidatAwal = iceTertunda.get(id) || [];
  putus(id);
  const pc = new RTCPeerConnection({ iceServers: ICE });
  const p = { pc, audio: new Audio(), antre: kandidatAwal };
  iceTertunda.delete(id);
  p.audio.autoplay = true;
  p.audio.muted = !!vr?.tuli;
  pc.onicecandidate = (e) => e.candidate && kirimSinyal('ice', { ke: id, c: e.candidate.toJSON() });
  pc.ontrack = (e) => {
    const s = e.streams[0] || new MediaStream([e.track]);
    p.audio.srcObject = s;
    p.audio.play().catch(() => {
      toast('Ketuk layar untuk mengaktifkan suara.');
      addEventListener('click', () => p.audio.play(), { once: true });
    });
    if (vr) pantau(id, s);
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === 'failed')
      toast(`Suara ${pengguna(id).username} gagal tersambung. Jaringan mungkin memerlukan server TURN.`);
    if (pc.connectionState === 'connected') iceTertunda.delete(id);
  };
  vr.peer.set(id, p);
  return p;
}
const pasangMic = (pc) => vr.stream?.getTracks().forEach((t) => pc.addTrack(t, vr.stream));
const tuang = async (p) => {
  if (p.pc.remoteDescription) for (const c of p.antre.splice(0)) await p.pc.addIceCandidate(c).catch(console.warn);
};

async function terima(event, d) {
  if (!vr || d.dari === S.uid || (d.ke && d.ke !== S.uid)) return;
  const id = d.dari;
  if (event === 'halo') {
    /* yang sudah di room menawarkan sambungan ke pendatang */
    await perlu([id]);
    const { pc } = buatPeer(id);
    if (vr.stream) pasangMic(pc);
    else pc.addTransceiver('audio', { direction: 'recvonly' });
    await pc.setLocalDescription(await pc.createOffer());
    kirimSinyal('offer', { ke: id, sdp: pc.localDescription });
  } else if (event === 'offer') {
    const p = buatPeer(id);
    await p.pc.setRemoteDescription(d.sdp);
    pasangMic(p.pc);
    await p.pc.setLocalDescription(await p.pc.createAnswer());
    kirimSinyal('answer', { ke: id, sdp: p.pc.localDescription });
    await tuang(p);
  } else if (event === 'answer' || event === 'ice') {
    let p = vr.peer.get(id);
    if (event === 'ice') {
      if (!p) {
        const antre = iceTertunda.get(id) || [];
        antre.push(d.c);
        iceTertunda.set(id, antre);
        return;
      }
      p.antre.push(d.c);
    } else {
      if (!p) return;
      await p.pc.setRemoteDescription(d.sdp);
    }
    await tuang(p);
  } else if (event === 'pesan' && typeof d.teks === 'string') {
    await perlu([id]);
    tambahPesan(id, d.teks.slice(0, 200));
  } else if (event === 'dadah') putus(id);
  else if (event === 'cek') await cekRoom();
  else if (event === 'reaksi' && REAKSI.includes(d.e)) tampilReaksi(id, d.e);
}

async function masukRoom(room) {
  if (vr?.id === room.id || vrSibuk) return;
  vrSibuk = true;
  try {
    if (!window.RTCPeerConnection) throw new Error('Browser ini belum mendukung voice room.');
    await keluarRoom();
    await bukaLobi();
    if (anggota(room.id).length >= MAKS_ORANG) throw new Error('Room penuh.');
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    ctx.resume();
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      toast('Mic tidak diizinkan, kamu masuk sebagai pendengar.');
    }
    vr = { id: room.id, nama: room.nama, uid: S.uid, stream, mic: !!stream, ctx, peer: new Map(), level: new Map(), sejak: Date.now(), tuli: false };
    vr.kanal = await kanalPrivat('vr:' + room.id);
    ['halo', 'offer', 'answer', 'ice', 'dadah', 'cek', 'reaksi', 'pesan'].forEach((ev) =>
      vr.kanal.on('broadcast', { event: ev }, ({ payload }) => terima(ev, payload).catch(console.warn)),
    );
    await sambung(vr.kanal);
    if (stream) pantau(S.uid, stream);
    await lacak();
    kirimSinyal('halo');
  } catch (e) {
    await keluarRoom();
    throw e;
  } finally {
    vrSibuk = false;
    gambarMini();
    vrGambar?.();
  }
}
async function keluarRoom() {
  if (!vr) return;
  kirimSinyal('dadah');
  [...vr.peer.keys()].forEach(putus);
  const r = vr;
  vr = null;
  iceTertunda.clear();
  r.stream?.getTracks().forEach((t) => t.stop());
  r.ctx.close();
  await lobi?.untrack();
  if (r.kanal) await sb.removeChannel(r.kanal);
  gambarMini();
  vrGambar?.();
}
function aturMic() {
  if (!vr) return;
  if (!vr.stream) return toast('Izinkan mic di browser, lalu keluar dan masuk room lagi.');
  vr.mic = !vr.mic;
  vr.stream.getAudioTracks()[0].enabled = vr.mic;
  lacak();
  gambarMini();
  vrGambar?.();
}
/* database yang menentukan, bukan isi sinyal, supaya "keluarkan" tidak bisa dipalsukan */
async function cekRoom() {
  const id = vr.id;
  const ada = hasil(await sb.from('voice_rooms').select('id').eq('id', id).maybeSingle());
  const kicks = hasil(
    await sb
      .from('voice_kicks')
      .select('user_id')
      .eq('room_id', id)
      .gt('created_at', new Date(Date.now() - 36e5).toISOString()),
  );
  if (vr?.id !== id) return;
  if (!ada || kicks.some((k) => k.user_id === S.uid)) {
    await keluarRoom();
    toast(ada ? 'Kamu dikeluarkan dari room.' : 'Room sudah ditutup.');
  } else kicks.forEach((k) => putus(k.user_id));
}
async function keluarkan(id) {
  if (!(await yakin(`Keluarkan ${pengguna(id).username}?`, 'Keluarkan'))) return;
  hasil(await sb.from('voice_kicks').upsert({ room_id: vr.id, user_id: id, created_at: new Date().toISOString() }));
  putus(id);
  await kirimSinyal('cek');
}
async function tutupRoom() {
  if (!(await yakin('Tutup room ini untuk semua orang?', 'Tutup room'))) return;
  hasil(await sb.from('voice_rooms').delete().eq('id', vr.id));
  await kirimSinyal('cek');
  await keluarRoom();
  ke('suara');
}

/* tombol kecil melayang: tetap ngobrol sambil baca komik */
function gambarMini() {
  document.querySelector('.vr-mini')?.remove();
  if (!vr || location.hash === '#ruang-' + vr.id) return;
  document.body.append(
    h(
      'div',
      { class: 'vr-mini' },
      h('a', { class: 'iconbtn', href: '#ruang-' + vr.id, 'aria-label': 'Buka room ' + vr.nama }, icon('chat')),
      h(
        'button',
        {
          class: 'iconbtn' + (vr.mic ? '' : ' mati'),
          'aria-label': vr.mic ? 'Matikan mic' : 'Nyalakan mic',
          onclick: aturMic,
        },
        icon('mic'),
      ),
      h('button', { class: 'iconbtn mati', 'aria-label': 'Keluar room', onclick: () => keluarRoom() }, icon('x')),
    ),
  );
}
addEventListener('hashchange', gambarMini);
setInterval(() => {
  if (!vr) return;
  if (S.ban.has(S.uid)) return keluarRoom();
  const bicara = [];
  for (const [id, an] of vr.level) {
    const a = new Uint8Array(an.fftSize);
    an.getByteTimeDomainData(a);
    const rms = Math.sqrt(a.reduce((n, x) => n + (x - 128) ** 2, 0) / a.length);
    const vol = id === S.uid && !vr.mic ? 0 : Math.min(1, rms / 28);
    const el = document.querySelector(`.vr-orang[data-vr="${id}"]`);
    if (!el) continue;
    el.style.setProperty('--vol', vol.toFixed(2));
    el.classList.toggle('bicara', vol > 0.12);
    if (vol > 0.12) bicara.push(id === S.uid ? 'Kamu' : pengguna(id).username);
  }
  const st = document.querySelector('.vr-status');
  if (st) st.textContent = bicara.length ? `${bicara.join(', ')} sedang bicara` : 'Lagi hening';
}, 100);
sb?.auth.onAuthStateChange((_, s) =>
  setTimeout(async () => {
    const id = s?.user?.id || '';
    if (vr && vr.uid !== id) await keluarRoom();
    if (lobi && lobiUid !== id) tutupLobi();
  }, 0),
);

function buatRoom() {
  const nama = h('input', { class: 'input', id: 'vr-nama', maxlength: '30', placeholder: 'Nama room' });
  lembar((tutup) => [
    h('h2', null, 'Buat room'),
    nama,
    tombol(
      'Buat',
      async () => {
        if (!nama.value.trim()) throw new Error('Isi nama room.');
        const { data, error } = await sb.from('voice_rooms').insert({ nama: nama.value.trim() }).select().single();
        if (error)
          throw error.code === '23505' ? new Error('Kamu sudah punya room. Tutup dulu yang lama.') : galat(error);
        tutup();
        ke('ruang-' + data.id);
      },
      'red',
    ),
    tombol('Batal', tutup),
  ]);
}
/* ---------- reaksi & speaker ---------- */
Object.assign(IKON, {
  senyum: 'M12 21a9 9 0 100-18 9 9 0 000 18zM8 14c2 2.5 6 2.5 8 0M9 9v.5M15 9v.5',
  tangan: 'M8 13V5a1.5 1.5 0 013 0v6V4a1.5 1.5 0 013 0v7V6a1.5 1.5 0 013 0v9a6 6 0 01-6 6c-3 0-4-2-7-7a1.6 1.6 0 012.7-1.6L8 15',
  micoff: IKON.mic + 'M4 4l16 16',
  vol: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 010 6M19 6a8 8 0 010 12',
  voloff: 'M4 9v6h4l5 4V5L8 9zM17 9l5 6M22 9l-5 6',
});
const REAKSI = ['👏', '😂', '🔥', '❤️', '👍'];
let reaksiTerakhir = 0;
function tampilReaksi(id, e) {
  const el = h('span', { class: 'vr-reaksi' }, e);
  document.querySelector(`.vr-orang[data-vr="${id}"] .vr-ava`)?.append(el);
  setTimeout(() => el.remove(), 1800);
}
function kirimReaksi(e) {
  if (Date.now() - reaksiTerakhir < 700) return;
  reaksiTerakhir = Date.now();
  kirimSinyal('reaksi', { e });
  tampilReaksi(S.uid, e);
}
function aturDengar() {
  if (!vr) return;
  vr.tuli = !vr.tuli;
  vr.peer.forEach((p) => (p.audio.muted = vr.tuli));
  vrGambar?.();
}

/* ---------- halaman ---------- */
async function hSuara(v) {
  if (!S.uid) return mintaMasuk(v, 'Masuk untuk ikut voice room.');
  const daftar = h('div');
  let rooms = [];
  const gambar = () => {
    const urut = [...rooms].sort((a, b) => anggota(b.id).length - anggota(a.id).length);
    daftar.replaceChildren(
      ...(urut.length
        ? urut.map((r) => {
            const isi = anggota(r.id);
            return h(
              'a',
              { class: 'vr-kartu' + (isi.length ? ' live' : ''), href: '#ruang-' + r.id },
              h('div', { class: 'vr-atas' }, h('b', null, r.nama), isi.length ? h('span', { class: 'vr-live' }, 'Live') : null),
              h('small', { class: 'hint' }, 'Host ' + pengguna(r.pembuat).username),
              h(
                'div',
                { class: 'vr-bawah' },
                h('div', { class: 'vr-tumpuk' }, (isi.length ? isi.slice(0, 5) : [{ id: r.pembuat }]).map((a) => ava(pengguna(a.id)))),
                h('span', null, isi.length ? `${isi.length}/${MAKS_ORANG} orang` : 'Kosong'),
              ),
            );
          })
        : [kosong('Belum ada room. Buat yang pertama.')]),
    );
  };
  v.append(
    h(
      'main',
      { class: 'page' },
      h(
        'header',
        { class: 'chat-head' },
        h('div', { class: 'who' }, h('b', null, 'Voice room'), h('small', null, 'Ngobrol bareng sambil baca komik')),
      ),
      h('div', { style: 'margin-top:8px' }, tabChat('suara')),
      h('div', { class: 'pad', style: 'margin:14px 0' }, tombol('Buat room', buatRoom, 'red wide')),
      daftar,
    ),
  );
  vrGambar = gambar;
  bersihkan.push(() => {
    vrGambar = null;
  });
  rooms = hasil(await sb.from('voice_rooms').select('*').order('created_at', { ascending: false }));
  await perlu(rooms.map((r) => r.pembuat));
  await bukaLobi();
  gambar();
}

async function hRuang(v, arg) {
  if (!S.uid) return mintaMasuk(v, 'Masuk untuk ikut voice room.');
  const room = hasil(
    await sb
      .from('voice_rooms')
      .select('*')
      .eq('id', Number(arg) || 0)
      .maybeSingle(),
  );
  if (!v.isConnected) return;
  if (!room) return hHilang(v);
  await perlu([room.pembuat]);
  const info = h('div', { class: 'vr-info' });
  const kursi = h('div', { class: 'vr-kursi' });
  const status = h('p', { class: 'vr-status', 'aria-live': 'polite' });
  const log = h('div', { class: 'vr-chat', role: 'log' });
  const isian = h('input', { class: 'input', maxlength: '200', placeholder: 'Tulis pesan…', 'aria-label': 'Tulis pesan', enterkeyhint: 'send' });
  const form = h(
    'form',
    { class: 'vr-tulis', onsubmit: (e) => { e.preventDefault(); jalankan(null, () => kirimPesan(isian)); } },
    isian,
    h('button', { 'aria-label': 'Kirim', onpointerdown: (e) => e.preventDefault() }, icon('send')),
  );
  const tray = h('div'),
    kontrol = h('div');
  const dok = h('div', { class: 'vr-dok' }, tray, form, kontrol);
  const gambarChat = () => {
    const di = vr?.id === room.id;
    const isi = (di && vr.chat) || [];
    log.replaceChildren(
      ...(isi.length
        ? isi.map(({ id, teks }) => {
            const nama = pengguna(id).username;
            return teks
              ? h('p', null, h('b', { style: `color:hsl(${warna(nama)} 80% 75%)` }, id === S.uid ? 'Kamu' : nama), teks)
              : h('p', { class: 'sistem' }, nama + ' bergabung');
          })
        : [h('p', { class: 'sistem' }, di ? 'Belum ada pesan. Sapa yang lain.' : 'Gabung dulu untuk ikut chat.')]),
    );
    log.scrollTop = log.scrollHeight;
  };
  const lama = h('span');
  const kelola = room.pembuat === S.uid || staf();
  const tik = () => {
    lama.textContent = vr?.id === room.id ? durasi((Date.now() - vr.sejak) / 1000) : 'Belum gabung';
  };
  const tombolDok = (label, ikon, fn, kelas) =>
    h('button', { type: 'button', class: kelas, onclick: () => jalankan(null, fn) }, h('span', null, icon(ikon)), label);
  const gambar = () => {
    const di = vr?.id === room.id;
    const isi = anggota(room.id);
    tik();
    info.replaceChildren(
      h('span', null, `${isi.length}/${MAKS_ORANG} orang`),
      lama,
      ...(di && kelola ? [h('button', { type: 'button', onclick: () => jalankan(null, tutupRoom) }, 'Tutup room')] : []),
      h('button', { type: 'button', onclick: () => jalankan(null, () => bagikanRoom(room)) }, 'Bagikan'),
    );
    if (!di) status.textContent = isi.length ? 'Gabung untuk mendengar obrolan' : 'Belum ada yang di room';
    const orang = (a) => {
      const o = pengguna(a.id);
      return h(
        'button',
        {
          class: 'vr-orang' + (a.mic ? '' : ' bisu'),
          type: 'button',
          'data-vr': a.id,
          style: `--h:${warna(o.username)}`,
          onclick: () =>
            di && kelola && a.id !== S.uid && !S.peran.get(a.id)
              ? jalankan(null, () => keluarkan(a.id))
              : ke('orang-' + a.id),
        },
        a.id === room.pembuat ? h('span', { class: 'vr-host' }, 'Host') : null,
        a.tangan ? h('span', { class: 'vr-angkat', title: 'Angkat tangan' }, '✋') : null,
        h('span', { class: 'vr-ava' }, ava(o, 'big'), h('span', { class: 'vr-mic' }, icon(a.mic ? 'mic' : 'micoff'))),
        h('b', null, o.username),
        h('span', { class: 'vr-eq', 'aria-hidden': 'true' }, [0.5, 0.8, 1, 0.7, 0.45].map((k) => h('i', { style: `--k:${k}` }))),
      );
    };
    const urut = [...isi].sort((a, b) => (b.id === room.pembuat) - (a.id === room.pembuat));
    kursi.replaceChildren(
      ...Array.from({ length: Math.max(MAKS_ORANG, urut.length) }, (_, n) =>
        urut[n]
          ? orang(urut[n])
          : h(
              'button',
              { class: 'vr-orang vr-kosong', type: 'button', onclick: () => !di && jalankan(null, () => masukRoom(room)) },
              icon('plus'),
              h('small', null, di ? 'Kursi kosong' : 'Duduk di sini'),
            ),
      ),
    );
    if (form.hidden === di) gambarChat();
    form.hidden = !di;
    const buka = () => {
      vr.buka = !vr.buka;
      gambar();
    };
    tray.replaceChildren(
      ...(di && vr.buka
        ? [h('div', { class: 'vr-emoji' }, REAKSI.map((e) => h('button', { type: 'button', 'aria-label': 'Reaksi ' + e, onclick: () => kirimReaksi(e) }, e)))]
        : []),
    );
    kontrol.replaceChildren(
      di
        ? h(
              'div',
              { class: 'vr-tombol' },
              tombolDok('Reaksi', 'senyum', buka, vr.buka ? 'nyala' : ''),
              tombolDok('Tangan', 'tangan', aturTangan, vr.tangan ? 'nyala' : ''),
              tombolDok(vr.mic ? 'Mic nyala' : 'Mic mati', vr.mic ? 'mic' : 'micoff', aturMic, vr.mic ? 'utama nyala' : 'utama'),
              tombolDok('Speaker', vr.tuli ? 'voloff' : 'vol', aturDengar, vr.tuli ? 'merah' : ''),
              tombolDok('Keluar', 'x', keluarRoom, 'merah'),
            )
        : tombol(isi.length >= MAKS_ORANG ? 'Room penuh' : 'Gabung ngobrol', () => masukRoom(room), 'red wide'),
    );
  };
  v.append(
    atas({ kembali: 'suara', judul: room.nama, polos: true, aksi: [] }),
    h('main', { class: 'page vr-ruang' }, info, status, kursi, log),
    dok,
  );
  vrGambar = gambar;
  vrChat = gambarChat;
  gambarChat();
  const detak = setInterval(tik, 1000);
  bersihkan.push(() => {
    vrGambar = vrChat = null;
    clearInterval(detak);
  });
  gambarMini();
  gambar();
  await bukaLobi();
  gambar();
}
