from schemas.invoice import VALID_CATEGORIES

CATEGORY_KEYWORDS = {
    "Food": [
        "restaurant", "cafe", "coffee", "swiggy", "zomato", "pizza", "burger",
        "bakery", "dining", "food", "meal", "lunch", "dinner", "breakfast",
        "catering", "beverage", "grocery", "supermarket",
    ],
    "Shopping": [
        "amazon", "flipkart", "myntra", "retail", "mall", "apparel", "clothing",
        "electronics", "store", "mart", "fashion", "shoes", "order",
    ],
    "Travel": [
        "uber", "ola", "lyft", "airline", "flight", "indigo", "air india",
        "hotel", "resort", "booking", "makemytrip", "rail", "irctc", "cab",
        "taxi", "fuel", "petrol", "diesel", "parking", "toll",
    ],
    "Medical": [
        "pharmacy", "hospital", "clinic", "medical", "apollo", "medplus",
        "diagnostic", "lab", "health", "doctor", "medicine", "dental",
    ],
    "Office expenses": [
        "stationery", "paper", "printer", "toner", "software", "saas", "aws",
        "google cloud", "azure", "github", "microsoft", "adobe", "zoom",
        "slack", "office", "desk", "chair", "hosting", "domain",
    ],
    "Utilities": [
        "electricity", "power", "water", "internet", "broadband", "airtel",
        "jio", "bsnl", "fiber", "gas", "utility", "bill", "telecom", "mobile",
    ],
    "Education": [
        "university", "college", "school", "tuition", "course", "udemy",
        "coursera", "book", "books", "exam", "certification", "training",
    ],
}


def categorize_invoice(
    vendor_name: str | None = None,
    items: list[dict] | None = None,
    raw_text: str | None = None,
    ai_suggested_category: str | None = None,
) -> str:
    """
    Determines invoice category from AI suggestion and deterministic keyword matching.
    Always returns one of the 8 valid InvoicePilot categories.
    """
    if ai_suggested_category and ai_suggested_category in VALID_CATEGORIES:
        if ai_suggested_category != "Other":
            return ai_suggested_category

    haystack_parts = [vendor_name or "", raw_text or ""]
    for item in items or []:
        if isinstance(item, dict):
            haystack_parts.append(str(item.get("product_name", "")))
            haystack_parts.append(str(item.get("description", "")))
        else:
            haystack_parts.append(str(getattr(item, "product_name", "")))
            haystack_parts.append(str(getattr(item, "description", "")))

    haystack = " ".join(haystack_parts).lower()

    best_category = "Other"
    best_hits = 0
    for category, keywords in CATEGORY_KEYWORDS.items():
        hits = sum(1 for kw in keywords if kw in haystack)
        if hits > best_hits:
            best_hits = hits
            best_category = category

    if best_hits > 0:
        return best_category
    if ai_suggested_category in VALID_CATEGORIES:
        return ai_suggested_category
    return "Other"
