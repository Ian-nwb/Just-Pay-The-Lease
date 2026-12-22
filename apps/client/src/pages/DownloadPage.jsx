import React from 'react';
import { Download } from 'lucide-react';
import { AppScreen } from '../components/landing/AppScreen';
import { PublicPage } from '../components/public/PublicPage';
import { APK_URL } from '../utils/mobileApp';

const STEPS = [
  ['Download the app', 'Your browser may say this type of file can harm your phone. It says that about every app from outside Google Play. Tap Download anyway.'],
  ['Open the file', 'Tap the finished download, or find JPTL.apk in your Downloads.'],
  ['Allow the install', 'If Android asks, open Settings, allow your browser to install apps, then go back and tap Install.'],
  ['Sign in', 'Use the same email and password as the website.'],
];

/** Where people get the Android app until it's on Google Play. */
export const DownloadPage = ({ onNavigate }) => (
  <PublicPage title="Download the app" onNavigate={onNavigate}>
    <div className="mx-auto max-w-6xl px-4 pb-16 pt-10 sm:px-6 lg:px-8 lg:pt-16">
      <div className="grid gap-12 lg:grid-cols-[1.2fr_1fr] lg:gap-20">
        <div>
          <h1 className="font-grotesk text-[clamp(2.25rem,5vw,3.75rem)] font-semibold leading-[1.03] tracking-[-0.035em] text-[var(--l-ink)] [text-wrap:balance]">
            JPTL for Android
          </h1>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-[var(--l-muted)]">
            It isn’t on Google Play yet, so you install it from here.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-8">
            <div>
              <a href={APK_URL} className="landing-cta"><Download className="h-4 w-4" aria-hidden="true" /> Download for Android</a>
              <p className="mt-3 text-sm text-[var(--l-muted)]">About 40 MB. Needs Android 7 or newer.</p>
            </div>
            <div className="hidden items-center gap-4 lg:flex">
              <img src="/images/app/qr.svg" alt="QR code that downloads the app" width="112" height="112" className="h-28 w-28 rounded-xl bg-white p-1.5" />
              <p className="max-w-[9rem] text-sm leading-relaxed text-[var(--l-muted)]">On a computer? Scan this with your phone.</p>
            </div>
          </div>

          <h2 className="mt-14 font-grotesk text-2xl font-semibold tracking-tight text-[var(--l-ink)]">How to install it</h2>
          <ol className="mt-6 space-y-6">
            {STEPS.map(([title, text], index) => (
              <li key={title} className="flex gap-4">
                <span aria-hidden="true" className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--l-accent-soft)] text-sm font-semibold text-[var(--l-accent)]">{index + 1}</span>
                <div className="max-w-lg pt-1">
                  <h3 className="font-semibold text-[var(--l-ink)]">{title}</h3>
                  <p className="mt-1 leading-relaxed text-[var(--l-muted)]">{text}</p>
                </div>
              </li>
            ))}
          </ol>

          <h2 className="mt-14 font-grotesk text-2xl font-semibold tracking-tight text-[var(--l-ink)]">Good to know</h2>
          <ul className="mt-4 max-w-lg space-y-3 leading-relaxed text-[var(--l-muted)]">
            <li><strong className="font-semibold text-[var(--l-ink)]">Had version 0.1.0?</strong> Uninstall it first, or Android won’t install this one. Your account stays as it is.</li>
            <li><strong className="font-semibold text-[var(--l-ink)]">Updates:</strong> the app doesn’t update by itself. Come back here for the newest version.</li>
            <li><strong className="font-semibold text-[var(--l-ink)]">On iPhone?</strong> There’s no iPhone app yet. JPTL works in Safari.</li>
          </ul>
        </div>

        <AppScreen name="resident" alt="The app’s home screen for a resident: the rent due, a repair in progress and building news" className="mx-auto h-fit w-full max-w-[19rem] lg:sticky lg:top-24" />
      </div>
    </div>
  </PublicPage>
);
