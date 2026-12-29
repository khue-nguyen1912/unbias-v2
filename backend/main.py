import os
from enum import Enum
from pathlib import Path
from typing import List, Literal

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

env_path = Path(__file__).parent / ".env"
load_dotenv(dotenv_path=env_path)

app = FastAPI(title="Unbias AI Analysis Service")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

API_KEY = os.getenv("GEMINI_API_KEY")
MODEL_NAME = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")

if not API_KEY:
    raise RuntimeError("GEMINI_API_KEY is missing in backend/.env")

client = genai.Client(api_key=API_KEY)

ROLE_BAND_SALARIES = {
    "junior": 75000.0,
    "mid": 110000.0,
    "senior": 150000.0,
    "executive": 210000.0,
}


class BiasCategory(str, Enum):
    GENDER = "gender"
    RACE_ETHNICITY = "race_ethnicity"
    AGE = "age"
    ABILITY = "ability"
    PARENTAL_STATUS = "parental_status"
    COMMUNICATION_STYLE = "communication_style"
    IMPLICIT_PERSONALITY = "implicit_personality"


class DetectedBiasItem(BaseModel):
    exact_phrase: str = Field(
        description="Verbatim substring from the review text containing the bias."
    )
    category: BiasCategory
    severity: int = Field(
        ge=1,
        le=10,
        description="1 to 10 integer calibrated strictly to the scoring rubric.",
    )
    rationale: str = Field(
        description="Concise explanation of why this phrase is biased in context."
    )
    rewritten_phrase: str = Field(
        description="Objective, behavior-based replacement preserving the intended feedback."
    )
    confidence: float = Field(
        ge=0.0,
        le=1.0,
        description="Confidence score between 0.0 and 1.0.",
    )


class GeminiBiasOutput(BaseModel):
    items: List[DetectedBiasItem]


class AnalyzeRequest(BaseModel):
    text: str
    role_band: Literal["junior", "mid", "senior", "executive"] = "mid"
    years: int = 10
    merit_growth: float = 0.03


SYSTEM_INSTRUCTION = """
You are an Industrial-Organizational Psychologist and HR Compensation Auditor.
Analyze workplace performance review text for subtle, coded, or overt bias.

Rules:
1. Context matters: Flag words like "aggressive" or "articulate" ONLY when used as vague personality labels or double standards, NOT when paired with concrete business metrics (e.g., "set an aggressive Q3 target of $2M" is NOT biased).
2. Extract the exact verbatim substring from the input text in `exact_phrase`.
3. Score `severity` (1-10) strictly using this rubric:
   - 1-3 (Mild): Vague style preference with minor career impact (e.g., "quiet in large meetings").
   - 4-6 (Moderate): Coded trait label lacking behavioral evidence (e.g., "needs more gravitas", "too detail-oriented").
   - 7-8 (High): Classic double-standard or stereotype trope likely to reduce merit raises or block promotion (e.g., "bossy", "emotional", "not a culture fit").
   - 9-10 (Severe): Explicit demographic/protected-class penalty or discriminatory framing (e.g., "less committed due to family", "over the hill").
4. If the review contains no biased language, return an empty `items` list.
"""


def compute_review_financial_impact(
    items: List[DetectedBiasItem],
    role_band: str = "mid",
    years: int = 10,
    merit_growth: float = 0.03,
) -> dict:
    base_salary = ROLE_BAND_SALARIES.get(role_band, 110000.0)

    # Heuristic: 0.4% raise penalty per item scaled by (severity / 5), capped at 15% per review
    raw_penalty = sum(0.004 * (item.severity / 5.0) for item in items)
    capped_penalty = min(raw_penalty, 0.15)

    annual_wage_gap = round(base_salary * capped_penalty, 2)

    # Cumulative multi-year earnings gap assuming annual merit compounding on the lower base
    cumulative_loss = sum(
        annual_wage_gap * ((1.0 + merit_growth) ** t) for t in range(years)
    )

    return {
        "roleBand": role_band,
        "baseSalary": base_salary,
        "cappedPenaltyPct": round(capped_penalty, 4),
        "annualWageGapAtRisk": annual_wage_gap,
        "tenYearCumulativeImpact": round(cumulative_loss, 2),
    }


@app.get("/health")
def health():
    return {"status": "ok", "model": MODEL_NAME}


@app.post("/analyze")
async def analyze_review(request: AnalyzeRequest):
    if not request.text or not request.text.strip():
        raise HTTPException(status_code=400, detail="Text is required")

    try:
        response = client.models.generate_content(
            model=MODEL_NAME,
            contents=request.text,
            config=types.GenerateContentConfig(
                system_instruction=SYSTEM_INSTRUCTION,
                response_mime_type="application/json",
                response_schema=GeminiBiasOutput,
                temperature=0.1,
            ),
        )

        parsed = GeminiBiasOutput.model_validate_json(response.text)
        financials = compute_review_financial_impact(
            parsed.items,
            role_band=request.role_band,
            years=request.years,
            merit_growth=request.merit_growth,
        )

        # Map into the exact shape expected by your Node AnalysisModel & React frontend
        flagged_terms = []
        for item in parsed.items:
            idx = request.text.lower().find(item.exact_phrase.lower())
            positions = (
                [{"start": idx, "end": idx + len(item.exact_phrase), "ocr": False}]
                if idx != -1
                else []
            )
            flagged_terms.append(
                {
                    "term": item.exact_phrase,
                    "category": item.category.value,
                    "severity": item.severity,
                    "suggestion": item.rewritten_phrase,
                    "rationale": item.rationale,
                    "detectionSource": "gemini",
                    "confidence": item.confidence,
                    "count": 1,
                    "positions": positions,
                }
            )

        return {
            "flaggedTerms": flagged_terms,
            "biasCount": len(flagged_terms),
            **financials,
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Gemini analysis failed: {str(e)}")