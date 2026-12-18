"""In-memory rate limiting and login brute-force protection utilities."""

from collections import defaultdict, deque
import threading
import time
from typing import Deque, Dict, Tuple


class SlidingWindowRateLimiter:
    """Thread-safe sliding window rate limiter keyed by client/account identifier."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._events: Dict[str, Deque[float]] = defaultdict(deque)

    def check_and_record(self, key: str, limit: int, window_seconds: int) -> Tuple[bool, int]:
        """Return (allowed, retry_after_seconds) and record attempt if allowed."""
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            q = self._events[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                retry_after = max(1, int(q[0] + window_seconds - now))
                return False, retry_after
            q.append(now)
            return True, 0

    def is_blocked(self, key: str, limit: int, window_seconds: int) -> Tuple[bool, int]:
        """Check if key has reached limit without recording a new attempt."""
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            q = self._events[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= limit:
                retry_after = max(1, int(q[0] + window_seconds - now))
                return True, retry_after
            return False, 0

    def record_failure(self, key: str, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            q = self._events[key]
            while q and q[0] <= cutoff:
                q.popleft()
            q.append(now)

    def clear(self, key: str) -> None:
        with self._lock:
            self._events.pop(key, None)


login_attempt_limiter = SlidingWindowRateLimiter()
api_rate_limiter = SlidingWindowRateLimiter()
