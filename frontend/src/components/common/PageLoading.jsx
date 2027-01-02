import React from 'react';

/* Penanda saat halaman yang dimuat terpisah (lazy) sedang diunduh. */
export default function PageLoading() {
  return <div className="page-loading" role="status" aria-live="polite"><span className="page-loading-bar" /></div>;
}
