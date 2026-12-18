"""Password hashing, JWT token generation/verification, and token blocklist."""

from datetime import datetime, timedelta, timezone
import threading
from typing import Any, Dict, Optional
import uuid

import bcrypt
import jwt

from app.core.config import get_settings


class TokenBlocklist:
    """Thread-safe in-memory token revocation store with expiry cleanup."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._revoked: Dict[str, float] = {}

    def revoke(self, jti: str, exp_ts: float) -> None:
        with self._lock:
            now_ts = datetime.now(timezone.utc).timestamp()
            self._revoked = {k: v for k, v in self._revoked.items() if v > now_ts}
            self._revoked[jti] = exp_ts

    def is_revoked(self, jti: str) -> bool:
        with self._lock:
            now_ts = datetime.now(timezone.utc).timestamp()
            exp = self._revoked.get(jti)
            if exp is None:
                return False
            if exp <= now_ts:
                del self._revoked[jti]
                return False
            return True


token_blocklist = TokenBlocklist()


def hash_password(password: str) -> str:
    """Hash a plaintext password using bcrypt with a fresh salt."""
    password_bytes = password.encode("utf-8")
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(password_bytes, salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against its stored bcrypt hash."""
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), password_hash.encode("utf-8"))
    except (ValueError, TypeError):
        return False


def create_access_token(
    subject: str,
    role: str,
    expires_delta: Optional[timedelta] = None,
    extra_claims: Optional[Dict[str, Any]] = None,
) -> str:
    """Create a signed JWT access token with unique jti and UTC timestamps."""
    settings = get_settings()
    now = datetime.now(timezone.utc)
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    payload: Dict[str, Any] = {
        "sub": str(subject),
        "role": role,
        "jti": str(uuid.uuid4()),
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    if extra_claims:
        payload.update(extra_claims)
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def decode_access_token(token: str) -> Dict[str, Any]:
    """Decode and validate a JWT access token, checking revocation."""
    settings = get_settings()
    payload = jwt.decode(
        token,
        settings.JWT_SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],
    )
    jti = payload.get("jti")
    if jti and token_blocklist.is_revoked(jti):
        raise jwt.InvalidTokenError("Token has been revoked")
    return payload
