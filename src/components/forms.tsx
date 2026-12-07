"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { Activity, Archive, Check, Copy, Edit3, KeyRound, Mail, Plus, UserPlus, UserX } from "lucide-react";
import type { CollectionPoint, CollectionStatus, Role, User } from "@/generated/prisma/client";
import {
  advanceSimulationAction,
  completeCollectionAction,
  createInvitationAction,
  createPointAction,
  deactivatePointAction,
  inviteUserAction,
  setUserActiveAction,
  updateUserRoleAction,
  markCollectionExceptionAction,
  rejectRequestAction,
  scheduleCollectionAction,
  startCollectionAction,
  updatePointAction,
  updateRequestAction,
  type ActionState,
} from "@/server/actions";

const blank: ActionState = { ok: false, message: "" };
const categories = [
  "PLASTIC",
  "PAPER",
  "GLASS",
  "METAL",
  "ORGANIC",
  "HAZARDOUS",
  "RESIDUAL",
  "EWASTE",
] as const;
function Feedback({ state }: { state: ActionState }) {
  return state.message ? (
    <p className={`feedback${state.ok ? "" : " feedback-error"}`} role={state.ok ? "status" : "alert"}>
      {state.message}
    </p>
  ) : null;
}

function PointFields({ point }: { point?: CollectionPoint }) {
  const prefix = point ? `edit-${point.id}` : "new";
  return (
    <>
      <div className="form-grid">
        <div className="field">
          <label htmlFor={`${prefix}-code`}>Point code</label>
          <input
            id={`${prefix}-code`}
            name="code"
            defaultValue={point?.code}
            required
            minLength={2}
            maxLength={24}
            pattern="[A-Za-z0-9_\\-]+"
          />
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-name`}>Name</label>
          <input
            id={`${prefix}-name`}
            name="name"
            defaultValue={point?.name}
            required
            minLength={2}
            maxLength={80}
          />
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-zone`}>Zone / service area</label>
          <input id={`${prefix}-zone`} name="zone" defaultValue={point?.zone} required maxLength={60} />
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-address`}>Address / description</label>
          <input
            id={`${prefix}-address`}
            name="address"
            defaultValue={point?.address}
            required
            maxLength={180}
          />
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-lat`}>Latitude (−90 to 90)</label>
          <input
            id={`${prefix}-lat`}
            name="latitude"
            type="number"
            min="-90"
            max="90"
            step="any"
            defaultValue={point?.latitude}
            required
          />
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-lon`}>Longitude (−180 to 180)</label>
          <input
            id={`${prefix}-lon`}
            name="longitude"
            type="number"
            min="-180"
            max="180"
            step="any"
            defaultValue={point?.longitude}
            required
          />
        </div>
        <div className="field">
          <label htmlFor={`${prefix}-capacity`}>Capacity (litres)</label>
          <input
            id={`${prefix}-capacity`}
            name="capacityLiters"
            type="number"
            min="60"
            max="1100"
            step="1"
            defaultValue={point?.capacityLiters ?? 240}
            required
          />
        </div>
        <fieldset className="field field-wide" style={{ border: 0, padding: 0, margin: 0 }}>
          <legend style={{ color: "#435650", fontSize: 11, fontWeight: 650, marginBottom: 7 }}>
            Accepted waste categories
          </legend>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {categories.map((category) => (
              <label
                key={category}
                style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 11 }}
              >
                <input
                  type="checkbox"
                  name="wasteCategories"
                  value={category}
                  defaultChecked={
                    point
                      ? point.wasteCategories.includes(category)
                      : ["PLASTIC", "PAPER", "GLASS"].includes(category)
                  }
                />
                {category}
              </label>
            ))}
          </div>
        </fieldset>
      </div>
    </>
  );
}

export function PointForm() {
  const [state, action, pending] = useActionState(createPointAction, blank);
  return (
    <details className="panel">
      <summary className="panel-head" style={{ cursor: "pointer", listStyle: "none" }}>
        <strong className="panel-title">
          <Plus size={15} style={{ verticalAlign: "-3px", marginRight: 7 }} />
          Add collection point
        </strong>
        <span className="muted" style={{ fontSize: 11 }}>
          Admin / supervisor
        </span>
      </summary>
      <div className="panel-body">
        <form action={action}>
          <PointFields />
          <div className="form-actions">
            <button className="button button-primary" disabled={pending} type="submit">
              {pending ? "Saving…" : "Create point"}
            </button>
          </div>
          <Feedback state={state} />
        </form>
      </div>
    </details>
  );
}

export function EditPointForm({ point }: { point: CollectionPoint }) {
  const [state, action, pending] = useActionState(updatePointAction, blank);
  return (
    <details>
      <summary className="button button-quiet" style={{ display: "inline-flex" }}>
        <Edit3 size={13} />
        Edit
      </summary>
      <form
        action={action}
        className="panel"
        style={{ padding: 12, marginTop: 8, minWidth: "min(280px, 100%)" }}
      >
        <input type="hidden" name="pointId" value={point.id} />
        <PointFields point={point} />
        {point.locationSource === "SIMULATED" && (
          <div className="field" style={{ marginTop: 8 }}>
            <label style={{ display: "flex", alignItems: "flex-start", gap: 8 }}>
              <input type="checkbox" name="confirmCoordinatesReviewed" />
              <span>
                I independently checked these coordinates; they are manually entered site coordinates.
              </span>
            </label>
            <span className="field-help">Without confirmation, coordinates remain labeled SIMULATED.</span>
          </div>
        )}
        <div className="form-actions">
          <button className="button button-primary" disabled={pending} type="submit">
            {pending ? "Saving…" : "Save point"}
          </button>
        </div>
        <Feedback state={state} />
      </form>
    </details>
  );
}

export function DeactivatePointForm({ pointId }: { pointId: string }) {
  const [state, action, pending] = useActionState(deactivatePointAction, blank);
  return (
    <form
      action={action}
      onSubmit={(event) => {
        if (!window.confirm("Deactivate this collection point? Historical collections will remain intact."))
          event.preventDefault();
      }}
    >
      <input type="hidden" name="pointId" value={pointId} />
      <button className="button button-danger" type="submit" disabled={pending}>
        <Archive size={13} />
        {pending ? "Archiving…" : "Deactivate"}
      </button>
      <Feedback state={state} />
    </form>
  );
}

export function ScheduleForm({
  points,