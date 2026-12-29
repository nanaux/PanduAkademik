import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Send, Paperclip, CheckCircle } from 'lucide-react';
import TopHeader from '../components/layout/TopHeader';
import ChatMessage from '../components/chat/ChatMessage';
import { initialConversations, mockRefusalMessage } from '../data/conversations';
import './assistant.css';

const Assistant = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q');
  const queryChatId = searchParams.get('chatId');
  const isNew = searchParams.get('new');
  
  const [messages, setMessages] = useState([]);
  const chatIdRef = useRef(queryChatId || null);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const scrollRef = useRef(null);

  // Load chat session if required
  useEffect(() => {
    if (isNew) {
      setMessages([]);
      chatIdRef.current = null;
      setSearchParams({});
      return;
    }
    
    if (queryChatId) {
      const history = JSON.parse(localStorage.getItem('jangkar_chats') || '[]');
      const found = history.find(c => c.id === queryChatId);
      if (found) {
        setMessages(found.messages);
        chatIdRef.current = found.id;
      }
    }
  }, [queryChatId, isNew, setSearchParams]);

  // Save changes to localStorage on message update
  useEffect(() => {
    if (messages.length > 0) {
      const history = JSON.parse(localStorage.getItem('jangkar_chats') || '[]');
      let currentId = chatIdRef.current;
      
      if (!currentId) {
        currentId = 'chat-' + Date.now();
        chatIdRef.current = currentId;
      }
      
      const chatTitle = messages[0].content.substring(0, 25) + (messages[0].content.length > 25 ? "..." : "");
      const existingIndex = history.findIndex(c => c.id === currentId);
      const chatObj = { id: currentId, title: chatTitle, messages };
      
      if (existingIndex >= 0) {
        history[existingIndex] = chatObj;
      } else {
        history.unshift(chatObj);
      }
      
      localStorage.setItem('jangkar_chats', JSON.stringify(history));
      window.dispatchEvent(new Event('jangkar_history_update'));
    }
  }, [messages]);

  useEffect(() => {
    if (initialQuery && messages.length === 0) {
      handleSend(initialQuery);
    }
  }, [initialQuery]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isTyping]);

  const handleSend = (text) => {
    if (!text.trim()) return;
    
    const newUserMsg = { id: Date.now().toString(), role: 'user', content: text };
    setMessages(prev => [...prev, newUserMsg]);
    setInput('');
    setIsTyping(true);

    setTimeout(() => {
      let response;
      if (text.toLowerCase().includes('syarat') || text.toLowerCase().includes('tugas akhir')) {
        response = initialConversations[1];
      } else {
        response = mockRefusalMessage;
      }
      setMessages(prev => [...prev, { ...response, id: (Date.now()+1).toString() }]);
      setIsTyping(false);
    }, 1500);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    handleSend(input);
  };

  const suggestedQuestions = [
    "Bagaimana syarat yudisium?",
    "Apa persyaratan tugas akhir?",
    "Kapan jadwal wisuda?",
    "Bagaimana prosedur PKL?"
  ];

  return (
    <div className="assistant-page">
      <TopHeader 
        title="JANGKAR Assistant" 
        action={
          <div className="system-status">
            <span className="status-dot"></span>
            Sistem aktif
          </div>
        }
      />

      <div className="chat-workspace">
        <div className="chat-history" ref={scrollRef}>
          {messages.length === 0 ? (
            <div className="welcome-state">
              <div className="welcome-logo">JANGKAR</div>
              <p className="welcome-subtitle" style={{ marginTop: '16px' }}>Ajukan pertanyaan seputar layanan dan aturan akademik kampus.</p>
              
              <div className="trust-badges">
                <span className="trust-badge"><CheckCircle size={14} /> Dokumen Resmi</span>
                <span className="trust-badge"><CheckCircle size={14} /> Sumber Terverifikasi</span>
                <span className="trust-badge"><CheckCircle size={14} /> Universitas Validitas</span>
              </div>

              <div className="welcome-suggestions">
                <h3 className="welcome-suggestions-title">Pertanyaan yang sering diajukan</h3>
                <div className="welcome-suggestions-grid">
                  {suggestedQuestions.map((q, idx) => (
                    <button 
                      key={idx} 
                      className="welcome-suggestion-btn"
                      onClick={() => handleSend(q)}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            messages.map(msg => <ChatMessage key={msg.id} message={msg} />)
          )}
          
          {isTyping && (
            <div className="typing-indicator-row">
              <div className="typing-indicator">
                <span></span><span></span><span></span>
              </div>
            </div>
          )}
          <div className="chat-spacer"></div>
        </div>

        <div className="chat-input-wrapper">
          <div className="chat-input-area">
            <form className="chat-input-form" onSubmit={handleSubmit}>
            <button 
              type="button" 
              className="attachment-btn" 
              title="Lampirkan File (Opsional)"
              onClick={() => alert('Fitur unggah dokumen sedang dalam tahap pengembangan.')}
            >
              <Paperclip size={20} />
            </button>
            <input
              type="text"
              className="chat-input"
              placeholder="Tanyakan sesuatu tentang akademik..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={isTyping}
            />
            <button 
              type="submit" 
              className="chat-submit-btn"
              disabled={isTyping}
            >
              <Send size={18} />
            </button>
          </form>
          <div className="chat-disclaimer">
            JANGKAR hanya menjawab berdasarkan dokumen resmi yang terverifikasi.
          </div>
        </div>
        </div>
      </div>
    </div>
  );
};

export default Assistant;
