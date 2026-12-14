import * as React from "react";
import type { SVGProps } from "react";
const SvgIconUiPress = (props: SVGProps<SVGSVGElement>) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    fill="none"
    viewBox="0 0 16 16"
    {...props}
  >
    <path
      stroke="currentColor"
      strokeLinejoin="round"
      strokeWidth={1.2}
      d="M2 3h9.5v10H3c-.55 0-1-.45-1-1zM11.5 6H14v6c0 .55-.45 1-1 1h-1.5"
    />
    <path
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth={1.2}
      d="M4.5 5.75H9M4.5 8H9m-4.5 2.25h3"
    />
  </svg>
);
export default SvgIconUiPress;
