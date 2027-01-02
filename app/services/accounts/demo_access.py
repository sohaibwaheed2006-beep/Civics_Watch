"""What the demo accounts may do online.

The sign-in page offers one account of every role to every visitor, the
administrator included. So online anybody can be that administrator. They can
look around, handle reports and try out an SOS from both sides, but they
cannot do anything that touches real people: no changes to accounts,
departments, hospitals or alerts, and no addresses or phone numbers.

On a computer of one's own these accounts can do everything.
"""

from __future__ import annotations

from app.core.config import Settings
from app.core.enums import UserRole
from app.core.exceptions import PermissionDeniedError
from app.models.report import Report
from app.models.user import User
from app.schemas.user import UserRead

__all__ = ["DEMO_PASSWORD", "hide_contact", "is_shared", "protect_report", "refuse_shared"]

#: Of every demo account, and public on purpose. The website has it too
#: (src/lib/demo-accounts.ts). To change it, add a migration like 0011.
DEMO_PASSWORD = "Try-CivicWatch-2749"


def is_shared(settings: Settings, user: User) -> bool:
    """Whether every visitor can sign in as this user."""
    return settings.is_production and user.is_demo


def refuse_shared(settings: Settings, user: User) -> None:
    """For what only an account of one's own may do."""
    if not is_shared(settings, user):
        return
    raise PermissionDeniedError(
        "This is the demo administrator, which everybody can use. Only a real "
        "administrator can change this."
        if UserRole(user.role) == UserRole.ADMIN
        else "Everybody uses this demo account, so its details and password stay as they are."
    )


def protect_report(settings: Settings, user: User, report: Report) -> None:
    """A visitor must not delete what a real person sent in."""
    if is_shared(settings, user) and not report.citizen.is_demo:
        raise PermissionDeniedError(
            "A real person sent this report. A demo account cannot delete it."
        )


def hide_contact(settings: Settings, viewer: User, person: User) -> UserRead:
    """``person`` as ``viewer`` may see them."""
    shown = UserRead.model_validate(person)
    if person.is_demo or not is_shared(settings, viewer):
        return shown
    name, _, domain = person.email.partition("@")
    return shown.model_copy(update={"email": f"{name[:1]}***@{domain}", "phone": None})
