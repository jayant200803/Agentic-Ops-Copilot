from types import SimpleNamespace

from app.api.chat import _tool_output


def test_tool_output_is_the_text_not_the_object_dump():
    blocks = [{"type": "text", "text": '{"title": "A"}', "id": "lc_1"}, {"type": "text", "text": '{"title": "B"}'}]
    assert _tool_output(SimpleNamespace(content=blocks)) == '{"title": "A"}\n---\n{"title": "B"}'
    assert _tool_output(SimpleNamespace(content="plain")) == "plain"
