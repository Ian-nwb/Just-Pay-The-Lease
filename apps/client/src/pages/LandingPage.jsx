import React from 'react';
import { useTheme } from '../hooks/useTheme';
import { useScrollReveal } from '../hooks/useScrollReveal';
import { Navbar } from '../components/common/Navbar';
import { Footer } from '../components/common/Footer';
import { Features } from '../components/landing/Features';
import { HeroSection } from '../components/landing/HeroSection';
import { LatestHomes, LatestLand } from '../components/landing/LatestListings';
import { PricingSection } from '../components/landing/PricingSection';
import { RoleBreakdown } from '../components/landing/RoleBreakdown';

export const LandingPage = ({ onNavigate = () => {} }) => {
  const { theme, toggleTheme } = useTheme();
  useScrollReveal();
  return (
    <div className="landing min-h-screen font-sans">
      <Navbar theme={theme} onToggleTheme={toggleTheme} onNavigate={onNavigate} />
      <HeroSection onListLand={() => onNavigate('/register')} onFindLand={() => onNavigate('/land')} onFindHome={() => onNavigate('/homes')} />
      <LatestLand onNavigate={onNavigate} />
      <LatestHomes onNavigate={onNavigate} />
      <Features />
      <RoleBreakdown onOpenLogin={() => onNavigate('/register')} />
      <PricingSection onNavigate={onNavigate} />
      <Footer onNavigate={onNavigate} />
    </div>
  );
};
