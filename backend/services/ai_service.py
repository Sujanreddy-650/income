import json
import re
import time
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from typing import Any, Optional

from google import genai
from google.genai import types as genai_types
from groq import Groq

from config import get_settings
from schemas.invoice import VALID_CATEGORIES


class AIServiceError(Exception):
    def __init__(self, message: str, status_code: int = 400):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


EXTRACTION_SYSTEM_PROMPT = f"""You are an expert invoice data extraction engine.
Extract ONLY the information explicitly present in the invoice text.
NEVER invent, guess, or fabricate missing values. Use null for missing strings/dates and 0.00 or null for missing numbers.
Return strictly valid JSON (no markdown fences) with this exact structure:
{{
  "vendor_name": string | null,
  "vendor_address": string | null,
  "invoice_number": string | null,
  "invoice_date": "YYYY-MM-DD" | null,
  "due_date": "YYYY-MM-DD" | null,
  "currency": "INR" | "USD" | "EUR" | string,
  "items": [
    {{
      "product_name": string,
      "description": string | null,
      "quantity": number,
      "unit_price": number,
      "line_total": number
    }}
  ],
  "subtotal": number | null,
  "discount": number | null,
  "gst_rate": number | null,
  "gst_amount": number | null,
  "tax_amount": number | null,
  "total_amount": number | null,
  "payment_method": string | null,
  "category": one of {VALID_CATEGORIES}
}}"""


SUMMARY_SYSTEM_PROMPT = """You are a senior financial analyst.
Using ONLY the provided verified invoice data and deterministic validation report, generate a concise, accurate JSON summary.
Do NOT recalculate or alter any financial figures; copy the provided verified figures accurately.
Return strictly valid JSON with keys:
{
  "vendor_overview": string,
  "invoice_number": string,
  "invoice_dates": string,
  "product_or_service_summary": string,
  "subtotal": number,
  "gst": number,
  "total_payable": number,
  "expense_category": string,
  "financial_validation_observations": [string],
  "missing_information": [string],
  "potential_discrepancies": [string],
  "recommended_next_action": string
}"""


def _strip_json_fences(raw_text: str) -> str:
    cleaned = raw_text.strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _parse_json_response(raw_text: str) -> dict[str, Any]:
    cleaned = _strip_json_fences(raw_text)
    try:
        parsed = json.loads(cleaned)
        if not isinstance(parsed, dict):
            raise AIServiceError("AI returned non-object JSON payload.", status_code=502)
        return parsed
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if match:
            try:
                parsed = json.loads(match.group(0))
                if isinstance(parsed, dict):
                    return parsed
            except json.JSONDecodeError:
                pass
        raise AIServiceError(
            "AI returned malformed JSON that could not be parsed.", status_code=502
        )


