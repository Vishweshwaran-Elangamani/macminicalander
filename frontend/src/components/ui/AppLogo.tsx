/**
 * MacMiniZ logo: a gradient "Z" badge and the name with a capital Z.
 * Change APP_NAME / APP_SUFFIX to rename the product everywhere.
 */
export const APP_NAME = "MacMini";
export const APP_SUFFIX = "Z";

type Props = {
  size?: "sm" | "md" | "lg";
  onDark?: boolean;
  badgeOnly?: boolean;
};

const sizes = {
  sm: { badge: "h-8 w-8 rounded-xl text-base", text: "text-lg" },
  md: { badge: "h-11 w-11 rounded-2xl text-xl", text: "text-2xl" },
  lg: { badge: "h-16 w-16 rounded-3xl text-3xl", text: "text-5xl" },
};

export function ZBadge({ className = "" }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center bg-gradient-to-br from-brand-purple to-brand-red font-extrabold text-white shadow-md ${className}`}
    >
      Z
    </span>
  );
}

export function AppLogo({ size = "md", onDark = false, badgeOnly = false }: Props) {
  const s = sizes[size];
  return (
    <span className="inline-flex items-center gap-3" aria-label={`${APP_NAME}${APP_SUFFIX}`}>
      <ZBadge className={s.badge} />
      {!badgeOnly && (
        <span className={`${s.text} font-semibold leading-none tracking-tight ${onDark ? "text-white" : "text-brand-navy"}`}>
          {APP_NAME}
          <span className={`font-extrabold ${onDark ? "text-[#f06bc0]" : "text-brand-purple"}`}>
            {APP_SUFFIX}
          </span>
        </span>
      )}
    </span>
  );
}
