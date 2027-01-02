import { styles } from "./styles";

// The colored dot that marks a category. Labels beside it stay ink, so they
// read clearly in both themes (.cat-dot brightens the color in dark mode).
export default function CatDot({ color, style }) {
  return <span aria-hidden="true" className="cat-dot" style={{ ...styles.catDot, background: color, ...style }} />;
}
