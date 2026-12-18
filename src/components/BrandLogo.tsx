export function BrandLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="36" height="36" rx="9" fill="#1B6B46" />
      <path
        d="M18 8C13.5 11.2 11 15.6 11 20.2C11 24.5 14.1 27.5 18 28C21.9 27.5 25 24.5 25 20.2C25 15.6 22.5 11.2 18 8Z"
        fill="#FAFBF9"
        fillOpacity="0.95"
      />
      <path
        d="M18 11.5V26.5M18 17.5L22.2 14.2M18 21.5L13.8 18.2"
        stroke="#1B6B46"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
