/* Orbit brand mark — inline SVG for crisp scaling on dark UI */

const { useId: useOrbitId } = React;

function OrbitLogoIcon({ size = 44, className = "", title = "Orbit" }) {
  const gid = "orbit-grad-" + useOrbitId().replace(/:/g, "");
  return (
    <svg
      className={"orbit-logo orbit-logo-icon " + className}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={gid} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7dd3fc" />
          <stop offset="52%" stopColor="#a78bfa" />
          <stop offset="100%" stopColor="#e879f9" />
        </linearGradient>
      </defs>
      <ellipse cx="32" cy="32" rx="27" ry="11.5" stroke={`url(#${gid})`} strokeWidth="1.5" strokeOpacity="0.38" transform="rotate(-22 32 32)" />
      <ellipse cx="32" cy="32" rx="21" ry="9" stroke={`url(#${gid})`} strokeWidth="2" strokeOpacity="0.62" transform="rotate(14 32 32)" />
      <ellipse cx="32" cy="32" rx="15" ry="6.5" stroke={`url(#${gid})`} strokeWidth="2.25" strokeOpacity="0.92" />
      <circle cx="46" cy="26" r="8" fill="#7dd3fc" fillOpacity="0.22" />
      <circle cx="46" cy="26" r="3.25" fill="#7dd3fc" />
      <circle cx="46" cy="26" r="1.35" fill="#fff" fillOpacity="0.85" />
    </svg>
  );
}

function OrbitLogo({ variant = "icon", size, className = "", title = "Orbit" }) {
  if (variant === "wordmark") {
    const w = size || 140;
    const h = Math.round(w * (48 / 200));
    return (
      <img
        className={"orbit-logo orbit-logo-wordmark " + className}
        src="/orbit-logo-wordmark.svg"
        width={w}
        height={h}
        alt={title}
        decoding="async"
        draggable={false}
      />
    );
  }
  return <OrbitLogoIcon size={size || 44} className={className} title={title} />;
}

Object.assign(window, { OrbitLogo, OrbitLogoIcon });
