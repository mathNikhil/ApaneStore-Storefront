import React, { useState, useEffect } from 'react';
import { thumbUrl, heroThumbUrl } from '../../../../utils/thumb';

// <img> that uses the small server-made copy when there is one and falls back
// to the original file if that copy can't be loaded for any reason.
const ThumbImg = ({ src, thumb = true, variant = 'card', onLoad, onError, ...rest }) => {
  const t = thumb ? (variant === 'hero' ? heroThumbUrl(src) : thumbUrl(src)) : null;
  const [failed, setFailed] = useState(false);
  useEffect(() => { setFailed(false); }, [src]);
  const useThumb = !!t && !failed;
  return (
    <img
      {...rest}
      src={useThumb ? t : src}
      onLoad={onLoad}
      onError={(e) => { if (useThumb) setFailed(true); else if (onError) onError(e); }}
    />
  );
};

export default ThumbImg;
