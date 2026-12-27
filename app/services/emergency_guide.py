"""What to do in each disaster, and whom to phone.

The words live in ``shared/emergency-guide.json``. The website reads the same
file, so a page, a notice and an email can never say different things.
"""

from __future__ import annotations

import json
from dataclasses import dataclass

from app.core.config import BACKEND_DIR
from app.core.enums import EmergencyKind

__all__ = ["GUIDES", "HELP_TITLE", "NUMBERS", "SOS_HINT", "what_to_do"]


@dataclass(frozen=True, slots=True)
class Guide:
    name: str
    precautions: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class PhoneNumber:
    number: str
    name: str
    text: str


_content = json.loads(
    (BACKEND_DIR / "shared" / "emergency-guide.json").read_text(encoding="utf-8")
)

GUIDES: dict[EmergencyKind, Guide] = {
    kind: Guide(
        name=_content["kinds"][kind]["name"],
        precautions=tuple(_content["kinds"][kind]["precautions"]),
    )
    for kind in EmergencyKind
}

NUMBERS = tuple(PhoneNumber(**entry) for entry in _content["numbers"])

HELP_TITLE = "Injured, trapped or in any difficulty? Call now:"
SOS_HINT = (
    "You can also send an SOS to a hospital near you in CivicWatch, under Emergency."
)


def what_to_do(kind: EmergencyKind) -> str:
    """Every precaution and number as plain text, for a notice or an email."""
    return "\n".join(
        [
            "What to do now:",
            *(f"\u2022 {line}" for line in GUIDES[kind].precautions),
            "",
            HELP_TITLE,
            *(f"\u2022 {entry.number}: {entry.name}. {entry.text}" for entry in NUMBERS),
            "",
            SOS_HINT,
        ]
    )
