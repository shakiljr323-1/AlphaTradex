import React, { useId } from 'react';

interface ExchangerBrandLogoProps {
  assetId: string;
  size?: 'sm' | 'md';
}

export const ExchangerBrandLogo: React.FC<ExchangerBrandLogoProps> = ({
  assetId,
  size = 'md',
}) => {
  const uid = useId().replace(/:/g, '');
  const boxClass = size === 'sm' ? 'w-8 h-8 rounded-lg' : 'w-10 h-10 rounded-xl';
  const svgClass = size === 'sm' ? 'w-8 h-8' : 'w-10 h-10';

  const renderSvg = () => {
    switch (assetId) {
      case 'skrill':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill={`url(#skrill_bg_${uid})`} />
            <text
              x="20"
              y="24.5"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Outfit, Plus Jakarta Sans, sans-serif"
              fontWeight="800"
              fontSize="11.5"
              letterSpacing="-0.4"
            >
              Skrill
            </text>
            <path
              d="M9 28.5C15 30.8 25 30.8 31 28.5"
              stroke="#F5D0FE"
              strokeWidth="1.6"
              strokeLinecap="round"
              opacity="0.7"
            />
            <defs>
              <linearGradient id={`skrill_bg_${uid}`} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                <stop stopColor="#9B2675" />
                <stop offset="1" stopColor="#65164C" />
              </linearGradient>
            </defs>
          </svg>
        );

      case 'neteller':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#112412" />
            <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="9.25" stroke="#83BA3B" strokeOpacity="0.45" strokeWidth="1.5" />
            <path
              d="M11 28L14.8 12H19.4L23.4 21.8L25.8 12H29.8L26 28H21.5L17.4 18.1L15 28H11Z"
              fill="#83BA3B"
            />
            <path d="M27.2 12H30.5L29.6 15.6H26.3L27.2 12Z" fill="#B7E868" />
          </svg>
        );

      case 'paypal':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#F8FAFC" />
            <path
              d="M15.4 9.5H23.1C27.2 9.5 29.4 11.5 28.7 15.6C28 19.9 25 22.1 20.7 22.1H17.6L16.3 29.6H11.8L15.4 9.5Z"
              fill="#003087"
            />
            <path
              d="M18.6 13.8H25.1C28.6 13.8 30.4 15.6 29.8 19C29.2 22.6 26.6 24.5 23 24.5H20.3L19.2 31H15.2L18.6 13.8Z"
              fill="#009CDE"
            />
            <path
              d="M18.6 13.8H25.1C26.7 13.8 27.9 14.2 28.6 15C28.7 15.2 28.7 15.4 28.7 15.6C28 19.9 25 22.1 20.7 22.1H17.6L17.1 24.8L18.6 13.8Z"
              fill="#012169"
            />
          </svg>
        );

      case 'payoneer':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#111827" />
            <circle cx="20" cy="20" r="11" stroke={`url(#payoneer_ring_1_${uid})`} strokeWidth="4.2" />
            <path
              d="M20 9A11 11 0 0 1 31 20"
              stroke={`url(#payoneer_ring_2_${uid})`}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <path
              d="M31 20A11 11 0 0 1 20 31"
              stroke={`url(#payoneer_ring_3_${uid})`}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <path
              d="M20 31A11 11 0 0 1 9 20"
              stroke={`url(#payoneer_ring_4_${uid})`}
              strokeWidth="4.2"
              strokeLinecap="round"
            />
            <defs>
              <linearGradient id={`payoneer_ring_1_${uid}`} x1="9" y1="9" x2="31" y2="31" gradientUnits="userSpaceOnUse">
                <stop stopColor="#FF4800" />
                <stop offset="0.5" stopColor="#FFD000" />
                <stop offset="1" stopColor="#00C4FF" />
              </linearGradient>
              <linearGradient id={`payoneer_ring_2_${uid}`} x1="20" y1="9" x2="31" y2="20" gradientUnits="userSpaceOnUse">
                <stop stopColor="#FF4800" />
                <stop offset="1" stopColor="#FFB800" />
              </linearGradient>
              <linearGradient id={`payoneer_ring_3_${uid}`} x1="31" y1="20" x2="20" y2="31" gradientUnits="userSpaceOnUse">
                <stop stopColor="#22C55E" />
                <stop offset="1" stopColor="#06B6D4" />
              </linearGradient>
              <linearGradient id={`payoneer_ring_4_${uid}`} x1="20" y1="31" x2="9" y2="20" gradientUnits="userSpaceOnUse">
                <stop stopColor="#3B82F6" />
                <stop offset="1" stopColor="#A855F7" />
              </linearGradient>
            </defs>
          </svg>
        );

      case 'wise':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#9FE870" />
            <path
              d="M15.8 11H28.8L22.3 30H18.1L23.1 15.2H17.3L19.4 18.8L13.1 22.8H21.2L20 26.2H8.5L14.9 19.6L11.7 14.5L15.8 11Z"
              fill="#163300"
            />
          </svg>
        );

      case 'usdt-trc20':
      case 'usdt-erc20': {
        const isTrc = assetId === 'usdt-trc20';
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#26A17B" />
            <path
              d="M11.5 11.5H28.5V15.4H22.2V18.3C26.4 18.5 29.5 19.4 29.5 20.6C29.5 21.8 26.4 22.7 22.2 22.9V30H17.8V22.9C13.6 22.7 10.5 21.8 10.5 20.6C10.5 19.4 13.6 18.5 17.8 18.3V15.4H11.5V11.5Z"
              fill="#FFFFFF"
            />
            <ellipse cx="20" cy="20.4" rx="7.6" ry="1.45" fill="#26A17B" />
            <rect x="17.8" y="18.6" width="4.4" height="3.1" fill="#FFFFFF" />
            <circle cx="32.5" cy="32.5" r="6.5" fill={isTrc ? '#EB0029' : '#627EEA'} stroke="#080D19" strokeWidth="1.5" />
            {isTrc ? (
              <path d="M29.4 30.2L35.6 31.3L31.7 36.1L29.4 30.2Z" fill="#FFFFFF" />
            ) : (
              <path d="M32.5 28.4L35 32.5L32.5 34L30 32.5L32.5 28.4ZM32.5 34.7L35 33.2L32.5 36.6L30 33.2L32.5 34.7Z" fill="#FFFFFF" />
            )}
          </svg>
        );
      }

      case 'btc':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#F7931A" />
            <g transform="rotate(11 20 20)">
              <path
                d="M17.2 9.5H19.6V12.5H21.7V9.5H24.1V12.6C26.7 13.1 28.3 14.7 28 17.1C27.8 18.8 26.8 19.8 25.3 20.3C27.3 20.9 28.4 22.3 28.1 24.7C27.7 27.6 25.5 28.8 22.2 29V32H19.8V29.1H17.7V32H15.3V29H12.2V26.5H14.2C14.8 26.5 15.1 26.1 15.1 25.5V15.4C15.1 14.8 14.8 14.4 14.1 14.4H12.2V12.1H17.2V9.5ZM18.4 15.2V19.3H21.5C23.1 19.3 24.2 18.6 24.2 17.2C24.2 15.9 23.1 15.2 21.5 15.2H18.4ZM18.4 21.6V26.2H22C23.9 26.2 24.9 25.4 24.9 23.9C24.9 22.4 23.9 21.6 22 21.6H18.4Z"
                fill="#FFFFFF"
              />
            </g>
          </svg>
        );

      case 'eth':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#627EEA" />
            <path d="M20 7.5V16.8L27.8 20.3L20 7.5Z" fill="#FFFFFF" fillOpacity="0.65" />
            <path d="M20 7.5L12.2 20.3L20 16.8V7.5Z" fill="#FFFFFF" />
            <path d="M20 26.1V32.5L27.8 21.8L20 26.1Z" fill="#FFFFFF" fillOpacity="0.65" />
            <path d="M20 32.5V26.1L12.2 21.8L20 32.5Z" fill="#FFFFFF" />
            <path d="M20 24.6L27.8 20.3L20 16.8V24.6Z" fill="#FFFFFF" fillOpacity="0.28" />
            <path d="M12.2 20.3L20 24.6V16.8L12.2 20.3Z" fill="#FFFFFF" fillOpacity="0.62" />
          </svg>
        );

      case 'sol':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0B0F1A" />
            <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="9.25" stroke="#14F195" strokeOpacity="0.3" strokeWidth="1.5" />
            <path d="M12.8 25.1L15.3 22.6H29.4L26.9 25.1H12.8Z" fill={`url(#sol_grad_${uid})`} />
            <path d="M12.8 14.2L15.3 11.7H29.4L26.9 14.2H12.8Z" fill={`url(#sol_grad_${uid})`} />
            <path d="M26.9 19.6L29.4 17.1H15.3L12.8 19.6H26.9Z" fill={`url(#sol_grad_${uid})`} />
            <path d="M12.8 25.1L15.3 27.6H29.4L26.9 25.1H12.8Z" fill={`url(#sol_grad_${uid})`} opacity="0.9" />
            <path d="M12.8 14.2L15.3 16.7H29.4L26.9 14.2H12.8Z" fill={`url(#sol_grad_${uid})`} opacity="0.9" />
            <path d="M26.9 19.6L29.4 22.1H15.3L12.8 19.6H26.9Z" fill={`url(#sol_grad_${uid})`} opacity="0.9" />
            <defs>
              <linearGradient id={`sol_grad_${uid}`} x1="12" y1="28" x2="29" y2="11" gradientUnits="userSpaceOnUse">
                <stop stopColor="#00FFA3" />
                <stop offset="0.5" stopColor="#03E1FF" />
                <stop offset="1" stopColor="#DC1FFF" />
              </linearGradient>
            </defs>
          </svg>
        );

      case 'bnb':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#F3BA2F" />
            <path
              d="M20 9.5L25.4 14.9L23.2 17.1L20 13.9L16.8 17.1L14.6 14.9L20 9.5ZM11.7 17.8L13.9 20L11.7 22.2L9.5 20L11.7 17.8ZM28.3 17.8L30.5 20L28.3 22.2L26.1 20L28.3 17.8ZM20 17.2L22.8 20L20 22.8L17.2 20L20 17.2ZM20 30.5L14.6 25.1L16.8 22.9L20 26.1L23.2 22.9L25.4 25.1L20 30.5Z"
              fill="#FFFFFF"
            />
          </svg>
        );

      case 'amazon-gc':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#131921" />
            <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="9.25" stroke="#FF9900" strokeOpacity="0.35" strokeWidth="1.5" />
            <text
              x="20"
              y="23"
              textAnchor="middle"
              fill="#FFFFFF"
              fontFamily="Outfit, Plus Jakarta Sans, sans-serif"
              fontWeight="800"
              fontSize="20"
            >
              a
            </text>
            <path
              d="M10.5 27.2C15.5 31 23.5 31.2 29.2 27.6"
              stroke="#FF9900"
              strokeWidth="2.3"
              strokeLinecap="round"
            />
            <path
              d="M26.6 26.2L30.2 27.3L28.7 30.8"
              stroke="#FF9900"
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        );

      case 'apple-gc':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill={`url(#apple_bg_${uid})`} />
            <path
              d="M24.9 20.5C24.9 18.1 26.8 16.9 26.9 16.8C25.8 15.2 24.1 15 23.5 14.9C22.1 14.8 20.7 15.8 20 15.8C19.3 15.8 18.1 14.9 16.9 15C15.3 15 13.8 15.9 13 17.3C11.3 20.2 12.6 24.5 14.2 26.8C15 28 16 29.3 17.2 29.2C18.4 29.2 18.9 28.4 20.3 28.4C21.7 28.4 22.1 29.2 23.4 29.2C24.7 29.2 25.5 28 26.3 26.8C27.2 25.5 27.6 24.2 27.6 24.1C27.6 24.1 24.9 23.1 24.9 20.5Z"
              fill="#FFFFFF"
            />
            <path
              d="M22.5 13.3C23.2 12.4 23.6 11.2 23.5 10C22.4 10.1 21.1 10.7 20.4 11.6C19.7 12.4 19.2 13.6 19.4 14.8C20.6 14.9 21.8 14.2 22.5 13.3Z"
              fill="#FFFFFF"
            />
            <defs>
              <linearGradient id={`apple_bg_${uid}`} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                <stop stopColor="#334155" />
                <stop offset="1" stopColor="#0F172A" />
              </linearGradient>
            </defs>
          </svg>
        );

      case 'steam-gc':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill={`url(#steam_bg_${uid})`} />
            <circle cx="24.5" cy="15.8" r="5.2" stroke="#FFFFFF" strokeWidth="2.4" />
            <circle cx="24.5" cy="15.8" r="2.1" fill="#FFFFFF" />
            <circle cx="15.6" cy="25.2" r="3.9" stroke="#FFFFFF" strokeWidth="2.2" />
            <circle cx="15.6" cy="25.2" r="1.4" fill="#FFFFFF" />
            <path d="M18.6 22.8L22.2 19.5" stroke="#FFFFFF" strokeWidth="3.2" strokeLinecap="round" />
            <path d="M7.5 21.6L13.3 24" stroke="#FFFFFF" strokeWidth="3.4" strokeLinecap="round" />
            <defs>
              <linearGradient id={`steam_bg_${uid}`} x1="20" y1="0" x2="20" y2="40" gradientUnits="userSpaceOnUse">
                <stop stopColor="#122136" />
                <stop offset="0.6" stopColor="#1B4870" />
                <stop offset="1" stopColor="#266E9E" />
              </linearGradient>
            </defs>
          </svg>
        );

      case 'google-play-gc':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0F172A" />
            <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="9.25" stroke="#FFFFFF" strokeOpacity="0.12" strokeWidth="1.5" />
            <path d="M12.2 10.6C11.9 11 11.7 11.5 11.7 12.2V27.8C11.7 28.5 11.9 29 12.2 29.4L21.5 20L12.2 10.6Z" fill="#4285F4" />
            <path d="M24.7 16.8L14.1 10.7C13.3 10.2 12.6 10.2 12.2 10.6L21.5 20L24.7 16.8Z" fill="#34A853" />
            <path d="M24.7 23.2L21.5 20L12.2 29.4C12.6 29.8 13.3 29.8 14.1 29.3L24.7 23.2Z" fill="#EA4335" />
            <path d="M29.4 19.5L24.7 16.8L21.5 20L24.7 23.2L29.4 20.5C30.2 20 30.2 19.9 29.4 19.5Z" fill="#FBBC04" />
          </svg>
        );

      case 'razer-gold-gc':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0A0F0A" />
            <circle cx="20" cy="20" r="12.5" fill={`url(#razer_gold_coin_${uid})`} />
            <circle cx="20" cy="20" r="9.4" fill="#0A120A" />
            <path
              d="M20 13.2L25.4 16.6L23.1 22.8L20 26.2L16.9 22.8L14.6 16.6L20 13.2Z"
              stroke="#44D62C"
              strokeWidth="1.9"
              strokeLinejoin="round"
            />
            <circle cx="20" cy="19.5" r="2.2" fill="#FACC15" />
            <defs>
              <linearGradient id={`razer_gold_coin_${uid}`} x1="8" y1="8" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                <stop stopColor="#FDE047" />
                <stop offset="0.5" stopColor="#F59E0B" />
                <stop offset="1" stopColor="#B45309" />
              </linearGradient>
            </defs>
          </svg>
        );

      case 'virtual-card':
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill="#0F172A" />
            <rect x="0.75" y="0.75" width="38.5" height="38.5" rx="9.25" stroke="#FBBF24" strokeOpacity="0.4" strokeWidth="1.5" />
            <circle cx="15.8" cy="17.2" r="6.4" fill="#EB001B" />
            <circle cx="24.2" cy="17.2" r="6.4" fill="#F79E1B" />
            <path d="M20 12.1A6.4 6.4 0 0 0 20 22.3A6.4 6.4 0 0 0 20 12.1Z" fill="#FF5F00" />
            <text
              x="20"
              y="32"
              textAnchor="middle"
              fill="#F8FAFC"
              fontFamily="Outfit, Plus Jakarta Sans, sans-serif"
              fontWeight="800"
              fontStyle="italic"
              fontSize="8.2"
              letterSpacing="0.8"
            >
              VISA
            </text>
          </svg>
        );

      case 'local-bank-mobile':
      default:
        return (
          <svg viewBox="0 0 40 40" className={svgClass} fill="none" aria-hidden="true">
            <rect width="40" height="40" rx="10" fill={`url(#bank_bg_${uid})`} />
            <path d="M9.5 16L20 10L30.5 16H9.5Z" fill="#ECFDF5" />
            <rect x="11.5" y="18" width="2.6" height="8.5" rx="0.8" fill="#ECFDF5" />
            <rect x="18.7" y="18" width="2.6" height="8.5" rx="0.8" fill="#ECFDF5" />
            <rect x="25.9" y="18" width="2.6" height="8.5" rx="0.8" fill="#ECFDF5" />
            <rect x="9.5" y="27.5" width="21" height="2.4" rx="1" fill="#FDE68A" />
            <defs>
              <linearGradient id={`bank_bg_${uid}`} x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
                <stop stopColor="#059669" />
                <stop offset="1" stopColor="#065F46" />
              </linearGradient>
            </defs>
          </svg>
        );
    }
  };

  return (
    <span
      className={`${boxClass} inline-flex items-center justify-center shrink-0 overflow-hidden shadow-md ring-1 ring-white/10`}
    >
      {renderSvg()}
    </span>
  );
};
