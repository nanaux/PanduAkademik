import React from 'react';
import './Skeleton.css';

/* Kerangka abu-abu berkilau selama data dimuat: tata letak tidak melompat,
   dan terasa lebih cepat daripada ikon berputar. */
export function SkeletonCard({ poster = true }) {
  return (
    <div className="sk-card" aria-hidden="true">
      {poster && <div className="sk sk-poster" />}
      <div className="sk sk-line w-40" />
      <div className="sk sk-line w-90 h-lg" />
      <div className="sk sk-line w-75" />
      <div className="sk sk-line w-60" />
    </div>
  );
}

export function SkeletonGrid({ count = 6, poster = true, className = '', label }) {
  return (
    <div className={className} role="status" aria-live="polite" aria-busy="true">
      {label && <span className="sk-sr">{label}</span>}
      {Array.from({ length: count }, (_, i) => <SkeletonCard key={i} poster={poster} />)}
    </div>
  );
}
