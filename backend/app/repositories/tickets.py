"""All ticket/customer/interaction reads. Services and tools call these;
they never write SQL themselves (clean architecture: one job per layer)."""
from app.db import database


def get_ticket(ticket_id: str) -> dict | None:
    rows = database.query("select * from tickets where id = %s", (ticket_id,))
    return rows[0] if rows else None


def list_tickets(limit: int = 200) -> list[dict]:
    return database.query(
        "select t.id, t.subject, t.status, t.created_at, c.name as customer_name "
        "from tickets t join customers c on c.id = t.customer_id "
        "order by t.created_at desc limit %s",
        (limit,),
    )


def create_ticket(subject: str, body: str, customer_email: str, customer_name: str) -> dict:
    """Create a ticket, creating the customer on first sight (matched by email)."""
    customer = database.execute(
        "insert into customers (name, email) values (%s, %s) "
        "on conflict (email) do update set email = excluded.email returning id",
        (customer_name, customer_email.lower()),
    )
    return database.execute(
        "insert into tickets (customer_id, subject, body) values (%s, %s, %s) "
        "returning id, subject, status, created_at",
        (customer["id"], subject, body),
    )


def create_tickets(rows: list[dict]) -> int:
    """Bulk version of create_ticket in one transaction: all rows import or none do."""
    with database.pool.connection() as conn:
        with conn.cursor() as cur:
            for r in rows:
                cur.execute(
                    "insert into customers (name, email) values (%s, %s) "
                    "on conflict (email) do update set email = excluded.email returning id",
                    (r["customer_name"], r["customer_email"].lower()),
                )
                cur.execute("insert into tickets (customer_id, subject, body) values (%s, %s, %s)",
                            (cur.fetchone()[0], r["subject"], r["body"]))
        conn.commit()
    return len(rows)


def get_tickets_with_customers(ids: list[str]) -> list[dict]:
    return database.query(
        "select t.id, t.subject, t.body, t.status, c.name as customer_name from tickets t "
        "join customers c on c.id = t.customer_id where t.id = any(%s::uuid[])", (ids,))


def open_tickets(limit: int = 500) -> list[dict]:
    return database.query(
        "select t.id, t.subject, t.body, c.name as customer_name from tickets t "
        "join customers c on c.id = t.customer_id where t.status = 'open' order by t.created_at desc limit %s", (limit,))


def set_status(ticket_id: str, status: str) -> None:
    database.execute("update tickets set status = %s where id = %s", (status, ticket_id))


def get_customer(customer_id: str) -> dict | None:
    rows = database.query("select * from customers where id = %s", (customer_id,))
    return rows[0] if rows else None
