import os
import gradio as gr
import anthropic

client = anthropic.Anthropic(api_key=os.environ["ANTHROPIC_API_KEY"])
MODEL = "claude-haiku-5-5"
SYSTEM = open("clinic_info.md", encoding="utf-8").read()

def chat(message, history):
    messages = [{"role": m["role"], "content": m["content"]} for m in history[-10:]]
    messages.append({"role": "user", "content": message})
    reply = ""
    with client.messages.stream(
        model=MODEL, max_tokens=400, system=SYSTEM, messages=messages
    ) as stream:
        for text in stream.text_stream:
            reply += text
            yield reply

demo = gr.ChatInterface(
    chat,
    type="messages",
    title="Bright Smile Dental: Virtual Assistant",
    description="Demo assistant. Ask about prices, opening hours, booking, and more.",
    examples=["How much is a check-up?", "Do you take NHS patients?", "I have a toothache, what should I do?"],
)
demo.launch(server_name="0.0.0.0", server_port=int(os.environ.get("PORT", 7860)))