import React from 'react';

/** A real link, so it can be copied or opened in a new tab, that switches pages without a reload. */
export const PublicLink = ({ href, onNavigate, ...props }) => (
  <a
    href={href}
    onClick={(event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      onNavigate(href);
    }}
    {...props}
  />
);
