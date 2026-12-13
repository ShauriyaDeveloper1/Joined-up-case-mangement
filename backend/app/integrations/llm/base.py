from abc import ABC, abstractmethod
from dataclasses import dataclass


@dataclass
class StructuredSummaryResult:
    provider: str
    what_happened: str
    what_student_needs: str
    what_student_struggles_with: str


class SummarizationProvider(ABC):
    @abstractmethod
    def summarize(self, transcript_text: str) -> StructuredSummaryResult:
        """Generate a structured 3-part summary strictly grounded in the transcript."""
