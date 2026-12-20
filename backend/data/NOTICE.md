# Third-party data notice

`bitext_sample.json` is a small sample (81 customer messages and 27 answers, 3 and 1 per intent)
taken from the **Bitext Customer Support LLM Chatbot Training Dataset**
(https://huggingface.co/datasets/bitext/Bitext-customer-support-llm-chatbot-training-dataset),
licensed under the **Community Data License Agreement - Sharing, Version 1.0 (CDLA-Sharing-1.0)**.

Modifications: rows were sampled per intent, noisy variants (typos, abbreviations, offensive text)
were excluded, the opening line of each answer was dropped, and `{{placeholders}}` are filled with
fictional values when loaded (`scripts/load_demo_data.py`).

This data is machine-generated demo content, not real customer conversations. If you redistribute the
data itself, review the CDLA-Sharing-1.0 terms: https://cdla.dev/sharing-1-0/
