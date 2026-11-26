import { ImageResponse } from "next/og";
import { MARK } from "@/components/mark";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home Screen icon for iPhone (iOS rounds the corners itself, so the square is full-bleed). */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#000" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={MARK} width={140} height={140} alt="" />
      </div>
    ),
    size,
  );
}
