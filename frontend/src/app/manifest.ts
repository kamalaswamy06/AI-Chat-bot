import type { MetadataRoute } from "next";

// Makes PeerPulse installable ("Add to Home Screen"), which iPhones require for web push.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "PeerPulse",
    short_name: "PeerPulse",
    description: "An AI peer mentor for healthier digital habits and better study.",
    start_url: "/home",
    display: "standalone",
    background_color: "#f2f2f7",
    theme_color: "#f2f2f7",
    icons: [
      { src: "/icon", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/apple-icon", sizes: "180x180", type: "image/png" },
    ],
  };
}
