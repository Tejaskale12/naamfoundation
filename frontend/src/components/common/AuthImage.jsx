import React, { useEffect, useState } from 'react';
import { getPhotoUrl } from '../../services/api';

// Shows a private photo. "src" is the photo name saved in the database.
export default function AuthImage({ src, alt, className = '' }) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let current = true;
    setUrl('');
    setFailed(false);
    getPhotoUrl(src).then((value) => current && setUrl(value)).catch(() => current && setFailed(true));
    return () => { current = false; };
  }, [src]);

  if (!url) {
    return (
      <span className={`flex items-center justify-center bg-slate-100 text-[10px] text-slate-400 ${className}`}>
        {failed ? 'Photo not available' : 'Loading...'}
      </span>
    );
  }
  return <img src={url} alt={alt} className={className} />;
}
