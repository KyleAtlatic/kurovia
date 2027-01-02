/* =====================================================================
   DATA
   ===================================================================== */
const sb = window.supabase?.createClient(SB_URL, SB_KEY);
const S = {
  uid: '',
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
  online: new Set(),
  komik: null,
  komikAda: true,
  hidup: false,
};
let baca = {};
let saatData = null;

const pengguna = (id) => S.orang.get(id) || { id, username: 'pengguna', foto: '', bio: '' };
const peranku = () => S.peran.get(S.uid);
const staf = () => !!peranku();
const bisaAtur = (id) =>
  id !== S.uid &&
  ((peranku() === 'owner' && S.peran.get(id) !== 'owner') || (peranku() === 'admin' && !S.peran.get(id)));
const lencana = (id) =>
  S.peran.get(id)
    ? h('span', { class: 'peran ' + S.peran.get(id) }, S.peran.get(id) === 'owner' ? 'Owner' : 'Admin')
    : null;

/* Satu-satunya tempat foto profil digambar: dipakai chat, daftar teman, dan profil */
const ava = (o, kelas = '') => {
  const nama = o?.username || '?';
  const el = h('span', { class: ['ava', kelas, S.peran.get(o?.id) ? 'r-' + S.peran.get(o.id) : ''].join(' ').trim() });
  const huruf = () => {
    el.textContent = nama[0].toUpperCase();
    el.style.background = `hsl(${205 + (warna(nama) % 65)} 45% 42%)`;
  };
  if (aman(o?.foto)) {
    const img = h('img', {
      src: o.foto,
      alt: '',
      onerror: () => {
        img.remove();
        huruf();
      },
    });
    el.append(img);
  } else huruf();
  return el;
};

const galat = (e) => {
  const m = e?.message || String(e);
  if (/row-level security|permission denied/i.test(m))
    return new Error(S.ban.has(S.uid) ? 'Akunmu sedang diblokir admin.' : 'Tidak diizinkan oleh aturan database.');
  if (/Invalid login/i.test(m)) return new Error('Email atau kata sandi salah.');
  if (/already registered/i.test(m)) return new Error('Email ini sudah terdaftar.');
  if (/Database error saving new user|duplicate key.*username/i.test(m))
    return new Error('Nama pengguna sudah dipakai.');
  if (/exceeded the maximum|too large/i.test(m)) return new Error('File terlalu besar.');
  if (/Failed to fetch|NetworkError/i.test(m)) return new Error('Koneksi bermasalah. Cek internet kamu.');
  return new Error(m);
};
const hasil = ({ data, error }) => {
  if (error) throw galat(error);
  return data;
};

async function perlu(ids) {
  const kurang = [...new Set(ids)].filter((i) => i && !S.orang.has(i));
  for (let i = 0; i < kurang.length; i += 100) {
    hasil(
      await sb
        .from('profiles')
        .select('*')
        .in('id', kurang.slice(i, i + 100)),
    ).forEach((p) => S.orang.set(p.id, p));
  }
}
/* ambil ulang profil (agar foto/nama baru teman ikut berubah) */
let terakhirOrang = 0;
async function segarkanOrang() {
  if (!S.uid || Date.now() - terakhirOrang < 20000) return;
  terakhirOrang = Date.now();
  const ids = [...S.orang.keys()];
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await sb
      .from('profiles')
      .select('*')
      .in('id', ids.slice(i, i + 100));
    data?.forEach((p) => S.orang.set(p.id, p));
  }
  S.me = S.orang.get(S.uid) || S.me;
  kabar('orang');
}

