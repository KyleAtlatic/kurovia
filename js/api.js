/* ================================================================
   KUROVIA — klien API komik (Shinigami + Kiryuu, Vercel)
   ================================================================ */
const KUROVIA_API_BASE = (window.KUROVIA_API_BASE || 'https://kurovia-api-node.vercel.app').replace(/\/+$/, '');
const KUROVIA_CACHE = new Map();
const PROXY_GAMBAR = KUROVIA_API_BASE + '/api/image?url=';
const apiImage = (url) => (url ? PROXY_GAMBAR + encodeURIComponent(url) : '');

// Bila proxy gagal (domain gambar belum diizinkan atau ditolak sumbernya), browser mengambil
// langsung dari alamat asli tanpa Referer. Dicoba sekali saja per gambar.
addEventListener(
  'error',
  ({ target }) => {
    if (target.tagName !== 'IMG' || !target.src.startsWith(PROXY_GAMBAR)) return;
    const asli = decodeURIComponent(target.src.slice(PROXY_GAMBAR.length));
    if (!asli.startsWith('https://')) return;
    target.referrerPolicy = 'no-referrer';
    target.src = asli;
  },
  true,
);

// Yang disimpan adalah promise-nya, jadi permintaan sama yang masih berjalan tidak dikirim dua kali.
function apiRequest(path) {
  const url = KUROVIA_API_BASE + path;
  const cached = KUROVIA_CACHE.get(url);
  if (cached && Date.now() - cached.time < 30000) return cached.data;
  const data = ambilJson(url);
  KUROVIA_CACHE.set(url, { time: Date.now(), data });
  data.catch(() => KUROVIA_CACHE.delete(url));
  return data;
}

async function ambilJson(url) {
  const response = await fetch(url, { method: 'GET', headers: { Accept: 'application/json' } });
  if (!response.ok) throw new Error('Kurovia API HTTP ' + response.status);
  const json = await response.json();
  if (json.status === false || json.success === false) throw new Error(json.message || 'Kurovia API error');
  return json;
}

async function fetchLatest(page = 1, perPage = 20) {
  const json = await apiRequest('/api/latest?page=' + page);
  return {
    items: Array.isArray(json.data)
      ? json.data.filter(
          (item) =>
            String(item.type || '').toUpperCase() === 'MANHWA' ||
            ['shinigami', 'kiryuu'].includes(String(item.source || '').toLowerCase()),
        )
      : [],
    meta: json,
  };
}

// /api/search sudah menggabungkan Shinigami dan Kiryuu, terbaru di atas.
async function searchComics(q, page = 1) {
  const json = await apiRequest('/api/search?q=' + encodeURIComponent(q) + '&page=' + page);
  return { items: Array.isArray(json.data) ? json.data : [], meta: json };
}

async function fetchDetail(slug) {
  const value = String(slug);
  const isKiryuu = value.startsWith('kiryuu-');
  const id = value.replace(/^(?:shinigami|kiryuu)-/, '');
  const json = await apiRequest(
    isKiryuu ? '/api/kiryuu/detail/' + encodeURIComponent(id) : '/api/shinigami/detail/' + encodeURIComponent(id),
  );
  return json.data || null;
}

async function fetchChapterImages(chapterUrl) {
  const json = await apiRequest('/api/chapter?url=' + encodeURIComponent(chapterUrl));
  const data = json.data || json;
  const images = Array.isArray(data) ? data : data.images || data.gambar || data.pages || [];
  return images
    .map((item) => (typeof item === 'string' ? item : item.url || item.src || item.image || ''))
    .filter(Boolean)
    .map((url) => apiImage(url));
}

