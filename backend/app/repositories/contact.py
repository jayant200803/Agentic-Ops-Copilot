"""Contact form submissions."""
from app.db import database


def save_message(name: str, email: str, message: str) -> dict:
    return database.execute(
        "insert into contact_messages (name, email, message) values (%s, %s, %s) returning id",
        (name, email, message),
    )
