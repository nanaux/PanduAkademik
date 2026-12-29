import React from 'react';
import { Anchor, ShieldCheck } from 'lucide-react';
import CitationCard from '../citation/CitationCard';
import './ChatMessage.css';

const ChatMessage = ({ message }) => {
  const isUser = message.role === 'user';

  return (
    <div className={`chat-message-row ${isUser ? 'user-row' : 'assistant-row'}`}>
      <div className={`chat-bubble ${isUser ? 'user-bubble' : 'assistant-bubble'}`}>
        
        {/* Profile Header for Assistant */}
        {!isUser && (
          <div className="assistant-message-header">
            <div className="assistant-avatar bg-blue-tint">
              <Anchor size={18} className="text-primary" />
            </div>
            <div className="assistant-meta">
              <span className="assistant-name">JANGKAR</span>
              <span className="assistant-role">Asisten Akademik</span>
            </div>
            {message.citations && message.citations.length > 0 && (
              <div className="verified-badge">
                <ShieldCheck size={14} /> Terverifikasi
              </div>
            )}
          </div>
        )}

        {/* Message Content */}
        <div className="chat-message-content">
          <p>{message.content}</p>
        </div>

        {/* Citations block */}
        {!isUser && message.citations && message.citations.length > 0 && (
          <div className="message-citations">
            {message.citations.map((citation, idx) => (
              <CitationCard key={idx} citation={citation} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default ChatMessage;