function normalizeListItem(item = {}) {
  let rawId = item.slug || item.id || item.url || '';
  if (typeof rawId === 'string' && /^https?:\/\//i.test(rawId)) {
    try {
      rawId = new URL(rawId).pathname.replace(/\/+$/, '').split('/').filter(Boolean).pop() || rawId;
    } catch {}
  }
  const genres = item.genres || item.genre || [];
  const status = item.status || 'Ongoing';
  return {
    id: String(rawId),
    sumber: String(item.source || (String(item.id || '').startsWith('kiryuu-') ? 'kiryuu' : 'shinigami')).toLowerCase(),
    judul: item.title || item.judul || item.name || 'Tanpa judul',
    penulis: item.author || item.writer || item.penulis || '',
    sampul: apiImage(item.cover || item.thumbnail || item.sampul || item.image || item.shinigami_cover || ''),
    shinigami_id: String(item.shinigami_id || item.shinigami?.manga_id || item.shinigami?.id || ''),
    kiryuu_slug: String(
      item.kiryuu_slug || (String(item.id || '').startsWith('kiryuu-') ? String(item.id).slice(7) : ''),
    ),
    status: /completed|complete|tamat/i.test(status) ? 'Tamat' : status,
    genre: Array.isArray(genres) ? genres : [],
    rating: Number(item.rating) || 0,
    dibaca: Number(item.views || item.dibaca) || 0,
    sinopsis: item.synopsis || item.description || item.sinopsis || '',
    pilihan: false,
    hari: null,
    bab: Array.isArray(item.chapters)
      ? item.chapters.map((chapter) => ({
          id: chapter.url || chapter.id || chapter.slug || '',
          nomor: Number(chapter.number || chapter.chapter || chapter.nomor || 0),
          judul: chapter.title || chapter.judul || '',
          dibuat: chapter.created_at || '',
          url: chapter.url || chapter.slug || '',
        }))
      : [],
    // API mengirim "" bila chapter belum diketahui.
    latest_chapter: item.last_chapter?.chapter || item.latest_chapter || item.total_chapter || null,
    diperbarui: item.updated_at || item.latest_chapter_at || item.release_date || item.created_at || '',
  };
}

function parseChapterNumber(value = '') {
  const match =
    String(value).match(/(?:chapter|ch)\s*[-:#.]?\s*(\d+(?:\.\d+)?)/i) || String(value).match(/(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : value;
}

// Keep Chapter 1 and Chapter 1.1 as separate entries. Only remove the same
// chapter URL repeated by the source, and avoid printing "Chapter 13: Chapter 13".
function normalizeChapterEntries(chapters = []) {
  const seen = new Set();
  return chapters
    .map((chapter) => {
      const url = String(chapter.url || chapter.slug || '').trim();
      const rawTitle = String(chapter.title || chapter.judul || '').trim();
      const rawNumber = chapter.number ?? chapter.chapter ?? chapter.nomor ?? rawTitle;
      const nomor = parseChapterNumber(rawNumber);
      let judul = rawTitle.replace(/^chapter\s*[-:#.]?\s*\d+(?:\.\d+)?\s*[:：-]?\s*/i, '').trim();
      // Some source entries repeat the chapter label as their own title.
      if (judul && /^chapter\s*[-:#.]?\s*\d+(?:\.\d+)?$/i.test(judul)) {
        judul = '';
      }
      const key = url
        ? url
            .replace(/[?#].*$/, '')
            .replace(/\/+$/, '')
            .toLowerCase()
        : 'number:' + String(nomor) + '|title:' + judul.toLowerCase();
      if (seen.has(key)) return null;
      seen.add(key);
      return {
        id: url || String(chapter.id || key),
        nomor,
        judul,
        dibuat: chapter.created_at || chapter.date || '',
        url: url || String(chapter.id || ''),
      };
    })
    .filter(Boolean);
}

/* Bentuk detail dari API menjadi objek komik yang dipakai halaman detail dan pembaca */
function dariDetail(id, detail) {
  const genre = detail.genres || detail.genre;
  return {
    id: String(id),
    judul: detail.title || detail.judul || '',
    penulis: detail.author || detail.writer || detail.penulis || '',
    status: detail.status || 'Ongoing',
    genre: Array.isArray(genre) ? genre : [],
    rating: Number(detail.rating) || 0,
    dibaca: Number(detail.views) || 0,
    sinopsis: detail.synopsis || detail.description || detail.sinopsis || '',
    sampul: apiImage(detail.cover || detail.thumbnail || detail.sampul || ''),
    sumber: String(detail.source || (String(id).startsWith('kiryuu-') ? 'kiryuu' : 'shinigami')).toLowerCase(),
    sourceUrl: detail.url || '',
    pilihan: false,
    hari: null,
    diperbarui: detail.updated_at || new Date().toISOString(),
    latest_chapter: null,
    // Urut dari chapter pertama: dipakai "Mulai baca" dan tombol Sebelumnya/Berikutnya.
    bab: normalizeChapterEntries(detail.chapters || []).sort((a, b) =>
      String(a.nomor).localeCompare(String(b.nomor), undefined, { numeric: true }),
    ),
  };
}
