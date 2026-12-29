import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  Anchor, 
  MessageSquare, 
  PlayCircle, 
  ShieldCheck, 
  CheckCircle,
  FileText,
  ExternalLink,
  Send,
  BookOpen
} from 'lucide-react';
import Button from '../components/common/Button';
import './landing.css';

const Landing = () => {
  const navigate = useNavigate();

  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('active');
          }
        });
      },
      { threshold: 0.1, rootMargin: '0px 0px -50px 0px' }
    );
    
    document.querySelectorAll('.reveal').forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  return (
    <div className="landing-layout">
      {/* Navbar */}
      <header className="landing-header">
        <div className="landing-container header-inner">
          <div className="landing-brand">
            <div className="brand-icon-box">
              <Anchor size={20} />
            </div>
            <div className="brand-text-stack">
              <span className="brand-title">JANGKAR</span>
              <span className="brand-subtitle">Asisten Layanan Akademik</span>
            </div>
          </div>
          
          <nav className="header-nav">
            <a href="#beranda" className="nav-link active">Beranda</a>
            <a href="#tentang" className="nav-link">Tentang</a>
            <a href="#cara-kerja" className="nav-link">Cara Kerja</a>
          </nav>
          
          <div className="header-actions">
            <Button variant="outline" size="md" onClick={() => navigate('/login')}>
              Masuk
            </Button>
            <Button size="md" onClick={() => navigate('/dashboard')}>
              Mulai Bertanya
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* HERO SECTION */}
        <section id="beranda" className="hero-section">
          <div className="landing-container hero-grid">
            
            {/* Left Content */}
            <div className="hero-text-content">
              <div className="hero-badge reveal">
                <ShieldCheck size={14} className="badge-icon"/>
                Jawaban berbasis dokumen resmi dan terverifikasi
              </div>
              
              <h1 className="hero-title reveal delay-100">
                Temukan Jawaban<br/>Akademik dari Sumber<br/>Resmi UNP
              </h1>
              
              <p className="hero-desc reveal delay-200">
                JANGKAR membantu mahasiswa menemukan informasi akademik berdasarkan dokumen resmi yang telah diverifikasi. Setiap jawaban dilengkapi sumber, pasal, dan halaman yang dapat ditelusuri.
              </p>
              
              <div className="hero-cta-group reveal delay-300">
                <Button 
                  size="lg" 
                  onClick={() => navigate('/dashboard')}
                  icon={<MessageSquare size={18} />}
                >
                  Mulai Bertanya
                </Button>
                <Button 
                  size="lg" 
                  variant="outline" 
                  onClick={() => window.location.href="#cara-kerja"}
                  icon={<PlayCircle size={18} />}
                >
                  Lihat Cara Kerja
                </Button>
              </div>

              <div className="hero-stats reveal delay-400">
                <div className="stat-item">
                  <span className="stat-value">2</span>
                  <span className="stat-label">Dokumen Resmi</span>
                </div>
                <div className="stat-divider"></div>
                <div className="stat-item">
                  <span className="stat-value">100%</span>
                  <span className="stat-label">Jawaban Bersumber</span>
                </div>
                <div className="stat-divider"></div>
                <div className="stat-item">
                  <span className="stat-value">RAG</span>
                  <span className="stat-label">Teknologi Retrieval</span>
                </div>
              </div>
            </div>

            {/* Right Content - Advanced Mockup */}
            <div className="hero-visual-content">
              <div className="adv-mockup-card reveal parallax delay-200">
                
                {/* Mockup Header */}
                <div className="adv-mockup-header">
                  <div className="mockup-header-left">
                    <span className="status-dot"></span>
                    <span className="mockup-header-title">JANGKAR Assistant</span>
                  </div>
                  <div className="mockup-header-right">
                    <span className="system-active-badge">Sistem Aktif</span>
                  </div>
                </div>

                {/* Mockup Body */}
                <div className="adv-mockup-body">
                  
                  {/* User Message */}
                  <div className="mockup-message user-msg">
                    <div className="msg-bubble user-bubble">
                      Bagaimana syarat yudisium?
                    </div>
                  </div>

                  {/* Assistant Message */}
                  <div className="mockup-message assistant-msg">
                    <div className="msg-bubble assistant-card-bubble">
                      
                      <div className="assistant-profile-header">
                        <div className="assistant-avatar">
                          <Anchor size={14} />
                        </div>
                        <div className="assistant-info">
                          <span className="assistant-name">JANGKAR</span>
                          <span className="assistant-role">Asisten Akademik</span>
                        </div>
                      </div>

                      <p className="assistant-text">
                        Berdasarkan dokumen resmi yang tersedia, mahasiswa yang akan mengikuti yudisium harus memenuhi persyaratan akademik dan administratif sesuai ketentuan yang berlaku di Universitas Negeri Padang.
                      </p>

                      <div className="mockup-citation-box">
                        <div className="citation-box-header">
                          <div className="citation-title-wrapper">
                            <FileText size={14} />
                            <span className="citation-label">SUMBER DOKUMEN</span>
                          </div>
                          <span className="verified-badge"><CheckCircle size={10} /> Terverifikasi</span>
                        </div>
                        
                        <h4 className="citation-doc-title">Pelaksanaan TA Mahasiswa UNP</h4>
                        
                        <div className="citation-meta-row">
                          <span className="meta-item"><BookOpen size={12} /> Pasal IV</span>
                          <span className="meta-item"><FileText size={12} /> Halaman 23</span>
                        </div>

                        <button className="citation-action-btn">
                          <ExternalLink size={12} /> Lihat Sumber
                        </button>
                      </div>

                    </div>
                  </div>
                </div>

                {/* Mockup Input */}
                <div className="adv-mockup-input">
                  <div className="fake-input-wrapper">
                    <MessageSquare size={16} className="fake-input-icon" />
                    <span className="fake-input-text">Tanyakan sesuatu tentang akademik...</span>
                  </div>
                  <button className="fake-send-btn">
                    <Send size={16} />
                  </button>
                </div>

              </div>
            </div>
            
          </div>
        </section>

        {/* WHY JANGKAR SECTION */}
        <section id="tentang" className="why-section">
          <div className="landing-container">
            <div className="section-header-centered reveal">
              <span className="section-eyebrow">MENGAPA JANGKAR?</span>
              <h2 className="section-heading">Jawaban Akademik yang Dapat Dipercaya</h2>
              <p className="section-subheading">
                Dirancang khusus untuk mahasiswa UNP yang membutuhkan informasi akademik akurat dan terverifikasi.
              </p>
            </div>
            
            <div className="benefits-grid">
              <div className="benefit-item reveal delay-100">
                <h3 className="benefit-title">Sumber Resmi</h3>
                <p className="benefit-desc">Jawaban selalu berbasis dokumen hukum kampus yang aktual.</p>
              </div>
              <div className="benefit-item reveal delay-200">
                <h3 className="benefit-title">Citation Jelas</h3>
                <p className="benefit-desc">Menyertakan nama dokumen, bagian, dan nomor halaman asal teks.</p>
              </div>
              <div className="benefit-item reveal delay-300">
                <h3 className="benefit-title">Mudah Digunakan</h3>
                <p className="benefit-desc">Informasi akademik rumit kini lebih mudah ditemukan melalui percakapan.</p>
              </div>
            </div>
          </div>
        </section>

        {/* HOW IT WORKS SECTION */}
        <section id="cara-kerja" className="how-it-works-section">
          <div className="landing-container">
            <div className="section-header-centered reveal">
              <span className="section-eyebrow">CARA KERJA</span>
              <h2 className="section-heading">Tiga Langkah Sederhana</h2>
            </div>
            
            <div className="steps-grid">
              <div className="step-card reveal delay-100">
                <div className="step-number">01</div>
                <h3 className="step-title">Ajukan Pertanyaan</h3>
                <p className="step-desc">Tuliskan pertanyaan Anda mengenai akademik atau layanan kampus.</p>
              </div>
              <div className="step-card reveal delay-200">
                <div className="step-number">02</div>
                <h3 className="step-title">JANGKAR Menemukan Sumber</h3>
                <p className="step-desc">Sistem memproses dokumen resmi kampus yang terverifikasi.</p>
              </div>
              <div className="step-card reveal delay-300">
                <div className="step-number">03</div>
                <h3 className="step-title">Periksa Jawaban & Citation</h3>
                <p className="step-desc">Dapatkan jawaban yang dilengkapi dengan referensi asli dokumen.</p>
              </div>
            </div>
          </div>
        </section>

      </main>

      {/* FOOTER */}
      <footer className="landing-footer">
        <div className="landing-container footer-content">
          <div className="footer-brand reveal fade-in delay-200">
            <span className="footer-logo">JANGKAR</span>
            <span className="footer-sub">Asisten Layanan Akademik © 2026</span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default Landing;
