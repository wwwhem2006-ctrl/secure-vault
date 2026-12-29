import React from 'react';

interface LogoProps {
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
}

export const Logo: React.FC<LogoProps> = ({ size = 'md', showText = true }) => {
  const iconSize = size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
  const textSize = size === 'sm' ? 'text-base' : size === 'lg' ? 'text-2xl' : 'text-lg';

  return (
    <div className="inline-flex items-center gap-2.5 select-none">
      <div className={`${iconSize} relative flex items-center justify-center`}>
        <svg viewBox="0 0 40 40" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-full h-full">
          <defs>
            <linearGradient id="sv-shield-grad" x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#3B82F6" />
              <stop offset="100%" stopColor="#8B5CF6" />
            </linearGradient>
          </defs>
          <path
            d="M20 3L6 8.5V19C6 28.2 12 35.8 20 38C28 35.8 34 28.2 34 19V8.5L20 3Z"
            fill="url(#sv-shield-grad)"
            fillOpacity="0.18"
            stroke="url(#sv-shield-grad)"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <rect
            x="14.5"
            y="18"
            width="11"
            height="8.5"
            rx="2"
            fill="url(#sv-shield-grad)"
          />
          <path
            d="M16.8 18V15.2C16.8 13.43 18.23 12 20 12C21.77 12 23.2 13.43 23.2 15.2V18"
            stroke="#93C5FD"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <circle cx="20" cy="22" r="1.25" fill="#050814" />
        </svg>
      </div>
      {showText && (
        <div className="flex flex-col leading-none">
          <span className={`${textSize} font-bold tracking-tight text-slate-900 dark:text-white`}>
            Secure<span className="text-blue-500">Vault</span>
          </span>
          {size === 'lg' && (
            <span className="text-[10px] uppercase tracking-widest text-slate-400 font-medium mt-0.5">
              Zero-Leak Encryption
            </span>
          )}
        </div>
      )}
    </div>
  );
};
