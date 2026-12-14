import * as React from "react";
import type { SVGProps } from "react";
const SvgIconUiShield = (props: SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 16 16"
    {...props}
  >
    <path
      stroke="currentColor"
      strokeWidth={1.2}
      d="m8 1.5 5.5 2v4c0 3.3-2.3 5.9-5.5 7-3.2-1.1-5.5-3.7-5.5-7v-4z"
    />
    <path stroke="currentColor" strokeWidth={1.2} d="m5.5 8 1.8 1.8 3.2-3.6" />
  </svg>
);
export default SvgIconUiShield;
