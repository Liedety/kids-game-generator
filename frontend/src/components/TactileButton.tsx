import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant =
  | "coral"
  | "mint"
  | "sky"
  | "butter"
  | "neutral"
  | "blue"
  | "amber"
  | "emerald"
  | "violet";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  coral: "clay-btn--coral",
  mint: "clay-btn--mint",
  sky: "clay-btn--sky",
  butter: "clay-btn--butter",
  neutral: "clay-btn--neutral",
  blue: "clay-btn--sky",
  emerald: "clay-btn--mint",
  amber: "clay-btn--butter",
  violet: "clay-btn--coral",
};

export interface TactileButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  loading?: boolean;
  children: ReactNode;
}

export function TactileButton({
  variant = "coral",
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
    "clay-btn",
    VARIANT_CLASS[variant],
    size === "sm" ? "clay-btn--sm" : size === "lg" ? "clay-btn--lg" : "",
    fullWidth ? "clay-btn--full" : "",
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
