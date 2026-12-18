"""Notification creation and retrieval helpers."""

from sqlalchemy.orm import Session

from app.models.notification import Notification


def create_notification(db: Session, user_id: int, title: str, message: str) -> Notification:
    """Create and persist an in-app notification for a user."""
    notification = Notification(
        user_id=user_id,
        title=title[:200],
        message=message,
        is_read=False,
    )
    db.add(notification)
    return notification
