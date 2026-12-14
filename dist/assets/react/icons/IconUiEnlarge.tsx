import * as React from "react";
import type { SVGProps } from "react";
const SvgIconUiEnlarge = (props: SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    overflow="visible"
    preserveAspectRatio="none"
    style={{
      display: "block",
    }}
    viewBox="0 0 16 16"
    {...props}
  >
    <g id="Ikona">
      <path
        id="Znak"
        stroke="currentColor"
        strokeLinecap="square"
        strokeWidth={1.4}
        d="M13.5 6.5v-4h-4m4 0L9.25 6.75M2.5 9.5v4h4m-4 0 4.25-4.25"
      />
    </g>
  </svg>
);
export default SvgIconUiEnlarge;