class AIService:
    def __init__(self):
        self.settings = get_settings()
        self._runtime_provider: Optional[str] = None

    def get_active_provider(self, requested: Optional[str] = None) -> str:
        provider = (
            requested or self._runtime_provider or self.settings.AI_PROVIDER or "gemini"
        ).lower().strip()
        if provider not in {"gemini", "groq"}:
            raise AIServiceError(
                f"Unsupported AI provider '{provider}'. Choose 'gemini' or 'groq'.",
                status_code=400,
            )
        return provider

    def set_runtime_provider(self, provider: str) -> str:
        normalized = provider.lower().strip()
        if normalized not in {"gemini", "groq"}:
            raise AIServiceError(
                f"Unsupported AI provider '{provider}'. Choose 'gemini' or 'groq'.",
                status_code=400,
            )
        self._runtime_provider = normalized
        return normalized

    def get_status(self) -> dict[str, Any]:
        return {
            "active_provider": self.get_active_provider(),
            "gemini_configured": bool(self.settings.GEMINI_API_KEY.strip()),
            "gemini_model": self.settings.GEMINI_MODEL,
            "groq_configured": bool(self.settings.GROQ_API_KEY.strip()),
            "groq_model": self.settings.GROQ_MODEL,
            "timeout_seconds": self.settings.AI_TIMEOUT_SECONDS,
        }

    def _call_gemini(self, system_prompt: str, user_prompt: str) -> str:
        api_key = self.settings.GEMINI_API_KEY.strip()
        if not api_key:
            raise AIServiceError(
                "GEMINI_API_KEY is missing. Set GEMINI_API_KEY in backend/.env or switch provider to Groq.",
                status_code=400,
            )
        client = genai.Client(api_key=api_key)
        for attempt in range(3):
            try:
                response = client.models.generate_content(
                    model=self.settings.GEMINI_MODEL,
                    contents=user_prompt,
                    config=genai_types.GenerateContentConfig(
                        system_instruction=system_prompt,
                        temperature=0.1,
                        response_mime_type="application/json",
                    ),
                )
                break
            except Exception as exc:
                status_code = getattr(exc, "code", None)
                if status_code not in {429, 500, 502, 503, 504} or attempt == 2:
                    raise
                retry_after = re.search(r"retry in ([0-9.]+)s", str(exc), re.IGNORECASE)
                delay = float(retry_after.group(1)) if retry_after else 2 ** attempt
                time.sleep(min(delay, max(1, self.settings.AI_TIMEOUT_SECONDS / 3)))
        text = getattr(response, "text", None)
        if not text:
            raise AIServiceError("Gemini returned an empty response.", status_code=502)
        return text

    def _call_groq(self, system_prompt: str, user_prompt: str) -> str:
        api_key = self.settings.GROQ_API_KEY.strip()
        if not api_key:
            raise AIServiceError(
                "GROQ_API_KEY is missing. Set GROQ_API_KEY in backend/.env or switch provider to Gemini.",
                status_code=400,
            )
        client = Groq(
            api_key=api_key,
            timeout=float(self.settings.AI_TIMEOUT_SECONDS),
        )
        completion = client.chat.completions.create(
            model=self.settings.GROQ_MODEL,
            temperature=0.1,
            response_format={"type": "json_object"},
            messages=[
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
        )
        text = completion.choices[0].message.content if completion.choices else None
        if not text:
            raise AIServiceError("Groq returned an empty response.", status_code=502)
        return text

    def generate_json(
        self, system_prompt: str, user_prompt: str, provider: Optional[str] = None
    ) -> tuple[dict[str, Any], str]:
        chosen = self.get_active_provider(provider)
        fn = self._call_gemini if chosen == "gemini" else self._call_groq

        with ThreadPoolExecutor(max_workers=1) as executor:
            future = executor.submit(fn, system_prompt, user_prompt)
            try:
                raw_output = future.result(timeout=self.settings.AI_TIMEOUT_SECONDS)
            except FuturesTimeoutError as exc:
                raise AIServiceError(
                    f"AI provider '{chosen}' timed out after {self.settings.AI_TIMEOUT_SECONDS}s.",
                    status_code=504,
                ) from exc
            except AIServiceError:
                raise
            except Exception as exc:
                raise AIServiceError(
                    f"AI provider '{chosen}' error: {str(exc)}", status_code=502
                ) from exc

        return _parse_json_response(raw_output), chosen

    def extract_invoice_data(
        self, ocr_text: str, provider: Optional[str] = None
    ) -> tuple[dict[str, Any], str]:
        if not ocr_text or not ocr_text.strip():
            raise AIServiceError("Cannot extract invoice data from empty OCR text.", 400)

        user_prompt = (
            "Extract structured invoice fields from the following OCR text:\n\n"
            f"{ocr_text[:18000]}"
        )
        data, used_provider = self.generate_json(
            EXTRACTION_SYSTEM_PROMPT, user_prompt, provider=provider
        )
        return data, used_provider

    def generate_invoice_summary(
        self, invoice_snapshot: dict[str, Any], provider: Optional[str] = None
    ) -> tuple[dict[str, Any], str]:
        user_prompt = (
            "Generate the executive invoice summary JSON for this verified invoice record:\n\n"
            f"{json.dumps(invoice_snapshot, indent=2, default=str)}"
        )
        summary, used_provider = self.generate_json(
            SUMMARY_SYSTEM_PROMPT, user_prompt, provider=provider
        )
        return summary, used_provider


ai_service = AIService()
