"use client";

import { usePathname } from "next/navigation";

const labels: Record<string, string> = {
  "/dashboard": "Operations overview",
  "/collection-points": "Collection points",
  "/collections": "Collection operations",
  "/recycling": "Recycling & diversion",
  "/telemetry": "Simulated telemetry",
  "/requests": "Community requests",
  "/reports": "Reports & exports",
  "/audit": "Audit trail",
  "/settings": "Administration",
  "/account": "Your account",
};

export function Breadcrumb() {
  const pathname = usePathname();
  return (
    <span className="breadcrumb">
      Waste management <span aria-hidden="true">/</span>{" "}
      <strong>{labels[pathname] ?? "Operations"}</strong>
    </span>
  );
}
