import React, { useEffect, useState } from 'react';
import { getConsent, setConsent } from '../utils/consent';

// Asks the visitor once. "Privacy choices" in the store footer opens it again so they can change their mind.
export default function ConsentBanner({ buttonColor = '#25D366', buttonLabelColor = '#ffffff' }) {
  const [open, setOpen] = useState(() => getConsent() === null);

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener('ae-open-consent', show);
    return () => window.removeEventListener('ae-open-consent', show);
  }, []);

  if (!open) return null;
  const choose = (v) => { setConsent(v); setOpen(false); };
  const current = getConsent();
  return (
    <div role="dialog" aria-label="Privacy choice" className="fixed left-3 right-3 bottom-24 md:left-auto md:right-6 md:bottom-6 md:max-w-sm z-[60] rounded-2xl bg-white shadow-[0_8px_30px_rgba(0,0,0,0.18)] border border-[#e0e3e6] p-4" style={{ color: '#191c1e' }}>
      <p className="text-[13px] font-semibold mb-1">Help this shop improve</p>
      <p className="text-[12px] leading-relaxed text-[#556067] mb-3">
        We count visits without knowing who you are. May we also see which pages you open and how long you stay? We never see your name, phone number or what you type.
      </p>
      <div className="flex gap-2">
        <button onClick={() => choose('yes')} className="flex-1 rounded-xl py-2 text-[13px] font-semibold" style={{ backgroundColor: buttonColor, color: buttonLabelColor }}>
          {current === 'yes' ? 'Keep allowing' : 'Allow'}
        </button>
        <button onClick={() => choose('no')} className="flex-1 rounded-xl py-2 text-[13px] font-semibold border border-[#d6dade] text-[#191c1e] bg-white">
          {current === 'no' ? 'Keep it off' : 'No thanks'}
        </button>
      </div>
    </div>
  );
}
