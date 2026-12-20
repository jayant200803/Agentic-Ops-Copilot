"""Load realistic demo data: fictional customers, tickets and help articles.

Source: data/bitext_sample.json (see data/NOTICE.md). Safe to re-run: ids are
derived from the content, so nothing is duplicated.

    cd backend && python -m scripts.load_demo_data
    (locally against the compose database: DATABASE_URL=postgresql://postgres:postgres@localhost:5433/copilot)
"""
import json
import random
import re
import uuid
from pathlib import Path

from app.db import database
from app.repositories import knowledge as knowledge_repo

NS = uuid.UUID("6f1d3c52-0a77-4c3e-9d0a-5b1e2f6a7c10")
FIRST = ["Aisha", "Ben", "Carla", "Dev", "Elena", "Farid", "Grace", "Hiro", "Isla", "Jonas", "Kavya", "Liam",
         "Maya", "Noah", "Olivia", "Priya", "Quentin", "Rosa", "Sam", "Tara", "Umar", "Vera", "Wes", "Ximena", "Yusuf", "Zoe"]
LAST = ["Alvarez", "Bergström", "Chowdhury", "Dubois", "Eze", "Fischer", "Gupta", "Haddad", "Ivanov", "Jensen",
        "Kim", "Lopez", "Mbeki", "Nakamura", "Okafor", "Patel", "Quinn", "Rossi", "Silva", "Tanaka"]
PLANS = ["Standard member since 2024", "Premium member since 2023", "Standard member since 2025",
         "Premium member, 6 orders this year", "New customer, first order in progress"]
STATUS = ["open"] * 7 + ["pending"] * 2 + ["resolved"]


GENERIC = {"order number": "your order number", "invoice number": "your invoice number", "tracking number": "your tracking number",
           "online order interaction": "My Orders", "online company portal info": "customer portal"}


def fill(text: str, rng: random.Random, generic: bool = False) -> str:
    """Replace Bitext's {{Placeholders}} with fictional but plausible values.
    generic=True is for help articles: they speak to any customer, so no specific order numbers."""
    if generic:
        text = re.sub(r"#?\{\{([^}]+)\}\}", lambda m: GENERIC.get(m.group(1).strip().lower(), m.group(0)), text)
        text = re.sub(r"(['\"])([^'\"]+)\1 or \1\2\1", r"\1\2\1", text)   # 'X' or 'X' -> 'X'
    values = {
        "order number": lambda: f"ORD-{rng.randint(10000, 99999)}",
        "invoice number": lambda: f"INV-{rng.randint(10000, 99999)}",
        "tracking number": lambda: f"1Z{rng.randint(10**9, 10**10 - 1)}",
        "person name": lambda: rng.choice(FIRST), "client last name": lambda: rng.choice(LAST),
        "salutation": lambda: "Hello", "currency symbol": lambda: "$", "refund amount": lambda: f"${rng.randint(12, 180)}.{rng.choice(['00', '50', '99'])}",
        "customer support phone number": lambda: "+1 (555) 010-0199", "customer support email": lambda: "support@brightside.example",
        "customer support hours": lambda: "Monday to Friday, 9am to 6pm", "website url": lambda: "www.brightside.example",
        "login page url": lambda: "www.brightside.example/login", "company name": lambda: "Brightside",
        "date range": lambda: "5 to 7 business days", "delivery city": lambda: rng.choice(["Austin", "Denver", "Leeds", "Pune"]),
        "delivery country": lambda: "the United States", "store location": lambda: "our Austin store",
        "account type": lambda: rng.choice(["Standard", "Premium"]), "account category": lambda: "personal",
        "upgrade account": lambda: "Premium", "profile type": lambda: "personal", "order status": lambda: "In transit",
        "online order interaction": lambda: "the order tracking page", "online company portal info": lambda: "the customer portal",
        "order tracking": lambda: "order tracking", "settings": lambda: "Settings", "profile": lambda: "Profile",
        "account change": lambda: "update your account details", "forgot password": lambda: "Forgot password",
    }
    return re.sub(r"\{\{([^}]+)\}\}", lambda m: values.get(m.group(1).strip().lower(), lambda: "the relevant section")(), text)


def sentence(text: str) -> str:
    text = text.strip()
    text = text[0].upper() + text[1:]
    return text if text[-1] in ".?!" else text + "."


def main() -> None:
    data = json.loads((Path(__file__).parent.parent / "data" / "bitext_sample.json").read_text(encoding="utf-8"))
    rng = random.Random(42)
    database.pool.open()

    customers = []
    for i in range(36):
        first, last = FIRST[i % len(FIRST)], rng.choice(LAST)
        email = f"{first}.{last}@example.test".lower().replace("ö", "o")
        customers.append((uuid.uuid5(NS, email), f"{first} {last}", email, rng.choice(PLANS)))
    with database.pool.connection() as conn, conn.cursor() as cur:
        cur.executemany("insert into customers (id, name, email, notes) values (%s, %s, %s, %s) on conflict (id) do nothing", customers)
        for n, t in enumerate(data["tickets"]):
            customer = customers[n % len(customers)]
            subject = t["intent"].replace("_", " ").capitalize()
            body = sentence(fill(t["text"], rng))
            cur.execute(
                "insert into tickets (id, customer_id, subject, body, status, created_at) "
                "values (%s, %s, %s, %s, %s, now() - make_interval(hours => %s)) on conflict (id) do nothing",
                (uuid.uuid5(NS, f"ticket-{n}"), customer[0], subject, body, rng.choice(STATUS), rng.randint(1, 14 * 24)),
            )
        conn.commit()

    added = 0
    for d in data["docs"]:
        source = f"bitext:{d['intent']}"
        if database.query("select 1 from knowledge_docs where source = %s limit 1", (source,)):
            continue
        title = f"{d['category'].title()}: {d['intent'].replace('_', ' ')}"
        knowledge_repo.add_document(title, fill(d["text"], rng, generic=True), source, "demo-data")
        added += 1
    database.pool.close()
    print(f"customers: {len(customers)}, tickets: {len(data['tickets'])}, new help articles: {added}")


if __name__ == "__main__":
    main()
