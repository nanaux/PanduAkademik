import React from 'react';
import { Link } from 'react-router-dom';
import { useI18n } from '../i18n';
import './privacy.css';

/* Kebijakan privasi publik (dibutuhkan Google Play). Teks panjang -> ditulis langsung per bahasa. */
const TEXT = {
  id: {
    title: 'Kebijakan Privasi Pandu',
    updated: 'Terakhir diperbarui: 4 November 2026',
    back: 'Kembali ke beranda',
    sections: [
      ['Tentang Pandu', 'Pandu (Pemandu Kampus UNP) adalah asisten berbasis AI yang menjawab pertanyaan akademik dari dokumen resmi Universitas Negeri Padang dan menampilkan Info Kampus.'],
      ['Data yang kami simpan', 'Nama, email, NIM, dan program studi saat Anda mendaftar; riwayat percakapan dengan Pandu; info yang Anda simpan dan topik yang Anda langgani; berkas yang Anda unggah untuk OCR. Kami tidak meminta lokasi, kontak, kamera (kecuali saat Anda memotret dokumen), atau data perangkat lain.'],
      ['Untuk apa data dipakai', 'Hanya untuk menjalankan layanan: menjawab pertanyaan, menampilkan riwayat, mengirim pengingat info yang disimpan, dan memperbaiki mutu jawaban. Data tidak dijual dan tidak dipakai untuk iklan.'],
      ['Pihak ketiga', 'Pertanyaan Anda beserta potongan dokumen resmi yang relevan dikirim ke penyedia model AI (mis. Google Gemini) untuk menyusun jawaban. Data akun tidak ikut dikirim. Poster Info Kampus berasal dari akun Instagram publik organisasi kampus.'],
      ['Penyimpanan & keamanan', 'Data disimpan di server Pandu, dengan kata sandi yang di-hash dan koneksi HTTPS. Hanya admin kampus yang dapat mengakses panel admin.'],
      ['Hak Anda', 'Anda dapat menghapus riwayat percakapan dari halaman Riwayat, membatalkan simpanan dan langganan kapan saja, serta menghapus akun beserta datanya sendiri di halaman Pengaturan.'],
      ['Anak-anak', 'Pandu ditujukan untuk mahasiswa dan calon mahasiswa; tidak ditujukan bagi anak di bawah 13 tahun.'],
      ['Kontak', 'Pertanyaan tentang privasi: hubungi pengelola Pandu di Fakultas Teknik UNP atau melalui admin aplikasi.'],
    ],
  },
  en: {
    title: 'Pandu Privacy Policy',
    updated: 'Last updated: 4 November 2026',
    back: 'Back to home',
    sections: [
      ['About Pandu', 'Pandu (UNP Campus Guide) is an AI assistant that answers academic questions from official Universitas Negeri Padang documents and shows Campus Info.'],
      ['Data we store', 'Your name, email, student ID and study program when you register; your chat history; the info you save and topics you follow; files you upload for OCR. We do not request location, contacts, camera (except when you photograph a document) or other device data.'],
      ['How data is used', 'Only to run the service: answering questions, showing history, sending reminders for saved info, and improving answer quality. Data is never sold or used for advertising.'],
      ['Third parties', 'Your question and the relevant excerpts of official documents are sent to an AI model provider (e.g. Google Gemini) to compose the answer. Account data is not sent. Campus Info posters come from public Instagram accounts of campus organizations.'],
      ['Storage & security', 'Data is stored on the Pandu server with hashed passwords and HTTPS connections. Only campus admins can access the admin panel.'],
      ['Your rights', 'You can delete your chat history on the History page, unsave info and unsubscribe at any time, and delete your account and its data yourself on the Settings page.'],
      ['Children', 'Pandu is intended for students and prospective students; it is not directed at children under 13.'],
      ['Contact', 'Privacy questions: contact the Pandu team at the Faculty of Engineering, UNP, or via the app admin.'],
    ],
  },
};

export default function Privacy() {
  const { lang } = useI18n();
  const x = TEXT[lang] || TEXT.en;
  return (
    <main className="privacy-page" lang={TEXT[lang] ? lang : 'en'}>
      <article>
        <h1>{x.title}</h1>
        <p className="privacy-updated">{x.updated}</p>
        {x.sections.map(([h, p]) => (
          <section key={h}><h2>{h}</h2><p>{p}</p></section>
        ))}
        <Link to="/" className="privacy-back">{x.back}</Link>
      </article>
    </main>
  );
}
