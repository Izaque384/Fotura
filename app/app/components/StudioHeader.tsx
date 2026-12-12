import type { ReactNode } from "react";

type Props = {
  title: string;
  description: string;
  info?: ReactNode;
  children?: ReactNode;
};

/** Cabeçalho das páginas de primeiro nível da área do fotógrafo. */
export default function StudioHeader({ title, description, info, children }: Props) {
  return (
    <header className="studio-page-header">
      <div>
        <div className="studio-page-title">
          <h1>{title}</h1>
          {info}
        </div>
        <p>{description}</p>
      </div>
      {children}
    </header>
  );
}
