import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

const EASE = [0.22, 1, 0.36, 1];

/** Rises into view once when scrolled to. Children marked <Reveal.Item> follow one after another. */
export function Reveal({ as = 'div', children, className = '', delay = 0, stagger = 0.08, ...rest }) {
  const reduce = useReducedMotion();
  const Tag = motion[as];
  return (
    <Tag
      className={className}
      initial={reduce ? false : 'hidden'}
      whileInView="shown"
      viewport={{ once: true, margin: '0px 0px -12% 0px' }}
      variants={{
        hidden: { opacity: 0, y: 24 },
        shown: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE, delay, staggerChildren: stagger, delayChildren: delay + 0.1 } },
      }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

function RevealItem({ as = 'div', children, className = '', ...rest }) {
  const Tag = motion[as];
  return (
    <Tag
      className={className}
      variants={{ hidden: { opacity: 0, y: 18 }, shown: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE } } }}
      {...rest}
    >
      {children}
    </Tag>
  );
}

Reveal.Item = RevealItem;
