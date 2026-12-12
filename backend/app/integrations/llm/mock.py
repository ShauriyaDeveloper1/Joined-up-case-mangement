import re

from app.integrations.llm.base import StructuredSummaryResult, SummarizationProvider


class MockSummarizationProvider(SummarizationProvider):
    """
    Deterministic, transcript-grounded summarizer.
    Never invents facts: extracts and groups sentences directly from the transcript.
    """

    provider_name = "mock-extractive-summarizer-v1"

    def summarize(self, transcript_text: str) -> StructuredSummaryResult:
        sentences = [
            s.strip()
            for s in re.split(r"(?<=[.!?])\s+", transcript_text.strip())
            if s.strip()
        ]
        if not sentences:
            sentences = [transcript_text.strip()]

        need_keywords = ("need", "help", "support", "request", "looking for", "would like", "want")
        struggle_keywords = (
            "struggl",
            "difficult",
            "hard",
            "overwhelm",
            "stress",
            "anxious",
            "unable",
            "can't",
            "cannot",
            "falling behind",
        )

        happened_parts = []
        needs_parts = []
        struggles_parts = []

        for sent in sentences:
            low = sent.lower()
            matched = False
            if any(kw in low for kw in need_keywords):
                needs_parts.append(sent)
                matched = True
            if any(kw in low for kw in struggle_keywords):
                struggles_parts.append(sent)
                matched = True
            if not matched:
                happened_parts.append(sent)

        what_happened = " ".join(happened_parts) if happened_parts else sentences[0]
        what_student_needs = (
            " ".join(needs_parts)
            if needs_parts
            else f"Based on transcript: {sentences[-1]}"
        )
        what_student_struggles_with = (
            " ".join(struggles_parts)
            if struggles_parts
            else f"Based on transcript: {sentences[0]}"
        )

        return StructuredSummaryResult(
            provider=self.provider_name,
            what_happened=what_happened,
            what_student_needs=what_student_needs,
            what_student_struggles_with=what_student_struggles_with,
        )
