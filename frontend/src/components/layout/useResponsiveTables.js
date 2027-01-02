import { useEffect } from 'react';

/* Memberi tiap sel tabel admin atribut data-label (diambil dari judul kolomnya) supaya di layar HP
   baris tabel bisa tampil sebagai kartu (lihat admin-theme-pages.css). Berjalan otomatis untuk
   semua halaman admin, termasuk tabel yang barisnya baru dimuat dari server. */
const labelTables = (root) => {
  root.querySelectorAll('table.admin-table').forEach((table) => {
    const heads = Array.from(table.querySelectorAll('thead th')).map((th) => th.textContent.trim());
    if (!heads.length) return;
    table.querySelectorAll('tbody tr').forEach((tr) => {
      const cells = Array.from(tr.children);
      if (cells.length === 1 && cells[0].colSpan > 1) {       // baris "kosong / memuat"
        tr.classList.add('is-empty-row');
        return;
      }
      cells.forEach((td, i) => {
        const label = heads[i] || '';
        if (td.dataset.label !== label) td.dataset.label = label;
      });
    });
  });
};

export default function useResponsiveTables(ref) {
  useEffect(() => {
    const root = ref.current;
    if (!root) return undefined;
    let frame = 0;
    const run = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => labelTables(root)); };
    run();
    const observer = new MutationObserver(run);
    observer.observe(root, { childList: true, subtree: true });
    return () => { observer.disconnect(); cancelAnimationFrame(frame); };
  }, [ref]);
}
