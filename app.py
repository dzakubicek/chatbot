import os
import gradio as gr
import anthropic

from pathlib import Path
SYSTEM = (Path(__file__).parent / "clinic_info.md").read_text(encoding="utf-8")

client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
MODEL = "claude-haiku-5-5"
SYSTEM = open("clinic_info.md", encoding="utf-8").read()


def to_text(content):
    """Gradio can send message content as a string or as a list of parts."""
    if isinstance(content, str):
        return content
    if isinstance(content, dict):
        return content.get("text", "")
    if isinstance(content, list):
        return "".join(to_text(part) for part in content)
    return str(content)


def chat(message, history):
    message = to_text(message)[:1000]  # Limit message length to 1000 characters
    messages = []
    for m in history[-10:]:
        text = to_text(m["content"]).strip()
        if text and m["role"] in ("user", "assistant"):
            messages.append({"role": m["role"], "content": text})

    # The conversation sent to the API must start with a user message
    while messages and messages[0]["role"] != "user":
        messages.pop(0)

    messages.append({"role": "user", "content": to_text(message)})

    reply = ""
    try:
        with client.messages.stream(
            model=MODEL, max_tokens=600, system=SYSTEM, messages=messages
        ) as stream:
            for text in stream.text_stream:
                reply += text
                yield reply
    except Exception as e:
        print("API error:", e)
        yield "Sorry, something went wrong on my side. Please call the clinic and the team will help."


demo = gr.ChatInterface(
    chat,
    title="London Dental House: Virtual Assistant",
    description="Demo assistant. Ask about prices, opening hours, booking, and more.",
    examples=[
        "How much is a check-up?",
        "Do you take NHS patients?",
        "I have a toothache, what should I do?",
    ],
)

demo.launch(server_name="0.0.0.0", server_port=int(os.environ.get("PORT", 7860)))