from abc import ABC, abstractmethod
from dataclasses import dataclass
from typing import Optional


@dataclass
class TranscriptionResult:
    provider: str
    content: str
    language: str = "en"


class TranscriptionProvider(ABC):
    @abstractmethod
    def transcribe(
        self,
        file_path: str,
        original_filename: str,
        language: str = "en",
        transcript_override: Optional[str] = None,
    ) -> TranscriptionResult:
        """Convert a video/audio file into a text transcript."""
