/* Tahap & sub-kategori Info Kampus - sama dengan backend (app/services/stages.py).
   Nilai `stage`, `level`, `program` dikirim backend (otomatis atau diisi admin). */
export const STAGES = {
  beasiswa: ['daftar', 'seleksi', 'wawancara', 'hasil', 'info'],
  lomba: ['daftar', 'pelaksanaan', 'hasil'],
  karier: ['lowongan', 'jobfair', 'hasil', 'info'],
  akademik: ['wisuda', 'krs', 'ujian', 'nilai', 'kalender', 'layanan'],
};
/* Topik yang tahapnya berurutan -> bisa dibuat linimasa program. */
export const TIMELINE = { beasiswa: ['daftar', 'seleksi', 'wawancara', 'hasil'] };
export const LEVELS = ['kampus', 'provinsi', 'nasional', 'internasional'];

/* Label tahap: kunci khusus topik dulu (stage.lomba.hasil = "Pemenang"), lalu umum (stage.hasil). */
export const stageLabel = (t, topic, stage) => {
  const k = `stage.${topic}.${stage}`;
  return t(k) === k ? t(`stage.${stage}`) : t(k);
};
