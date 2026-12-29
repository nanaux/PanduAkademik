import React from 'react';
import { useNavigate } from 'react-router-dom';
import Card from '../components/common/Card';
import Button from '../components/common/Button';
import './login.css';

const Login = () => {
  const navigate = useNavigate();

  const handleLogin = (e) => {
    e.preventDefault();
    const email = e.target.email.value;
    
    // Simple mock logic: if email contains 'admin', go to admin dashboard
    if (email.includes('admin')) {
      navigate('/admin/dashboard');
    } else {
      navigate('/assistant');
    }
  };

  return (
    <div className="login-page">
      <Card padding="lg" className="login-card">
        <div className="login-header">
          <div className="login-logo">JANGKAR</div>
          <p className="login-subtitle">Silakan masuk menggunakan email kampus Anda.</p>
        </div>

        <form onSubmit={handleLogin} className="login-form">
          <div className="form-group">
            <label htmlFor="email">Email</label>
            <input 
              type="email" 
              id="email" 
              className="form-input" 
              placeholder="Masukan email kampus..."
              defaultValue="mahasiswa@unp.ac.id" 
            />
          </div>
          <div className="form-group">
            <label htmlFor="password">Password</label>
            <input 
              type="password" 
              id="password" 
              className="form-input" 
              placeholder="Masukan password..."
              defaultValue="password123"
            />
          </div>
          <div className="login-actions">
            <Button size="lg" fullWidth type="submit">Masuk</Button>
          </div>
          
          <div style={{ marginTop: '16px', fontSize: '13px', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <p><strong>Tips Prototype:</strong></p>
            <p>Gunakan email <code>mahasiswa@...</code> untuk masuk ke tampilan Mahasiswa.</p>
            <p>Gunakan email <code>admin@...</code> untuk masuk ke tampilan Admin JANGKAR.</p>
          </div>
        </form>

        <div className="login-footer">
          <button className="link-button" onClick={() => navigate('/')}>
            Kembali ke Beranda
          </button>
        </div>
      </Card>
    </div>
  );
};

export default Login;
