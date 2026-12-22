import React from 'react';

/** A real screen from the Android app, in a plain phone frame. */
export const AppScreen = ({ name, alt, className = '' }) => (
  <div className={`overflow-hidden rounded-[1.5rem] border-[5px] sm:rounded-[2rem] sm:border-[6px] border-[#1A1A17] bg-[#1A1A17] shadow-2xl dark:border-[#3A3A36] ${className}`}>
    <img src={`/images/app/${name}.webp`} alt={alt} width="390" height="771" loading="lazy" className="block h-auto w-full rounded-[1.1rem] sm:rounded-[1.6rem]" />
  </div>
);
