"use server";

import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { ZodError } from "zod";
import { createPoint, deactivatePoint, updatePoint } from "@/server/services/points";
import {
  completeCollection,
  markCollectionException,
  scheduleCollection,
  startCollection,
} from "@/server/services/collections";
import { updateRequest } from "@/server/services/requests";
import { advanceSimulation } from "@/server/services/simulation";
import { changeOwnPassword, inviteUser, setUserActive, updateUserRole } from "@/server/services/users";
import { acceptInvitation, createInvitation } from "@/server/services/invitations";
import { allowRequest } from "@/server/rate-limit";
import { isMailConfigured, sendInvitationEmail } from "@/server/mail";
import { parseScheduleDateAtNoonUtc } from "@/domain/dates";
import { formatUtcDateTime, formatUtcTime } from "@/domain/date-format";
import { AuthorizationError } from "@/server/authorization";
import { UserFacingError } from "@/server/user-facing-error";

export type ActionState = { ok: boolean; message: string; link?: string };
const initialActionState: ActionState = { ok: false, message: "" };

function errorText(error: unknown) {
  if (error instanceof ZodError) return error.issues[0]?.message ?? "Please review the submitted fields.";
  // Messages written for the user are shown as-is; anything else stays generic.
  if (error instanceof UserFacingError || error instanceof AuthorizationError) return error.message;
  return "The operation could not be completed. Review the fields or contact an administrator.";
}
function get(form: FormData, name: string) {
  return String(form.get(name) ?? "");
}
/** Absolute URL for links that leave the app (invitation emails). */
async function publicUrl(path: string) {
  const configured = process.env.AUTH_URL?.trim();
  if (configured) return `${configured.replace(/\/+$/, "")}${path}`;
  const requestHeaders = await headers();
  const host = requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host");
  const proto = requestHeaders.get("x-forwarded-proto") ?? "http";
  return host ? `${proto}://${host}${path}` : path;
}

function pointInput(form: FormData) {
  return {
    code: get(form, "code"),
    name: get(form, "name"),
    address: get(form, "address"),
    zone: get(form, "zone"),
    latitude: get(form, "latitude"),
    longitude: get(form, "longitude"),
    capacityLiters: get(form, "capacityLiters"),
    confirmCoordinatesReviewed: form.get("confirmCoordinatesReviewed") === "on",
    wasteCategories: form.getAll("wasteCategories").map(String),
  };
}

export async function createPointAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    await createPoint(pointInput(form));
    revalidatePath("/collection-points");
    revalidatePath("/dashboard");
    return { ok: true, message: "Collection point created." };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}
export async function updatePointAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    await updatePoint(get(form, "pointId"), pointInput(form));
    revalidatePath("/collection-points");
    revalidatePath("/dashboard");
    revalidatePath("/collections");
    return { ok: true, message: "Collection point updated." };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}
export async function deactivatePointAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    await deactivatePoint(get(form, "pointId"));
    revalidatePath("/collection-points");
    revalidatePath("/dashboard");
    return { ok: true, message: "Collection point deactivated. Existing collection history is preserved." };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}
export async function scheduleCollectionAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    const scheduledAt = parseScheduleDateAtNoonUtc(get(form, "scheduledDate"));
    if (!scheduledAt) return { ok: false, message: "Choose a valid schedule date." };
    await scheduleCollection({
      pointId: get(form, "pointId"),
      assignedCollectorId: get(form, "assignedCollectorId"),
      scheduledAt: scheduledAt.toISOString(),
      notes: get(form, "notes"),
    });
    revalidatePath("/collections");
    revalidatePath("/dashboard");
    return { ok: true, message: "Collection scheduled." };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}
export async function startCollectionAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    await startCollection({ collectionId: get(form, "collectionId") });
    revalidatePath("/collections");
    revalidatePath("/dashboard");
    return { ok: true, message: "Collection started." };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}
export async function markCollectionExceptionAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    await markCollectionException({
      collectionId: get(form, "collectionId"),
      nextStatus: get(form, "nextStatus"),
    });
    revalidatePath("/collections");
    revalidatePath("/dashboard");
    return { ok: true, message: "Collection status updated." };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}
