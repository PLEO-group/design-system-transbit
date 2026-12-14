import * as React from "react";
import type { SVGProps } from "react";
const SvgIconUiReduce = (props: SVGProps<SVGSVGElement>) => (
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
        d="M13.5 7H9V2.5M9 7l4.5-4.5M2.5 9H7v4.5M7 9l-4.5 4.5"
      />
    </g>
  </svg>
);
export default SvgIconUiReduce;
