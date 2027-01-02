/* ---------- admin komik ---------- */
const kecilkanHalaman = async (file) => {
  if (file.size < 1.5 * 1024 * 1024) return file;
  const bmp = await createImageBitmap(file),
    k = Math.min(1, 1080 / bmp.width);
  if (k === 1 || bmp.height * k > 16000) return file;
  const c = h('canvas', { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) });
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((ok) => c.toBlob(ok, 'image/jpeg', 0.88));
};

const formKomik = (k) =>
  lembar((tutup) => {
    const input = (id, value = '', attrs = {}) =>
      h('input', { class: 'input', id, value: String(value ?? ''), ...attrs });
    const pilih = (id, opsi, nilai) => {
      const s = h(
        'select',
        { class: 'input', id },
        opsi.map(([v, l]) => h('option', { value: v }, l)),
      );
      s.value = nilai;
      return s;
    };
    const judul = input('k-judul', k?.judul, { maxlength: '120' });
    const sinopsis = h('textarea', { class: 'input', id: 'k-sinopsis', maxlength: '3000' });
    sinopsis.value = k?.sinopsis || '';
    const penulis = input('k-penulis', k?.penulis, { maxlength: '80' });
    const genre = input('k-genre', k?.genre.join(', '), { placeholder: 'Action, Romance' });
    const status = pilih(
      'k-status',
      ['Ongoing', 'Tamat', 'Hiatus'].map((x) => [x, x]),
      k?.status || 'Ongoing',
    );
    const hari = pilih(
      'k-hari',
      [['', 'Tidak dijadwalkan'], ...HARI.map((x, i) => [String(i), x])],
      String(k?.hari ?? ''),
    );
    const rating = input('k-rating', k?.rating || '', { type: 'number', min: '0', max: '10', step: '0.1' });
    const unggulan = h('input', { type: 'checkbox', id: 'k-pilihan' });
    unggulan.checked = !!k?.pilihan;
    const file = input('k-sampul', '', { type: 'file', accept: 'image/*' });
    return [
      h('h2', null, k ? 'Ubah komik' : 'Komik baru'),
      kolom('Judul', judul),
      kolom('Sinopsis', sinopsis),
      kolom('Penulis', penulis),
      kolom('Genre (pisahkan koma)', genre),
      kolom('Status', status),
      kolom('Hari rilis', hari),
      kolom('Rating 0-10 (boleh kosong)', rating),
      kolom('Sampul (3:4)', file),
      h('label', { class: 'check' }, unggulan, 'Tampilkan di banner beranda'),
      h(
        'button',
        {
          class: 'btn red',
          id: 'k-simpan',
          onclick: (e) =>
            jalankan(e.currentTarget, async () => {
              if (!judul.value.trim()) throw new Error('Judul wajib diisi.');
              const baris = {
                judul: judul.value.trim(),
                sinopsis: sinopsis.value.trim(),
                penulis: penulis.value.trim(),
                status: status.value,
                genre: [
                  ...new Set(
                    genre.value
                      .split(',')
                      .map((g) => g.trim())
                      .filter(Boolean),
                  ),
                ],
                hari: hari.value === '' ? null : Number(hari.value),
                rating: Math.min(10, Math.max(0, Number(rating.value) || 0)),
                pilihan: unggulan.checked,
              };
              if (file.files[0]) baris.sampul = await unggah(await kecilkan(file.files[0], 1200));
              hasil(await (k ? sb.from('komik').update(baris).eq('id', k.id) : sb.from('komik').insert(baris)));
              await muatKomik(true);
              tutup();
              toast('Komik disimpan.');
              render();
            }),
        },
        'Simpan',
      ),
      tombol('Batal', tutup),
    ];
  });

const formBab = (k) =>
  lembar((tutup) => {
    const nomor = h('input', {
      class: 'input',
      id: 'b-nomor',
      type: 'number',
      step: '0.1',
      min: '0',
      value: String((k.bab.length ? Math.floor(k.bab.at(-1).nomor) : 0) + 1),
    });
    const judul = h('input', { class: 'input', id: 'b-judul', maxlength: '120' });
    const file = h('input', { class: 'input', id: 'b-file', type: 'file', accept: 'image/*', multiple: true });
    const ket = h('p', { class: 'hint' }, 'Halaman diurutkan menurut nama file (01, 02, 03, …).');
    return [
      h('h2', null, 'Bab baru: ' + k.judul),
      kolom('Nomor bab', nomor),
      kolom('Judul bab (opsional)', judul),
      kolom('Halaman (bisa pilih banyak)', file),
      ket,
      h(
        'button',
        {
          class: 'btn red',
          id: 'b-simpan',
          onclick: (e) =>
            jalankan(e.currentTarget, async () => {
              const list = [...file.files].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
              if (!list.length || nomor.value === '') throw new Error('Isi nomor bab dan pilih halamannya.');
              if (k.bab.some((b) => b.nomor === Number(nomor.value))) throw new Error('Nomor bab itu sudah ada.');
              const halaman = [];
              for (const f of list) {
                ket.textContent = `Mengunggah ${halaman.length + 1}/${list.length}…`;
                halaman.push(await unggah(await kecilkanHalaman(f)));
              }
              hasil(
                await sb
                  .from('bab')
                  .insert({ komik_id: k.id, nomor: Number(nomor.value), judul: judul.value.trim(), halaman }),
              );
              await muatKomik(true);
              tutup();
              toast('Bab ditambahkan.');
              render();
            }),
        },
        'Unggah bab',
      ),
      tombol('Batal', tutup),
    ];
  });

async function hAdmin(v) {
  if (!staf()) return hHilang(v);
  await muatKomik(true);
  v.append(
    atas({ kembali: 'profil', judul: 'Panel admin', aksi: [] }),
    h(
      'main',
      { class: 'page below-top' },
      !S.komikAda
        ? kosong(petunjukKomik())
        : [
            h(
              'div',
              { class: 'pad' },
              h(
                'button',
                { class: 'btn red wide', id: 'komik-baru', onclick: () => formKomik() },
                icon('plus'),
                'Tambah komik',
              ),
            ),
            judulBagian(`Komik (${S.komik.length})`),
            S.komik.map((k) =>
              h(
                'div',
                { class: 'box' },
                h('h3', null, k.judul),
                h('p', { class: 'hint', style: 'margin-bottom:10px' }, `${k.bab.length} bab diunggah`),
                h(
                  'div',
                  { class: 'row' },
                  h('button', { class: 'btn small red', onclick: () => formBab(k) }, 'Tambah bab'),
                  h('button', { class: 'btn small', onclick: () => formKomik(k) }, 'Ubah'),
                  tombol(
                    'Hapus',
                    async () => {
                      if (await yakin(`Hapus "${k.judul}" beserta semua babnya?`, 'Hapus')) {
                        hasil(await sb.from('komik').delete().eq('id', k.id));
                        await muatKomik(true);
                        render();
                      }
                    },
                    'small',
                  ),
                  k.bab.length
                    ? tombol(
                        `Hapus bab ${k.bab.at(-1).nomor}`,
                        async () => {
                          if (await yakin(`Hapus bab ${k.bab.at(-1).nomor}?`, 'Hapus')) {
                            hasil(await sb.from('bab').delete().eq('id', k.bab.at(-1).id));
                            await muatKomik(true);
                            render();
                          }
                        },
                        'small',
                      )
                    : null,
                ),
              ),
            ),
          ],
      h('p', { class: 'hint pad' }, 'Unggah hanya komik yang boleh kamu terbitkan.'),
    ),
  );
}