/* chat global dan pribadi diambil terpisah supaya riwayat teman tidak tergusur chat global */
async function muatChat() {
  const uid = S.uid;
  const [g, d] = await Promise.all([
    sb.from('messages').select('*').is('receiver', null).order('id', { ascending: false }).limit(100).then(hasil),
    sb
      .from('messages')
      .select('*')
      .or(`sender.eq.${uid},receiver.eq.${uid}`)
      .not('receiver', 'is', null)
      .order('id', { ascending: false })
      .limit(800)
      .then(hasil),
  ]);
  await perlu([...g, ...d].flatMap((m) => [m.sender, m.receiver]));
  if (uid !== S.uid) return;
  S.global = g.reverse();
  S.dm = d.reverse();
}
async function muatTeman() {
  const uid = S.uid;
  const d = hasil(await sb.from('friends').select('*').or(`requester.eq.${uid},addressee.eq.${uid}`));
  await perlu(d.flatMap((f) => [f.requester, f.addressee]));
  if (uid === S.uid) S.teman = d;
}
async function muatPeran() {
  const [r, b] = await Promise.all([sb.from('roles').select('*'), sb.from('bans').select('*')]);
  S.peran = new Map((r.data || []).map((x) => [x.user_id, x.role]));
  S.ban = new Set((b.data || []).map((x) => x.user_id));
}
/* orang yang kublokir; kalau blokir.sql belum dijalankan, web tetap jalan */
async function muatBlokir() {
  const uid = S.uid;
  const { data, error } = await sb.from('blocks').select('blocked').eq('blocker', uid);
  if (error) return console.warn(error);
  await perlu(data.map((x) => x.blocked));
  if (uid === S.uid) S.blokir = new Set(data.map((x) => x.blocked));
}
const globalTampil = () => S.global.filter((m) => !S.blokir.has(m.sender));
async function muatStatus() {
  const sejak = new Date(Date.now() - 864e5).toISOString();
  const { data } = await sb.from('statuses').select('*').gt('created_at', sejak).order('created_at');
  await perlu((data || []).map((x) => x.user_id));
  S.status = new Map((data || []).map((x) => [x.user_id, x]));
  const v = await sb.from('status_views').select('*').eq('owner', S.uid).order('seen_at', { ascending: false });
  S.dilihat = v.data || [];
  await perlu(S.dilihat.map((x) => x.viewer));
}

const idTeman = () => S.teman.filter((f) => f.accepted).map((f) => (f.requester === S.uid ? f.addressee : f.requester));
/* teman ditambah siapa pun yang pernah chat pribadi denganku */
const idObrolan = () => [
  ...new Set([...idTeman(), ...S.dm.map((m) => (m.sender === S.uid ? m.receiver : m.sender))]),
];
const permintaan = () => S.teman.filter((f) => !f.accepted && f.addressee === S.uid).map((f) => f.requester).filter((id) => !S.blokir.has(id));
const terkirim = () => S.teman.filter((f) => !f.accepted && f.requester === S.uid).map((f) => f.addressee);
const obrolan = (pid) =>
  S.dm.filter((m) => (m.sender === pid && m.receiver === S.uid) || (m.sender === S.uid && m.receiver === pid));
const belumDibaca = (pid) =>
  S.blokir.has(pid) ? 0 : S.dm.filter((m) => m.sender === pid && m.receiver === S.uid && m.id > (baca[pid] || 0)).length;
const tandaiDibaca = (pid) => {
  const akhir = S.dm.filter((m) => m.sender === pid && m.receiver === S.uid).at(-1);
  if (!akhir || akhir.id <= (baca[pid] || 0)) return;
  baca[pid] = akhir.id;
  simpanan.taruh('kv-baca-' + S.uid, baca);
  perbaruiTitik();
};
/* teman diurutkan: chat terbaru paling atas */
const percakapan = () =>
  idObrolan()
    .map((id) => ({ o: pengguna(id), akhir: obrolan(id).at(-1), n: belumDibaca(id) }))
    .sort((a, b) => (b.akhir?.id || 0) - (a.akhir?.id || 0) || a.o.username.localeCompare(b.o.username));
