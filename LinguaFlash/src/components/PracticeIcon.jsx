export default function PracticeIcon({ type, className = '' }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {type === 'flash' ? <path d="m13 3-8 10h6l-1 8 9-11h-6l1-7Z" /> : type === 'multipleChoice' ? <><rect x="4" y="4" width="16" height="16" rx="4"/><path d="m8 12 3 3 5-6"/></> : type === 'mixed' ? <><path d="M4 7h3c5 0 5 10 10 10h3M4 17h3c1.5 0 2.6-.9 3.6-2.3M13.4 9.3C14.4 7.9 15.5 7 17 7h3M17 4l3 3-3 3M17 14l3 3-3 3"/></> : <><rect x="3" y="3" width="8" height="18" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="14" y="13" width="7" height="8" rx="2"/></>}
  </svg>;
}
