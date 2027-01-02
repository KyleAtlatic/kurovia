/* ---------- bahasa: Indonesia, Inggris, Jepang ---------- */
const BAHASA = { id: 'Indonesia', en: 'English', ja: '日本語' };
let bahasa = simpanan.ambil('kv-bahasa', 'id');
const KAMUS = {
  Beranda: ['Home', 'ホーム'], Katalog: ['Catalog', '作品一覧'], Chat: ['Chat', 'チャット'], Pustaka: ['Library', '本棚'], Profil: ['Profile', 'プロフィール'],
  Teman: ['Friends', '友だち'], Tersimpan: ['Saved', '保存済み'], 'Bab dibaca': ['Chapters read', '読んだ話'], bab: ['chapters', '話'],
  'Belum ada keterangan.': ['No bio yet.', '自己紹介はまだありません。'], 'Ubah profil': ['Edit profile', 'プロフィール編集'],
  'Pengguna diblokir': ['Blocked users', 'ブロックしたユーザー'], 'Panel admin': ['Admin panel', '管理パネル'],
  Bahasa: ['Language', '言語'], Keluar: ['Log out', 'ログアウト'], 'Masuk untuk melihat profil kamu.': ['Log in to see your profile.', 'ログインするとプロフィールが表示されます。'],
};
const t = (s) => (bahasa === 'id' ? s : (KAMUS[s]?.[bahasa === 'en' ? 0 : 1] ?? s));
function gantiBahasa(k) {
  bahasa = k;
  simpanan.taruh('kv-bahasa', k);
  document.documentElement.lang = k;
}
document.documentElement.lang = bahasa;

/* ---------- halaman profil ---------- */
function hProfil(v) {
  if (!S.uid) {
    mintaMasuk(v, t('Masuk untuk melihat profil kamu.'));
    v.append(bawahNav('profil'));
    return;
  }
  const gambar = () => {
    const me = S.me,
      p = pustaka(),
      b = bannerku(me) || '';
    const bab = p.dibaca.length,
      level = Math.floor(bab / 10) + 1;
    const baris = (ikon, label, fn, ekstra) =>
      h('button', { type: 'button', class: 'pf-baris', onclick: () => jalankan(null, fn) }, icon(ikon), h('span', null, label), ekstra, icon('next'));
    v.replaceChildren(
      atas({ kembali: 'beranda', judul: t('Profil'), aksi: [] }),
      h(
        'main',
        { class: 'page pf' },
        h('div', { class: 'pf-sampul' }, aman(b) || b.startsWith('data:image/') ? h('img', { src: b, alt: '' }) : null),
        h(
          'section',
          { class: 'pf-kartu' },
          ava(me, 'big'),
          h('h1', null, me.username),
          lencana(me.id),
          h('p', { class: 'pf-bio' }, me.bio || t('Belum ada keterangan.')),
          h(
            'div',
            { class: 'pf-level' },
            h('div', null, h('b', null, `Level ${level}`), h('small', null, `${bab % 10}/10 ${t('bab')}`)),
            h('progress', { max: '10', value: String(bab % 10), 'aria-label': `Level ${level}` }),
          ),
          h(
            'div',
            { class: 'pf-angka' },
            [['teman', idTeman().length, 'Teman'], ['pustaka', p.simpan.length, 'Tersimpan'], ['pustaka', bab, 'Bab dibaca']].map(([k, n, l]) =>
              h('a', { href: '#' + k }, h('b', null, n), h('small', null, t(l))),
            ),
          ),
        ),
        h(
          'div',
          { class: 'pf-grup' },
          baris('user', t('Ubah profil'), () => ke('ubah')),
          baris('x', t('Pengguna diblokir'), daftarBlokir, h('small', null, S.blokir.size)),
          staf() ? baris('grid', t('Panel admin'), () => ke('admin')) : null,
        ),
        h('h2', { class: 'pf-judul' }, t('Bahasa')),
        h(
          'div',
          { class: 'pf-bahasa', role: 'group', 'aria-label': t('Bahasa') },
          Object.entries(BAHASA).map(([k, nama]) =>
            h('button', { type: 'button', lang: k, 'aria-pressed': String(k === bahasa), onclick: () => { gantiBahasa(k); gambar(); } }, nama),
          ),
        ),
        h(
          'button',
          {
            type: 'button',
            class: 'pf-keluar',
            onclick: () => jalankan(null, async () => { hasil(await sb.auth.signOut()); ke('beranda'); }),
          },
          t('Keluar'),
        ),
      ),
      bawahNav('profil'),
    );
  };
  gambar();
  saatData = (j) => ['orang', 'peran', 'teman'].includes(j) && gambar();
}

