from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User
from app.ratelimit import login_limit
from app.schemas import LoginIn, TokenOut
from app.security import create_token, require_admin, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/login", response_model=TokenOut, dependencies=[Depends(login_limit)])
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Email atau kata sandi salah")
    return TokenOut(access_token=create_token(user),
                    user={"id": user.id, "email": user.email, "name": user.name, "role": user.role})


@router.get("/me")
def me(user: User = Depends(require_admin)):
    return {"id": user.id, "email": user.email, "name": user.name, "role": user.role}
