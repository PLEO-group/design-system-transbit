import * as React from "react";
import type { SVGProps } from "react";
const SvgIconUiShortArrow = (props: SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 10 10"
    {...props}
  >
    <path stroke="currentColor" strokeWidth={1.2} d="M5 9V1.5m3 3-3-3-3 3" />
  </svg>
);
export default SvgIconUiShortArrow;
