import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant = "blue" | "amber" | "emerald" | "coral" | "neutral";
export type ButtonSize = "sm" | "md" | "lg";

export interface TactileButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  children: ReactNode;
}

export function TactileButton({
  variant = "blue",
  size = "md",
  fullWidth = false,
  loading = false,
  disabled,
  className = "",
  type = "button",
  children,
  ...rest
}: TactileButtonProps) {
  const classes = [
    "kg-btn",
    `kg-btn--${variant}`,
    size === "sm" ? "kg-btn--sm" : size === "lg" ? "kg-btn--lg" : "",
    fullWidth ? "kg-btn--full" : "",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <button type={type} className={classes} disabled={disabled || loading} {...rest}>
      {children}
    </button>
  );
}
