import React, { useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import TopHeader from '../components/layout/TopHeader';
import './faq.css';

const FAQ = () => {
  const [openIndex, setOpenIndex] = useState(0);

  const faqs = [
    {
      question: "Apa itu JANGKAR?",
      answer: "JANGKAR (Asisten Layanan Akademik Berbasis Dokumen Resmi Kampus) adalah asisten percakapan cerdas yang khusus dirancang untuk membantu mahasiswa menemukan informasi terkait layanan administrasi dan akademik langsung dari dokumen resmi universitas tanpa perlu membaca puluhan halaman secara manual."
    },
    {
      question: "Apakah informasi yang diberikan JANGKAR valid?",
      answer: "Ya, 100% valid. Sistem JANGKAR tidak menggunakan jawaban karangan (halusinasi AI generik), melainkan menggunakan sistem retrieval (RAG) yang membatasi informasi hanya pada isi PDF dokumen resmi kampus yang telah divalidasi oleh administrator."
    },
    {
      question: "Dokumen apa saja yang tersedia di JANGKAR saat ini?",
      answer: "Saat ini JANGKAR mendukung beberapa panduan dasar mahasiswa, antara lain Panduan Akademik Fakultas, Panduan Pelaksanaan PKL (Praktik Kerja Lapangan), serta Panduan Penyusunan dan Pelaksanaan Tugas Akhir (TA) Mahasiswa UNP."
    },
    {
      question: "Bagaimana cara melihat sumber asli dokumen dari jawaban yang diberikan?",
      answer: "Setiap kali JANGKAR menjawab, di bawah jawaban tersebut akan tersemat 'Kotak Sumber Dokumen' lengkap dengan informasi pasal dan halaman. Anda cukup mengklik tombol 'Lihat Sumber' pada kotak tersebut untuk membuka penampil PDF yang langsung mengarah pada halaman aslinya."
    },
    {
      question: "Apa fungsi fitur OCR Dokumen?",
      answer: "Fitur OCR (Optical Character Recognition) disediakan agar mahasiswa dapat memindai teks dari dokumen hasil scan fisik (seperti surat edaran cetak yang di-scan) menjadi teks digital yang mudah dibaca dan disalin langsung melalui browser Anda."
    }
  ];

  const toggleFAQ = (index) => {
    setOpenIndex(openIndex === index ? null : index);
  };

  return (
    <div className="faq-page">
      <TopHeader title="FAQ" />
      
      <div className="faq-content">
        <div className="faq-header-text">
          <h2 className="faq-page-title">Pertanyaan yang Sering Diajukan</h2>
          <p className="faq-page-subtitle">Pahami lebih lanjut tentang cara kerja dan informasi ketersediaan layanan pada sistem JANGKAR.</p>
        </div>

        <div className="faq-list">
          {faqs.map((faq, index) => {
            const isOpen = openIndex === index;
            return (
              <div key={index} className={`faq-item ${isOpen ? 'open' : ''}`}>
                <button 
                  className="faq-question-btn" 
                  onClick={() => toggleFAQ(index)}
                  aria-expanded={isOpen}
                >
                  <span className="faq-question-text">{faq.question}</span>
                  {isOpen ? (
                    <ChevronUp size={20} className="faq-icon" />
                  ) : (
                    <ChevronDown size={20} className="faq-icon" />
                  )}
                </button>
                
                {isOpen && (
                  <div className="faq-answer">
                    <p>{faq.answer}</p>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default FAQ;
