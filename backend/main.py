from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import google.generativeai as genai
import os
import json
import re
from pathlib import Path
from dotenv import load_dotenv
from fastapi.middleware.cors import CORSMiddleware

# Force Python to find the .env file relative to THIS file (main.py)
env_path = Path(__file__).parent / ".env"
load_dotenv(dotenv_path=env_path)

app = FastAPI()

# Configure CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Configure Gemini and check if key exists
api_key = os.getenv("GEMINI_API_KEY")
if api_key:
    print("✅ SUCCESS: GEMINI_API_KEY loaded from .env")
    genai.configure(api_key=api_key)
else:
    print("❌ ERROR: GEMINI_API_KEY not found! Check your backend/.env file.")
    # Development fallback: when GEMINI_API_KEY is not present, enable a mock
    # response path so the frontend can continue to function during local
    # development without calling the external API.
    USE_MOCK_AI = True
    print("ℹ️ Running in mock mode: /analyze will return sample issues for local dev")
    
if 'USE_MOCK_AI' not in globals():
    USE_MOCK_AI = False

class ReviewRequest(BaseModel):
    text: str


# Load biased terms lexicon (rule-based detection)
BIAS_LEXICON_PATH = Path(__file__).parent / 'biasedTerms.json'
try:
    with open(BIAS_LEXICON_PATH, 'r', encoding='utf-8') as f:
        BIASED_TERMS = json.load(f)
        # Normalize keys to lowercase for matching
        BIASED_TERMS = {k.lower(): v for k, v in BIASED_TERMS.items()}
    print(f"✅ Loaded {len(BIASED_TERMS)} biased terms from {BIAS_LEXICON_PATH}")
except Exception as e:
    print(f"⚠️ Could not load biased terms lexicon: {e}")
    BIASED_TERMS = {}

def clean_json_response(text: str):
    """Strips markdown and ensures we have a valid JSON list."""
    # Find anything between square brackets [ ]
    match = re.search(r'\[.*\]', text, re.DOTALL)
    if match:
        return match.group(0)
    return text

@app.post("/analyze")
async def analyze_review(request: ReviewRequest):
    if not request.text:
        raise HTTPException(status_code=400, detail="Text is required")
    try:
        # First, run rule-based detection using the lexicon. If any
        # terms are found, return those issues immediately (deterministic
        # behavior for the MVP).
        text_lower = request.text.lower()
        rule_issues = []
        issue_count = 0
        for term, meta in BIASED_TERMS.items():
            # Use word-boundary aware search; support multi-word terms
            pattern = r"\b" + re.escape(term) + r"\b"
            for m in re.finditer(pattern, text_lower):
                start = m.start()
                end = m.end()
                issue_count += 1
                rule_issues.append({
                    "id": f"rule-{term}-{issue_count}",
                    "type": meta.get('type', 'gender'),
                    "severity": meta.get('severity', 'warning'),
                    "message": f"The phrase \"{request.text[start:end]}\" may be biased.",
                    "suggestion": meta.get('suggestion', ''),
                    "startIndex": start,
                    "endIndex": end
                })

        if rule_issues:
            return {"issues": rule_issues}

        # If running in mock mode, return a deterministic sample response so
        # the frontend can be tested without external API access.
        if USE_MOCK_AI:
            sample_issues = [
                {
                    "id": "mock-1",
                    "type": "gender",
                    "severity": "warning",
                    "message": "The phrase \"bossy\" can be gendered when applied unevenly.",
                    "suggestion": "Consider using 'assertive' or 'confident' instead"
                }
            ]
            return {"issues": sample_issues}

        model_name = os.getenv('GEMINI_MODEL', 'gemini-1.5-flash')

        # Optimized prompt for the 'unbias' mission
        prompt = f"""
You are an expert HR Diversity and Inclusion Consultant. 
Analyze this text for gender bias or exclusionary language: "{request.text}"

Focus on:
- Gendered adjectives (e.g., calling women 'bossy' or 'emotional').
- Exclusionary pronouns.
- Language that contributes to the gender pay gap.

Return ONLY a JSON list of objects. Example format:
[
  {{
    "id": "1",
    "type": "gender",
    "severity": "error",
    "message": "Explain why it is biased",
    "suggestion": "Neutral alternative"
  }}
]
"""

        # Attempt to call the configured Gemini model. If the model isn't
        # available or the API doesn't support generate_content for that
        # model (common if the library/API versions mismatch), fall back to
        # the mock sample so the frontend continues to work during dev.
        try:
            model = genai.GenerativeModel(model_name)
            response = model.generate_content(prompt)

            # Parse the AI string into a real Python list for the React frontend
            json_str = clean_json_response(response.text)
            issues = json.loads(json_str)
            return {"issues": issues}
        except Exception as e:
            err_msg = str(e)
            print(f"AI generation error: {err_msg}")
            # Detect common error phrases and gracefully fall back to mock
            if any(k in err_msg.lower() for k in ['not found', 'not supported', 'generatecontent']):
                print("⚠️ Detected unsupported model or API mismatch; returning mock issues for local development.")
                sample_issues = [
                    {
                        "id": "mock-1",
                        "type": "gender",
                        "severity": "warning",
                        "message": "The phrase \"bossy\" can be gendered when applied unevenly.",
                        "suggestion": "Consider using 'assertive' or 'confident' instead"
                    }
                ]
                return {"issues": sample_issues}
            # Otherwise, re-raise so we don't hide unexpected failures
            raise

    except json.JSONDecodeError:
        print(f"Failed to parse AI response: {response.text}")
        raise HTTPException(status_code=500, detail="AI returned invalid JSON")
    except Exception as e:
        print(f"Error during analysis: {str(e)}")
        raise HTTPException(status_code=500, detail=str(e))