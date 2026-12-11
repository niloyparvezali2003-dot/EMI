import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Private EMI Manager",
    short_name: "EMI Manager",
    description: "A private workspace for personal loan and EMI records.",
    start_url: "/",
    display: "standalone",
    background_color: "#F7F5EF",
    theme_color: "#183F35",
    icons: [
      { src: "/brand/emi-app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/emi-app-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
