"""Pydantic models for the provisions app.

These models define the data structures for provision drafts and their outputs.
"""

from pydantic import BaseModel, Field, field_validator
from typing import List, Optional


class DisplayDataItem(BaseModel):
    """A single key-value item for display in the UI."""
    label: str = Field(description="Label for the data item (e.g., 'Yearly Revenue')")
    value: str = Field(description="Display value (e.g., '€ 200M')")


class DisplayData(BaseModel):
    """Container for display data items."""
    items: List[DisplayDataItem] = Field(
        default_factory=list,
        description="List of key-value pairs to display in the UI"
    )


class ProvisionDraftOutput(BaseModel):
    """Output model for provision draft generation from LLM.

    This model represents the structured output from generate_provision_draft()
    and maps to fields in the provision_drafts table.
    """

    title: str = Field(
        description="Official name of the provision (clear, concise)"
    )

    tagline: str = Field(
        max_length=100,
        description="One-sentence summary (STRICT LIMIT: exactly 100 characters or less)"
    )

    description: str = Field(
        max_length=1000,
        description="Detailed description explaining what this provision is"
    )

    analysis: str = Field(
        max_length=20000,
        description="Full markdown summary with sections: Overview, Key Details, History, Current Status"
    )

    provision_type_codes: list[str] = Field(
        description=(
            "Array of provision type codes that apply to this provision, taken from "
            "the list of types given in the instructions. "
            "Can contain multiple types simultaneously."
        )
    )

    initiative_note: Optional[str] = Field(
        default=None,
        description=(
            "Only when what was described is an initiative (an administration's effort, "
            "such as a construction project or a phase of works) rather than a provision: "
            "one or two sentences saying so and naming the provision drafted instead. "
            "Null otherwise."
        )
    )

    relevance: int = Field(
        ge=0,
        le=10,
        description=(
            "Relevance/importance score (0-10) indicating how significant this provision is to the entity. "
            "Consider: financial impact, citizens affected, political significance."
        )
    )

    confidence: float = Field(
        ge=0.0,
        le=1.0,
        description=(
            "Confidence score (0.0-1.0) in the accuracy of information. "
            "Based on source quality and completeness."
        )
    )

    source_urls: list[str] = Field(
        default_factory=list,
        description="List of source URLs used for research"
    )

    highlights: DisplayData = Field(
        default_factory=DisplayData,
        description=(
            "Key-value pairs for UI display. Extract 3-5 important facts from the research "
            "(e.g., financial metrics, key dates, important numbers, ownership percentages). "
            "Format values for display (use currency symbols, units, percentages)."
        )
    )

    @field_validator('tagline')
    @classmethod
    def validate_tagline_length(cls, v: str) -> str:
        """Enforce strict 100 character limit for tagline."""
        if len(v) > 100:
            raise ValueError(f"tagline must be <= 100 characters, got {len(v)}")
        return v

    @field_validator('provision_type_codes')
    @classmethod
    def validate_provision_type_codes(cls, v: list[str]) -> list[str]:
        """Require at least one type. Whether each code exists is checked against
        gov_provision_types in ProvisionService.generate_provision_draft."""
        if not v:
            raise ValueError("At least one provision type code is required")
        return v
