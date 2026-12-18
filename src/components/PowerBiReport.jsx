import { useState } from 'react';

export default function PowerBiReport({ title, src }) {
  const [loadedSrc, setLoadedSrc] = useState(null);
  if (!src.startsWith('https://app.powerbi.com/')) {
    return <p className="empty">This is not a Power BI link. Check .env.local.</p>;
  }
  return (
    <div className="pbi">
      {loadedSrc !== src && (
        <div className="pbi__loading" role="status"><span className="spinner" /> Loading report…</div>
      )}
      <iframe key={src} className="pbi__frame" title={title} src={src} onLoad={() => setLoadedSrc(src)} allowFullScreen referrerPolicy="strict-origin-when-cross-origin" />
    </div>
  );
}