/* balasan status disimpan di body: kutipan, tautan foto (boleh kosong), lalu isi balasan */
const balasanStatus = (body) => {
  const m = /^↪ Status: (.*)\n(.*)\n([\s\S]*)$/.exec(body || '');
  return m && { teks: m[1], foto: m[2], isi: m[3] };
};
const cuplikan = (m) =>
  m ? { img: '📷 Foto', video: '🎬 Video', vn: '🎤 Pesan suara', stiker: '🌟 Stiker' }[m.kind] || (balasanStatus(m.body) ? '↪ ' + balasanStatus(m.body).isi : m.body) : '';

const titik = h('span', { class: 'dot', hidden: true });
function perbaruiTitik() {
  const n = S.uid ? idObrolan().reduce((a, id) => a + belumDibaca(id), 0) + permintaan().length : 0;
  titik.textContent = n > 99 ? '99+' : n;
  titik.hidden = !n;
}
function kabar(jenis) {
  perbaruiTitik();
  saatData?.(jenis);
}

async function terimaPesan(m) {
  if (m.receiver && m.sender !== S.uid && m.receiver !== S.uid) return;
  await perlu([m.sender, m.receiver]);
  const daftar = m.receiver ? S.dm : S.global;
  if (daftar.some((x) => x.id === m.id)) return;
  daftar.push(m);
  daftar.sort((a, b) => a.id - b.id);
  kabar('pesan');
}
function buangPesan(id) {
  S.global = S.global.filter((m) => m.id !== id);
  S.dm = S.dm.filter((m) => m.id !== id);
  kabar('pesan');
}

let saluran = [];
function dengarkan() {
  saluran.forEach((c) => sb.removeChannel(c));
  saluran = [];
  S.hidup = false;
  S.online = new Set();
  if (!S.uid) return;
  const ubah = (table, event, fn) => ['postgres_changes', { event, schema: 'public', table }, fn];
  const utama = sb.channel('kurovia', { config: { presence: { key: S.uid } } });
  utama
    .on(...ubah('messages', 'INSERT', (p) => terimaPesan(p.new)))
    .on(...ubah('messages', 'DELETE', (p) => buangPesan(p.old.id)))
    .on(...ubah('friends', '*', () => muatTeman().then(() => kabar('teman'))))
    .on(...ubah('statuses', '*', () => muatStatus().then(() => kabar('status'))))
    .on('presence', { event: 'sync' }, () => {
      S.online = new Set(Object.keys(utama.presenceState()));
      kabar('online');
    })
    .subscribe((st) => {
      S.hidup = st === 'SUBSCRIBED';
      if (S.hidup) utama.track({ sejak: Date.now() });
    });
  const peran = () => muatPeran().then(() => kabar('peran'));
  saluran = [
    utama,
    sb
      .channel('peran')
      .on(...ubah('roles', '*', peran))
      .on(...ubah('bans', '*', peran))
      .subscribe(),
    sb
      .channel('lihat-sw')
      .on(
        ...ubah('status_views', 'INSERT', (p) => {
          if (p.new.owner === S.uid) muatStatus().then(() => kabar('status'));
        }),
      )
      .subscribe(),
  ];
}
/* cadangan: bila realtime putus, ambil pesan berkala */
let terakhirAmbil = Date.now();
setInterval(async () => {
  if (!S.uid || !S.siap || document.hidden || Date.now() - terakhirAmbil < (S.hidup ? 30000 : 4000)) return;
  terakhirAmbil = Date.now();
  try {
    await Promise.all([muatChat(), muatTeman()]);
    kabar('pesan');
    kabar('teman');
  } catch (e) {
    console.warn(e);
  }
}, 1000);

async function unggah(blob) {
  const tipe = (blob.type || '').split(';')[0] || 'application/octet-stream';
  const path = `${S.uid}/${crypto.randomUUID()}.${tipe.split('/')[1].replace(/[^a-z0-9]/g, '') || 'bin'}`;
  hasil(await sb.storage.from('media').upload(path, blob, { contentType: tipe }));
  return sb.storage.from('media').getPublicUrl(path).data.publicUrl;
}
