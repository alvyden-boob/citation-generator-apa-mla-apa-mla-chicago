// The site's source-type glyph set: website, book, journal, news, video.
// Drawn on a 24px grid with 1.8px strokes in currentColor, so the icons
// inherit the text colour of whatever they sit in and stay crisp from 16px
// chips up to 44px cards. Used in the workbench's source-type picker and on
// the how-to-cite dataset cards.
export type SourceIconKey = "website" | "book" | "journal" | "news" | "video";

export function SourceTypeIcon({
  kind,
  size = 20,
  className,
}: {
  kind: SourceIconKey;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      className={className}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {kind === "website" && (
        <>
          <rect x="2.5" y="4" width="19" height="16" rx="2.5" />
          <path d="M2.5 8.5h19" />
          <circle cx="5.6" cy="6.25" r="0.95" fill="currentColor" stroke="none" />
          <circle cx="8.6" cy="6.25" r="0.95" fill="currentColor" stroke="none" />
          <rect x="5.5" y="11" width="13" height="5" rx="2.5" fill="var(--tint, #e9d77a)" />
          <path d="M8 13.5h8" strokeWidth={1.4} />
        </>
      )}
      {kind === "book" && (
        <>
          <path d="M12 5.5C10.2 4.2 7.6 3.7 4 3.9v13.6c3.6-.2 6.2.3 8 1.6 1.8-1.3 4.4-1.8 8-1.6V3.9c-3.6-.2-6.2.3-8 1.6Z" />
          <path d="M12 5.5v13.6" />
          <path d="M6.5 8.2c1.4-.1 2.6.1 3.5.5M6.5 11.2c1.4-.1 2.6.1 3.5.5" strokeWidth={1.4} />
          <path d="M14 8.7c.9-.4 2.1-.6 3.5-.5M14 11.7c.9-.4 2.1-.6 3.5-.5" strokeWidth={1.4} />
        </>
      )}
      {kind === "journal" && (
        <>
          <rect x="4.5" y="3" width="15" height="18" rx="2" />
          <path d="M8 3v18" />
          <path d="M11 7h6M11 10h6M11 13h4" strokeWidth={1.4} />
          <path d="M5.8 7h.01M5.8 10h.01" strokeWidth={1.6} />
        </>
      )}
      {kind === "news" && (
        <>
          <path d="M4 5.5h13v13H5.2A1.2 1.2 0 0 1 4 17.3V5.5Z" />
          <path d="M17 9h2.3a.7.7 0 0 1 .7.7v7.3a1.5 1.5 0 0 1-1.5 1.5H17" />
          <path d="M6.5 8.5h5.5M6.5 11.5h8M6.5 14.5h8" strokeWidth={1.4} />
          <rect x="6.2" y="7.2" width="6" height="3" rx="0.8" fill="var(--tint, #e9d77a)" stroke="none" />
        </>
      )}
      {kind === "video" && (
        <>
          <rect x="2.5" y="5" width="19" height="14" rx="2.5" />
          <path d="M10 9.2l5 2.8-5 2.8V9.2Z" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  );
}
