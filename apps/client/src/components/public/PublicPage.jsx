import React, { useEffect } from 'react';
import { useTheme } from '../../hooks/useTheme';
import { Footer } from '../common/Footer';
import { Navbar } from '../common/Navbar';

/** Header, footer and tab title for every page that needs no sign-in. */
export const PublicPage = ({ title, onNavigate, children }) => {
  const { theme, toggleTheme } = useTheme();
  useEffect(() => {
    if (!title) return undefined;
    const before = document.title;
    document.title = `${title} | JPTL`;
    return () => { document.title = before; };
  }, [title]);
  return (
    <div className="landing flex min-h-screen flex-col font-sans">
      <Navbar theme={theme} onToggleTheme={toggleTheme} onNavigate={onNavigate} />
      <main className="flex-1">{children}</main>
      <Footer onNavigate={onNavigate} />
    </div>
  );
};
