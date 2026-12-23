import CatDot from "./CatDot";
import { getCatColor } from "../data/constants";
import { tagStyles } from "./inputPhaseStyles";

// Category tag on the landing page: pale tint, ink text, colored dot
export default function CategoryTag({ category, style }) {
  const color = getCatColor(category, []);
  return (
    <span style={{ ...tagStyles.tag, background: color.bg, ...style }}>
      <CatDot color={color.text} />
      {category}
    </span>
  );
}
