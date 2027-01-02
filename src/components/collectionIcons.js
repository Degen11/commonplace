import {
  FolderOpen, Heart, Bookmark, Star, Flame, Zap, Lightbulb, BookOpen,
  Coffee, Music, Feather, Leaf, Globe, Mountain, GraduationCap, Rocket,
  Quote, Compass, Crown, Gem,
} from "lucide-react";

// Collection icons: the sidebar's picker, and every place a collection is listed
export const ICON_OPTIONS = [
  { name: "FolderOpen", Component: FolderOpen },
  { name: "Bookmark", Component: Bookmark },
  { name: "Heart", Component: Heart },
  { name: "Star", Component: Star },
  { name: "Flame", Component: Flame },
  { name: "Zap", Component: Zap },
  { name: "Lightbulb", Component: Lightbulb },
  { name: "BookOpen", Component: BookOpen },
  { name: "Coffee", Component: Coffee },
  { name: "Music", Component: Music },
  { name: "Feather", Component: Feather },
  { name: "Leaf", Component: Leaf },
  { name: "Globe", Component: Globe },
  { name: "Mountain", Component: Mountain },
  { name: "GraduationCap", Component: GraduationCap },
  { name: "Rocket", Component: Rocket },
  { name: "Quote", Component: Quote },
  { name: "Compass", Component: Compass },
  { name: "Crown", Component: Crown },
  { name: "Gem", Component: Gem },
];

const ICON_MAP = Object.fromEntries(ICON_OPTIONS.map(i => [i.name, i.Component]));
// No longer offered, but collections saved with it still need an icon
ICON_MAP.Sparkles = Mountain;

export function getIcon(iconName) {
  return ICON_MAP[iconName] || FolderOpen;
}
