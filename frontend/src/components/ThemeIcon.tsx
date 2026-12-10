import { Compass, Rocket, Search, Sparkles, Trees } from "lucide-react";

export interface ThemeIconProps {
  iconName: string;
  size?: number;
  color?: string;
}

export function ThemeIcon({ iconName, size = 20, color }: ThemeIconProps) {
  switch (iconName) {
    case "Rocket":
      return <Rocket size={size} color={color} />;
    case "Trees":
      return <Trees size={size} color={color} />;
    case "Compass":
      return <Compass size={size} color={color} />;
    case "Search":
      return <Search size={size} color={color} />;
    default:
      return <Sparkles size={size} color={color} />;
  }
}
