/* Orbit brand mark — gradient / mono / glyph variants (orbit-brand v1) */

const { useId: useOrbitId } = React;

function OrbitMark({
  size = 64,
  variant = "gradient",
  color = "currentColor",
  className = "",
  title = "Orbit",
}) {
  const gid = "orbit-" + useOrbitId().replace(/:/g, "");
  const grad = (
    <linearGradient id={gid} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
      <stop offset="0%" stopColor="var(--orbit-stop-1, #7dd3fc)" />
      <stop offset="52%" stopColor="var(--orbit-stop-2, #a78bfa)" />
      <stop offset="100%" stopColor="var(--orbit-stop-3, #e879f9)" />
    </linearGradient>
  );
  const stroke = variant === "gradient" ? `url(#${gid})` : color;

  if (variant === "glyph") {
    return (
      <svg
        className={"orbit-logo orbit-logo-glyph " + className}
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        role="img"
        aria-label={title}
      >
        <ellipse cx="32" cy="32" rx="22" ry="9" stroke={stroke} strokeWidth="3.5" />
        <circle cx="48" cy="24" r="6" fill={stroke} />
      </svg>
    );
  }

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
      <defs>{variant === "gradient" ? grad : null}</defs>
      <ellipse cx="32" cy="32" rx="27" ry="11.5" stroke={stroke} strokeWidth="1.5" strokeOpacity="0.38" transform="rotate(-22 32 32)" />
      <ellipse cx="32" cy="32" rx="21" ry="9" stroke={stroke} strokeWidth="2" strokeOpacity="0.62" transform="rotate(14 32 32)" />
      <ellipse cx="32" cy="32" rx="15" ry="6.5" stroke={stroke} strokeWidth="2.25" strokeOpacity="0.92" />
      {variant === "gradient" && <circle cx="46" cy="26" r="8" fill="var(--orbit-stop-1, #7dd3fc)" fillOpacity="0.22" />}
      <circle cx="46" cy="26" r="3.25" fill={variant === "gradient" ? "var(--orbit-stop-1, #7dd3fc)" : color} />
      {variant === "gradient" && <circle cx="46" cy="26" r="1.35" fill="#fff" fillOpacity="0.85" />}
    </svg>
  );
}

function OrbitWordmark({ size = 32, variant = "gradient", color = "currentColor", className = "" }) {
  const markPx = Math.round(size * 1.45);
  const useGrad = variant === "gradient";
  return (
    <span className={"orbit-wordmark " + className} style={{ display: "inline-flex", alignItems: "center", gap: size * 0.32, lineHeight: 1 }}>
      <OrbitMark size={markPx} variant={variant} color={color} />
      <span
        className={useGrad ? "orbit-grad-text" : ""}
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 800,
          fontSize: size * 1.05,
          letterSpacing: "-0.04em",
          color: useGrad ? undefined : color,
        }}
      >
        Orbit
      </span>
    </span>
  );
}

function OrbitLockupMono({ size = 14, color = "var(--text)", className = "" }) {
  const markSize = Math.max(16, Math.round(size * 1.6));
  const markVariant = markSize >= 28 ? "gradient" : markSize >= 16 ? "mono" : "glyph";
  return (
    <span className={"orbit-lockup-mono " + className} style={{ display: "inline-flex", alignItems: "center", gap: size * 0.55, color }}>
      <OrbitMark size={markSize} variant={markVariant} color={color} />
      <span
        style={{
          fontFamily: "var(--font-stack)",
          fontWeight: 700,
          fontSize: size,
          letterSpacing: "0.08em",
          textTransform: "uppercase",
        }}
      >
        Orbit
      </span>
    </span>
  );
}

/** @deprecated use OrbitMark — kept for existing callers */
function OrbitLogoIcon({ size = 44, className = "", title = "Orbit", variant }) {
  const v = variant || (size <= 16 ? "glyph" : size < 28 ? "mono" : "gradient");
  return <OrbitMark size={size} variant={v} className={className} title={title} />;
}

function OrbitLogo({ variant = "icon", size, className = "", title = "Orbit" }) {
  if (variant === "wordmark") {
    const w = size || 140;
    return (
      <img
        className={"orbit-logo orbit-logo-wordmark " + className}
        src="/orbit-logo-wordmark.svg"
        width={w}
        height={Math.round(w * (48 / 200))}
        alt={title}
        decoding="async"
        draggable={false}
      />
    );
  }
  if (variant === "lockup") {
    return <OrbitLockupMono size={size || 14} className={className} />;
  }
  const px = size || 44;
  const markVariant = variant === "mono" || variant === "glyph" ? variant : px <= 16 ? "glyph" : px < 28 ? "mono" : "gradient";
  return <OrbitMark size={px} variant={markVariant} className={className} title={title} />;
}

Object.assign(window, { OrbitLogo, OrbitLogoIcon, OrbitMark, OrbitWordmark, OrbitLockupMono });
