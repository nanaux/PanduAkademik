/* Hak akses menu admin per peran. Harus sejalan dengan Matriks RBAC di halaman Kelola Admin dan
   dengan penegakan di server (Pandu-Backend/app/security.py: require_docs_admin, require_info_admin,
   require_eval_admin). Menu yang tidak boleh dipakai peran itu disembunyikan, bukan dibiarkan gagal. */
import { auth } from '../../api/client';

const SUPER = ['super_admin', 'admin'];

/* Peran non-Super yang boleh membuka halaman; halaman yang tidak tercantum = semua admin. */
const PAGE_ROLES = {
  '/admin/registri': ['admin_akademik'],
  '/admin/validasi': ['admin_akademik'],
  '/admin/info': ['admin_kemahasiswaan'],
  '/admin/faq': ['admin_kemahasiswaan'],
  '/admin/laporan': ['admin_kemahasiswaan'],
  '/admin/evaluasi': ['admin_akademik', 'admin_penjamin_mutu'],
  '/admin/multi-admin': [],            // hanya Super Admin
};

export const isSuperAdmin = (role = auth.user?.role) => SUPER.includes(role);

export const canAccessAdminPath = (path, role = auth.user?.role) => {
  if (isSuperAdmin(role)) return true;
  const key = Object.keys(PAGE_ROLES).find((p) => path === p || path.startsWith(`${p}/`));
  return key ? PAGE_ROLES[key].includes(role) : true;
};
