"""Authentication and user management endpoints."""

from typing import List, Optional, Tuple
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_auth_context, get_current_user, require_roles
from app.core.config import get_settings
from app.core.constants import UserRole
from app.core.database import get_db
from app.core.rate_limiter import login_attempt_limiter
from app.core.security import (
    create_access_token,
    hash_password,
    token_blocklist,
    verify_password,
)
from app.models.department import Department
from app.models.user import User
from app.schemas.auth import (
    AdminCreateUserRequest,
    AdminUpdateUserRequest,
    TokenResponse,
    UserLoginRequest,
    UserProfileUpdateRequest,
    UserRegisterRequest,
    UserResponse,
)

router = APIRouter(tags=["Authentication & Users"])


def serialize_user(user: User) -> UserResponse:
    return UserResponse(
        id=user.id,
        full_name=user.full_name,
        email=user.email,
        phone=user.phone,
        role=user.role,
        department_id=user.department_id,
        department_name=user.department.department_name if user.department else None,
        is_active=user.is_active,
        created_at=user.created_at,
    )


@router.post("/auth/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_citizen(payload: UserRegisterRequest, db: Session = Depends(get_db)):
    """Register a new citizen account with hashed password and issue JWT."""
    normalized_email = payload.email.strip().lower()
    existing = db.query(User).filter(User.email == normalized_email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists",
        )

    user = User(
        full_name=payload.full_name,
        email=normalized_email,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        role=UserRole.CITIZEN.value,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    token = create_access_token(subject=str(user.id), role=user.role)
    return TokenResponse(access_token=token, user=serialize_user(user))


@router.post("/auth/login", response_model=TokenResponse)
def login(payload: UserLoginRequest, request: Request, db: Session = Depends(get_db)):
    """Authenticate user with brute-force lockout protection and issue JWT."""
    settings = get_settings()
    normalized_email = payload.email.strip().lower()
    client_ip = request.client.host if request.client else "unknown"
    limiter_key = f"login:{client_ip}:{normalized_email}"

    blocked, retry_after = login_attempt_limiter.is_blocked(
        limiter_key,
        limit=settings.LOGIN_MAX_ATTEMPTS,
        window_seconds=settings.LOGIN_WINDOW_SECONDS,
    )
    if blocked:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many failed login attempts. Please try again in {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )

    user = (
        db.query(User)
        .options(joinedload(User.department))
        .filter(User.email == normalized_email)
        .first()
    )
    if not user or not verify_password(payload.password, user.password_hash):
        login_attempt_limiter.record_failure(limiter_key, settings.LOGIN_WINDOW_SECONDS)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password",
        )

    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been deactivated. Contact an administrator.",
        )

    login_attempt_limiter.clear(limiter_key)
    token = create_access_token(subject=str(user.id), role=user.role)
    return TokenResponse(access_token=token, user=serialize_user(user))


@router.post("/auth/logout")
def logout(auth_ctx: Tuple[User, dict] = Depends(get_current_auth_context)):
    """Revoke the caller's current JWT access token."""
    _, payload = auth_ctx
    jti = payload.get("jti")
    exp = payload.get("exp")
    if jti and exp:
        token_blocklist.revoke(jti=jti, exp_ts=float(exp))
    return {"message": "Successfully logged out"}


@router.get("/auth/me", response_model=UserResponse)
def get_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Return the authenticated user's profile."""
    user = (
        db.query(User)
        .options(joinedload(User.department))
        .filter(User.id == current_user.id)
        .first()
    )
    return serialize_user(user)


@router.patch("/auth/me", response_model=UserResponse)
def update_my_profile(
    payload: UserProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Update the authenticated user's name and mobile number."""
    if payload.full_name is not None:
        current_user.full_name = " ".join(payload.full_name.strip().split())
    if payload.phone is not None:
        current_user.phone = payload.phone
    db.commit()
    db.refresh(current_user)
    user = (
        db.query(User)
        .options(joinedload(User.department))
        .filter(User.id == current_user.id)
        .first()
    )
    return serialize_user(user)


@router.get("/users", response_model=List[UserResponse])
def list_users(
    role: Optional[UserRole] = Query(None),
    department_id: Optional[int] = Query(None),
    _admin: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    """Admin endpoint to list all platform users and department officers."""
    query = db.query(User).options(joinedload(User.department))
    if role is not None:
        query = query.filter(User.role == role.value)
    if department_id is not None:
        query = query.filter(User.department_id == department_id)
    users = query.order_by(User.created_at.desc()).all()
    return [serialize_user(u) for u in users]


@router.post("/users", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def admin_create_user(
    payload: AdminCreateUserRequest,
    _admin: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    """Admin endpoint to provision an Officer, Admin, or Citizen account."""
    normalized_email = payload.email.strip().lower()
    if db.query(User).filter(User.email == normalized_email).first():
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists",
        )
    if payload.department_id is not None:
        dept = db.query(Department).filter(Department.id == payload.department_id).first()
        if not dept:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found")
    if payload.role == UserRole.OFFICER and payload.department_id is None:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Department officers must be assigned to a department",
        )

    user = User(
        full_name=" ".join(payload.full_name.strip().split()),
        email=normalized_email,
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        role=payload.role.value,
        department_id=payload.department_id,
        is_active=True,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    loaded = (
        db.query(User).options(joinedload(User.department)).filter(User.id == user.id).first()
    )
    return serialize_user(loaded)


@router.patch("/users/{user_id}", response_model=UserResponse)
def admin_update_user(
    user_id: int,
    payload: AdminUpdateUserRequest,
    current_admin: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    """Admin endpoint to update a user's role, department assignment, or active status."""
    user = db.query(User).options(joinedload(User.department)).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

    if payload.is_active is False and user.id == current_admin.id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot deactivate your own administrator account",
        )

    if "department_id" in payload.model_fields_set:
        if payload.department_id is None:
            user.department_id = None
        else:
            dept = db.query(Department).filter(Department.id == payload.department_id).first()
            if not dept:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found")
            user.department_id = payload.department_id

    if payload.role is not None:
        user.role = payload.role.value
        if payload.role == UserRole.OFFICER and user.department_id is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Department officers must be assigned to a department",
            )
        if payload.role in {UserRole.CITIZEN, UserRole.ADMIN}:
            user.department_id = None

    if payload.is_active is not None:
        user.is_active = payload.is_active

    db.commit()
    db.refresh(user)
    loaded = (
        db.query(User).options(joinedload(User.department)).filter(User.id == user.id).first()
    )
    return serialize_user(loaded)