export async function completeCollectionAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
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
    const materials = categories
      .map((category) => ({ category, weightKg: Number(get(form, `weight_${category}`) || 0) }))
      .filter((item) => item.weightKg > 0);
    await completeCollection({
      collectionId: get(form, "collectionId"),
      materials,
      notes: get(form, "notes"),
    });
    revalidatePath("/collections");
    revalidatePath("/dashboard");
    revalidatePath("/recycling");
    revalidatePath("/reports");
    return { ok: true, message: "Collection completed and weights recorded." };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}
export async function updateRequestAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    await updateRequest({
      requestId: get(form, "requestId"),
      nextStatus: get(form, "nextStatus"),
      resolutionNote: get(form, "resolutionNote"),
    });
    revalidatePath("/requests");
    revalidatePath("/dashboard");
    return { ok: true, message: "Request updated." };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}
export async function rejectRequestAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    await updateRequest({
      requestId: get(form, "requestId"),
      nextStatus: "REJECTED",
      resolutionNote: get(form, "resolutionNote"),
    });
    revalidatePath("/requests");
    revalidatePath("/dashboard");
    return { ok: true, message: "Request rejected and recorded." };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}
export async function advanceSimulationAction(
  _state: ActionState = initialActionState,
  _form: FormData,
): Promise<ActionState> {
  try {
    const result = await advanceSimulation();
    revalidatePath("/telemetry");
    revalidatePath("/dashboard");
    return {
      ok: true,
      message: `SIMULATED sample updated at ${formatUtcTime(result.recordedAt)}.`,
    };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}
export async function createInvitationAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    const invitation = await createInvitation({
      fullName: get(form, "fullName"),
      email: get(form, "email"),
      role: get(form, "role"),
    });
    const acceptPath = `/signup?token=${encodeURIComponent(invitation.token)}`;
    const delivery = isMailConfigured()
      ? await sendInvitationEmail({
          to: invitation.email,
          fullName: invitation.fullName,
          role: invitation.role,
          organizationName: invitation.organizationName,
          inviterName: invitation.inviterName,
          acceptUrl: await publicUrl(acceptPath),
          expiresAt: invitation.expiresAt,
        })
      : ({ sent: false, reason: "Email delivery is not configured on this deployment." } as const);
    revalidatePath("/settings");
    const expiry = formatUtcDateTime(invitation.expiresAt);
    const summary = `Invitation for ${invitation.email} (role ${invitation.role.toLowerCase()}, expires ${expiry}).`;
    return {
      ok: true,
      message: delivery.sent
        ? `${summary} The invitation email is on its way. This link is shown once as a backup:`
        : `${summary} ${delivery.reason} Send this single-use link through a secure channel:`,
      link: acceptPath,
    };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}

export async function signupAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    const requestHeaders = await headers();
    const request = new Request("http://wasteops.local/signup", {
      headers: new Headers(requestHeaders as unknown as HeadersInit),
    });
    if (!(await allowRequest(request, "account-signup", 8, 60_000)))
      return { ok: false, message: "Too many attempts. Wait a minute and try again." };
    await acceptInvitation({
      token: get(form, "token"),
      fullName: get(form, "fullName"),
      password: get(form, "password"),
      confirmPassword: get(form, "confirmPassword"),
    });
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
  redirect("/login?created=1");
}

export async function changePasswordAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    await changeOwnPassword({
      currentPassword: get(form, "currentPassword"),
      newPassword: get(form, "newPassword"),
      confirmPassword: get(form, "confirmPassword"),
    });
    return {
      ok: true,
      message:
        "Password updated. Sessions already signed in elsewhere are not revoked; they end when their cookie expires (at most eight hours).",
    };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}

export async function updateUserRoleAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    await updateUserRole({ userId: get(form, "userId"), role: get(form, "role") });
    revalidatePath("/settings");
    return { ok: true, message: "Role updated." };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}

export async function setUserActiveAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    await setUserActive({
      userId: get(form, "userId"),
      isActive: get(form, "isActive") === "true",
    });
    revalidatePath("/settings");
    return { ok: true, message: "Account status updated." };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}

export async function inviteUserAction(
  _state: ActionState = initialActionState,
  form: FormData,
): Promise<ActionState> {
  try {
    await inviteUser({
      fullName: get(form, "fullName"),
      email: get(form, "email"),
      role: get(form, "role"),
      password: get(form, "password"),
    });
    revalidatePath("/settings");
    return { ok: true, message: "User invited. Share the initial password through a secure channel." };
  } catch (error) {
    return { ok: false, message: errorText(error) };
  }
}
