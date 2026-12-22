import React from 'react';
import { useTheme } from '../hooks/useTheme';
import { Navbar } from '../components/common/Navbar';
import { Footer } from '../components/common/Footer';
import { HeroSection } from '../components/landing/HeroSection';
import { HowItWorks } from '../components/landing/HowItWorks';
import { LatestHomes, LatestLand, LatestStays } from '../components/landing/LatestListings';
import { ForOwners } from '../components/landing/ForOwners';
import { OneAccount } from '../components/landing/OneAccount';
import { GetTheApp } from '../components/landing/GetTheApp';
import { PricingSection } from '../components/landing/PricingSection';
import { ClosingCta } from '../components/landing/ClosingCta';

export const LandingPage = ({ onNavigate = () => {} }) => {
  const { theme, toggleTheme } = useTheme();
  return (
    <div className="landing min-h-screen font-sans">
      <Navbar theme={theme} onToggleTheme={toggleTheme} onNavigate={onNavigate} />
      <main>
        <HeroSection onNavigate={onNavigate} />
        <HowItWorks />
        <LatestStays onNavigate={onNavigate} />
        <LatestHomes onNavigate={onNavigate} />
        <LatestLand onNavigate={onNavigate} />
        <ForOwners onNavigate={onNavigate} />
        <OneAccount onNavigate={onNavigate} />
        <GetTheApp onNavigate={onNavigate} />
        <PricingSection onNavigate={onNavigate} />
        <ClosingCta onNavigate={onNavigate} />
      </main>
      <Footer onNavigate={onNavigate} />
    </div>
  );
};
