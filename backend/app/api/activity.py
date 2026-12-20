"""The human audit trail: who approved or rejected which action, and when."""
from fastapi import APIRouter, Depends
from fastapi.responses import Response

from app.core.csv_export import activity_csv
from app.repositories import audit
from app.security.auth import get_current_user

router = APIRouter(prefix="/api", tags=["activity"])


def _text(payload: dict) -> str:
    return payload.get("reply_text") or payload.get("note") or ""


@router.get("/activity")
def list_activity(user: dict = Depends(get_current_user)):
    return [
        {
            "id": str(a["id"]),
            "decision": a["decision"],
            "action": a["action"],
            "by": a["user_email"] or a["user_id"],
            "ticket_id": str(a["ticket_id"]) if a["ticket_id"] else None,
            "ticket_subject": a["ticket_subject"],
            "auto": a["auto"],
            "text": _text(a["payload"])[:400],
            "edited_text": _text(a["edited_payload"])[:1000] if a["edited_payload"] else None,
            "created_at": a["created_at"].isoformat(),
        }
        for a in audit.list_activity()
    ]


@router.get("/activity/export")
def export_activity(user: dict = Depends(get_current_user)):
    """The full audit trail as a CSV file (no truncation)."""
    entries = [{
        "created_at": a["created_at"].isoformat(), "decision": a["decision"], "action": a["action"],
        "by": a["user_email"] or a["user_id"], "auto": a["auto"], "ticket_id": str(a["ticket_id"]) if a["ticket_id"] else "",
        "ticket_subject": a["ticket_subject"], "text": _text(a["payload"]),
        "edited_text": _text(a["edited_payload"]) if a["edited_payload"] else "",
    } for a in audit.list_activity(limit=10000)]
    return Response(activity_csv(entries), media_type="text/csv",
                    headers={"Content-Disposition": 'attachment; filename="audit-log.csv"'})

