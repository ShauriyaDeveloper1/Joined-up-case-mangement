from pathlib import Path
from typing import Optional

from app.integrations.transcription.base import TranscriptionProvider, TranscriptionResult


class MockTranscriptionProvider(TranscriptionProvider):
    """Provider-independent mock transcription for local development and testing."""

    provider_name = "mock-transcription-v1"

    def transcribe(
        self,
        file_path: str,
        original_filename: str,
        language: str = "en",
        transcript_override: Optional[str] = None,
    ) -> TranscriptionResult:
        if transcript_override and transcript_override.strip():
            return TranscriptionResult(
                provider=self.provider_name,
                content=transcript_override.strip(),
                language=language,
            )

        sidecar = Path(f"{file_path}.txt")
        if sidecar.exists():
            return TranscriptionResult(
                provider=self.provider_name,
                content=sidecar.read_text(encoding="utf-8").strip(),
                language=language,
            )

        content = (
            f"Student video story recorded in '{original_filename}'. "
            "I have been falling behind in my coursework due to unexpected housing and financial stress. "
            "I need help coordinating an extension with my department and accessing emergency financial aid. "
            "I am struggling to focus and manage deadlines while sorting out accommodation."
        )
        return TranscriptionResult(
            provider=self.provider_name,
            content=content,
            language=language,
        )
