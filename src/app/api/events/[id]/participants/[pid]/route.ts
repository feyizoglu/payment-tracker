import { NextRequest, NextResponse } from "next/server";
import { CREATOR_STAYS_ERROR } from "@/lib/event-errors";
import { deleteParticipant, listParticipants, participantIsReferenced } from "@/lib/events-repo";
import { canRemoveParticipant } from "@/lib/split";
import { eventClosed, jsonError, withParticipant } from "@/lib/events-api";

export const dynamic = "force-dynamic";

export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string; pid: string }> }) {
  const { id, pid } = await params;
  return withParticipant(req, id, async ({ db, event, user }) => {
    if (event.status === "closed") return eventClosed();
    const participants = await listParticipants(db, id);
    const target = participants.find((p) => p.id === pid);
    if (!target) return jsonError(404, "Not found");
    if (target.user_id === event.created_by) return jsonError(409, CREATOR_STAYS_ERROR);
    if (!canRemoveParticipant(event, target, user.id)) return jsonError(403, "Only the creator can remove others");
    if (await participantIsReferenced(db, pid)) return jsonError(409, "Participant has expenses or payments");
    const result = await deleteParticipant(db, pid);
    if (result === "referenced") return jsonError(409, "Participant has expenses or payments");
    if (result === "creator") return jsonError(409, CREATOR_STAYS_ERROR);
    return new NextResponse(null, { status: 204 });
  });
}
