import { ImageResponse } from "next/og";
import { MARK } from "@/components/mark";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

/** App icon / favicon: white pulse line on black. */
export default function Icon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#000", borderRadius: 112 }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={MARK} width={400} height={400} alt="" />
      </div>
    ),
    size,
  );
}
