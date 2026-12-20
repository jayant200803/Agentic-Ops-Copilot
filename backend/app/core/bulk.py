"""Pure logic for "one approval, many tickets": find look-alike tickets, personalize one reply for each."""
import re

import numpy as np

MIN_SIZE = 3
MAX_SIZE = 25            # one approval never fans out to more customers than a person can sanity-check


def cluster(vectors: list[list[float]], threshold: float = 0.72, min_size: int = MIN_SIZE, max_size: int = MAX_SIZE) -> list[list[int]]:
    """Greedy grouping by cosine similarity. Returns lists of row indexes, biggest group first."""
    if not len(vectors):
        return []
    v = np.asarray(vectors, dtype=float)
    v = v / np.clip(np.linalg.norm(v, axis=1, keepdims=True), 1e-9, None)
    sims = v @ v.T
    unassigned, groups = set(range(len(v))), []
    for seed in range(len(v)):
        if seed not in unassigned:
            continue
        members = [j for j in sorted(unassigned) if sims[seed, j] >= threshold][:max_size]
        if len(members) >= min_size:
            groups.append(members)
            unassigned -= set(members)
    return sorted(groups, key=len, reverse=True)


def first_name(customer_name: str) -> str:
    """'Wes Okafor' -> 'Wes'; 'wes.okafor' -> 'Wes'."""
    token = re.split(r"[\s._-]+", customer_name.strip())[0] if customer_name.strip() else "there"
    return token[:1].upper() + token[1:]


def personalize(template: str, customer_name: str) -> str:
    return template.replace("{name}", first_name(customer_name))


def greeting_problem(template: str, customer_names: list[str]) -> str | None:
    """A draft written for one customer ('Hi Wes') must not go to many. Returns an error message or None."""
    if "{name}" in template:
        return None
    names = {first_name(n).lower() for n in customer_names}
    if len(names) > 1 and any(re.search(rf"\b{re.escape(n)}\b", template, re.IGNORECASE) for n in names):
        return "This draft greets a customer by name. Replace the name with {name} so each customer gets their own."
    return None
