import numpy as np

from app.core.bulk import MAX_SIZE, cluster, first_name, greeting_problem, personalize


def unit(angle):
    return [float(np.cos(angle)), float(np.sin(angle))]


def test_cluster_groups_look_alikes_and_leaves_loners():
    vectors = [unit(0.0), unit(0.05), unit(0.1), unit(1.5), unit(1.52), unit(1.55), unit(3.0)]
    assert cluster(vectors, threshold=0.95, min_size=3) == [[0, 1, 2], [3, 4, 5]]      # the odd one out stays alone


def test_cluster_ignores_groups_that_are_too_small_and_caps_big_ones():
    assert cluster([unit(0.0), unit(0.01)], threshold=0.9, min_size=3) == []
    assert len(cluster([unit(0.0)] * 40, threshold=0.9)[0]) == MAX_SIZE
    assert cluster([]) == []


def test_every_customer_gets_their_own_greeting():
    template = "Hi {name},\nYour order is on its way."
    assert personalize(template, "Wes Okafor").startswith("Hi Wes,")
    assert personalize(template, "maya.patel").startswith("Hi Maya,")
    assert first_name("  ") == "There"


def test_a_draft_that_names_one_customer_is_refused_for_many():
    names = ["Wes Okafor", "Maya Patel", "Dev Gupta"]
    assert greeting_problem("Hi Wes, your order shipped.", names) is not None          # the bug: 'Hi Wes' to everyone
    assert greeting_problem("Hi {name}, your order shipped.", names) is None
    assert greeting_problem("Hello, your order shipped.", names) is None
    assert greeting_problem("Hi Wes, your order shipped.", ["Wes Okafor", "Wes Brown"]) is None   # everyone is a Wes
