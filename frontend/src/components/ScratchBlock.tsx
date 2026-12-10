import type { ReactNode } from "react";

export type ScratchTone = "blue" | "amber" | "emerald";

export interface ScratchBlockProps {
  step: number;
  title: string;
  subtitle?: string;
  tone: ScratchTone;
  icon?: ReactNode;
  children: ReactNode;
}

export function ScratchBlock({
  step,
  title,
  subtitle,
  tone,
  icon,
  children,
}: ScratchBlockProps) {
  return (
    <section className="kg-scratch-block">
      <header className={`kg-scratch-header kg-scratch-header--${tone}`}>
        <span className="kg-scratch-step">{step}</span>
        {icon}
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: "16px", lineHeight: 1.2 }}>{title}</div>
          {subtitle && (
            <div style={{ fontSize: "12px", fontWeight: 600, opacity: 0.92 }}>{subtitle}</div>
          )}
        </div>
      </header>
      <div className="kg-scratch-body">{children}</div>
    </section>
  );
}
