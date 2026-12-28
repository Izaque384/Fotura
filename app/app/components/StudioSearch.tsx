import type { ComponentProps } from "react";

export default function StudioSearch({className, ...props}: ComponentProps<"input">) {
  return (
    <label className="studio-search">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m16 16 5 5" />
      </svg>
      <input type="search" className={className} {...props} />
    </label>
  );
}