/* ---------- terjemahan halaman lain: teks tombol dan judul diganti saat muncul ---------- */
`Mau baca apa?|What will you read?|何を読む？
Cari judul atau penulis|Search title or author|タイトル・作者で検索
Baca sekarang|Read now|今すぐ読む
Pilihan|Featured|おすすめ
Detail|Details|詳細
Chat privat|Private chat|個人チャット
Voice room|Voice room|ボイスルーム
Paling banyak dibaca|Most read|人気作品
Jelajahi per genre|Browse by genre|ジャンル別
Lihat semua|See all|すべて見る
Semua|All|すべて
Baru diperbarui|Recently updated|最近の更新
Sudah tamat|Completed series|完結作品
Chat global|Global chat|全体チャット
Buka chat|Open chat|チャットを開く
Tamat|Completed|完結
Ongoing|Ongoing|連載中
Jelajah|Explore|探す
Jadwal|Schedule|更新予定
Peringkat|Ranking|ランキング
Semua status|Any status|すべての状態
Terbaru|Newest|新着
Terlama|Oldest|古い順
Populer|Popular|人気
Muat Manhwa Lainnya|Load more|もっと見る
Riwayat baca|Reading history|閲覧履歴
Komik yang kamu baca akan muncul di sini.|Comics you read show up here.|読んだ作品がここに表示されます。
Belum ada. Ketuk "Simpan" di halaman komik.|Nothing yet. Tap "Save" on a comic page.|まだありません。作品ページで「保存」を押してください。
Simpan|Save|保存
Mulai baca|Start reading|読み始める
Daftar Chapter|Chapters|話一覧
Daftar bab|Chapters|話一覧
Mungkin kamu suka|You may also like|おすすめ作品
Cari nomor Chapter|Find chapter number|話数で検索
Sebelumnya|Previous|前へ
Berikutnya|Next|次へ
Bahas di chat|Discuss in chat|チャットで語る
Global|Global|全体
Privat|Private|個人
Suara|Voice|ボイス
Tulis pesan…|Write a message…|メッセージを入力…
Pesan|Messages|メッセージ
Buat status|Add status|ステータス投稿
Cari orang untuk dichat|Find someone to chat|ユーザー検索
Buat room|Create room|ルーム作成
Ngobrol bareng sambil baca komik|Talk while you read|読みながらおしゃべり
Bagikan|Share|共有
Kursi kosong|Empty seat|空席
Reaksi|React|リアクション
Tangan|Raise hand|挙手
Mic nyala|Mic on|マイクON
Mic mati|Mic off|マイクOFF
Speaker|Speaker|スピーカー
Gabung ngobrol|Join|参加する
Lagi hening|All quiet|静かです
Tutup room|Close room|ルームを閉じる`
  .split('\n')
  .forEach((baris) => {
    const [id, en, ja] = baris.split('|');
    KAMUS[id] ||= [en, ja];
  });
const POLA = [
  [/^Bab (\d+)$/, 'Ch. $1', '第$1話'],
  [/^Baca Chapter (\d+)$/, 'Read chapter $1', '第$1話を読む'],
  [/^(.+), Chapter terbaru (\d+)$/, '$1, latest chapter $2', '最新第$2話'],
  [/^Selamat (?:pagi|siang|sore|malam)(.*)$/, 'Hello$1', 'こんにちは$1'],
  [/^(\d+\/\d+) orang$/, '$1 people', '$1人'],
];
/* isi buatan pengguna tidak ikut diterjemahkan */
const LEWATI = '.text, .vr-chat p:not(.sistem), .pf-bio, .about, .view-status .mid, .quote';
const alihkan = (s) => {
  if (t(s) !== s) return t(s);
  const p = POLA.find(([r]) => r.test(s));
  return p ? s.replace(p[0], p[bahasa === 'en' ? 1 : 2]) : s;
};
function terjemahkan(n) {
  if (n.nodeType === 3) {
    if (n.parentElement?.closest(LEWATI)) return;
    const s = n.nodeValue.trim(),
      baru = s && alihkan(s);
    if (s && baru !== s) n.nodeValue = n.nodeValue.replace(s, () => baru);
  } else if (n.nodeType === 1) {
    for (const a of ['placeholder', 'aria-label']) if (n.hasAttribute(a)) n.setAttribute(a, t(n.getAttribute(a)));
    n.childNodes.forEach(terjemahkan);
  }
}
new MutationObserver((daftar) => bahasa !== 'id' && daftar.forEach((m) => m.addedNodes.forEach(terjemahkan))).observe(document.body, {
  childList: true,
  subtree: true,
});
