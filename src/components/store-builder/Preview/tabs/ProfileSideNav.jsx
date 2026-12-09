import React, { useState, useEffect } from 'react';
import { profilePagePath } from '../../../../utils/profilePages';

// Left-hand navigation for the store's Profile area (desktop) and a burger menu (mobile).
// Lists every store page that has content, then "My Profile" (the customer's own account).
const ProfileSideNav = ({ pages, activeSlug, onOpenPage, onOpenAccount, colors = {}, fonts = {} }) => {
  const [open, setOpen] = useState(false);
  useEffect(() => { setOpen(false); }, [activeSlug]);
  if (!pages || pages.length === 0) return null;

  const primary = colors.primary || '#25D366';
  const text = { color: colors.fontBody, fontFamily: fonts.body || 'Inter' };
  const surface = { backgroundColor: colors.background || '#FFFFFF' };
  const currentLabel = activeSlug ? ((pages.find((p) => p.slug === activeSlug) || {}).title || 'Store page') : 'My Profile';

  const item = (key, icon, label, active, href, onClick) => (
    <a key={key} href={href} aria-current={active ? 'page' : undefined}
      onClick={(e) => { e.preventDefault(); setOpen(false); onClick(); }}
      className="flex items-center gap-3 px-3 py-3 rounded-xl text-sm transition-colors hover:bg-black/5"
      style={{ ...text, backgroundColor: active ? primary + '1f' : undefined, color: active ? primary : text.color, fontWeight: active ? 600 : 400 }}>
      <span className="material-symbols-outlined text-xl">{icon}</span>
      <span className="flex-1">{label}</span>
      {active && <span className="material-symbols-outlined text-base">chevron_right</span>}
    </a>
  );

  const links = (
    <>
      {pages.map((pg) => item(pg.id, pg.icon, pg.title, activeSlug === pg.slug, profilePagePath(pg.slug), () => onOpenPage(pg.slug)))}
      <div className="my-2 border-t" style={{ borderColor: colors.secondary || '#e0e3e6' }} />
      {item('account', 'person', 'My Profile', !activeSlug, '/profile', onOpenAccount)}
    </>
  );

  return (
    <>
      {/* Desktop / tablet: side navigation */}
      <aside className="hidden md:block w-64 shrink-0 sticky" style={{ top: 'calc(var(--store-sticky-top, 0px) + 16px)' }}>
        <nav aria-label="Profile and store pages" className="rounded-2xl border p-2" style={surface}>{links}</nav>
      </aside>

      {/* Mobile: burger menu */}
      <div className="md:hidden mb-4 relative">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="profile-menu"
          className="w-full flex items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm font-semibold"
          style={{ ...surface, color: colors.fontHeader, fontFamily: fonts.body || 'Inter' }}>
          <span className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined">{open ? 'close' : 'menu'}</span>
            <span className="truncate">{currentLabel}</span>
          </span>
          <span className="material-symbols-outlined text-base">{open ? 'expand_less' : 'expand_more'}</span>
        </button>
        {open && (
          <nav id="profile-menu" aria-label="Profile and store pages" className="absolute left-0 right-0 mt-2 rounded-xl border p-2 shadow-lg z-30" style={surface}>{links}</nav>
        )}
      </div>
    </>
  );
};

export default ProfileSideNav;
