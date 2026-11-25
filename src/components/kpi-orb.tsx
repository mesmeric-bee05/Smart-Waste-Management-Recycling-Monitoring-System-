"use client";

import dynamic from "next/dynamic";
import { useEffect, useRef, useState } from "react";
import { useReducedMotion } from "framer-motion";
import { Box, Eye, EyeOff } from "lucide-react";

const Scene = dynamic(() => import("@/components/kpi-orb-scene"), {
  ssr: false,
  loading: () => (
    <div className="empty-state" role="status">
      Loading optional 3D view…
    </div>
  ),
});

export function KpiOrb({
  totalKg,
  recoveryShare,
  completed,
}: {
  totalKg: number;
  recoveryShare: number | null;
  completed: number;
}) {
  const [enabled, setEnabled] = useState(false);
  const [inView, setInView] = useState(false);
  const reduceMotion = useReducedMotion() ?? false;
  const container = useRef<HTMLDivElement>(null);
  const share = recoveryShare ?? 0;

  useEffect(() => {
    const target = container.current;
    if (!target || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver((entries) => setInView(Boolean(entries[0]?.isIntersecting)), {
      rootMargin: "120px",
      threshold: 0.01,
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, []);

  return (
    <section ref={container} className="panel orb-panel" aria-labelledby="orb-title">
      <div className="panel-head">
        <div>
          <h2 className="panel-title" id="orb-title">
            Circular operations orb
          </h2>
          <p className="panel-subtitle">
            Optional motion summary of recorded material. Off by default; the figures beside it are the same
            data in text.
          </p>
        </div>
        <button
          className="button"
          type="button"
          onClick={() => setEnabled((current) => !current)}
          aria-pressed={enabled}
        >
          {enabled ? <EyeOff size={14} /> : <Eye size={14} />}
          {enabled ? "Disable 3D" : "Enable 3D"}
        </button>
      </div>
      <div className="panel-body">
        <div className="orb-stage">
          {enabled && (inView || typeof IntersectionObserver === "undefined") ? (
            <Scene recoveryShare={share} reduceMotion={reduceMotion} />
          ) : (
            <div className="orb-fallback" aria-hidden="true">
              <span style={{ width: `${Math.min(100, Math.max(share, 4))}%` }} />
            </div>
          )}
          <div className="orb-stats">
            <div>
              <span>Recorded material</span>
              <strong>{totalKg.toLocaleString("en-US")} kg</strong>
            </div>
            <div>
              <span>Eligible-category share</span>
              <strong>{recoveryShare === null ? "—" : `${recoveryShare}%`}</strong>
            </div>
            <div>
              <span>Completed collections</span>
              <strong>{completed.toLocaleString("en-US")}</strong>
            </div>
          </div>
        </div>
        <p className="field-help" style={{ marginBottom: 0 }}>
          <Box size={11} style={{ verticalAlign: "-1px", marginRight: 4 }} />A decorative enhancement only.
          The share is recorded eligible-category weight ÷ recorded material, not verified recovery. Motion
          stops when settled and is skipped entirely for reduced-motion preferences.
        </p>
      </div>
    </section>
  );
}
