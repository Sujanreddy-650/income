import io
import shutil
from pathlib import Path
import fitz  # PyMuPDF
from PIL import Image, ImageOps
import pytesseract

from config import get_settings


class OCRError(Exception):
    pass


def _configure_tesseract() -> str | None:
    settings = get_settings()
    if settings.TESSERACT_CMD:
        pytesseract.pytesseract.tesseract_cmd = settings.TESSERACT_CMD
        return settings.TESSERACT_CMD
    found = shutil.which("tesseract")
    if found:
        pytesseract.pytesseract.tesseract_cmd = found
    return found


def _ocr_pil_image(image: Image.Image) -> str:
    tesseract_path = _configure_tesseract()
    if not tesseract_path:
        raise OCRError(
            "Tesseract OCR binary was not found on PATH. "
            "Install Tesseract OCR or set TESSERACT_CMD in .env to process image-based invoices."
        )
    processed = ImageOps.grayscale(image)
    processed = ImageOps.autocontrast(processed)
    return pytesseract.image_to_string(processed).strip()


def extract_text_from_document(file_path: str) -> str:
    """
    Extract text from PDF (via PyMuPDF text layer with Tesseract fallback for scanned pages)
    or image files (JPG, PNG, WEBP via Pillow + Tesseract OCR).
    """
    path = Path(file_path)
    if not path.exists():
        raise OCRError(f"Uploaded file not found at {file_path}")

    ext = path.suffix.lower()

    if ext == ".pdf":
        text_chunks: list[str] = []
        with fitz.open(str(path)) as doc:
            for page in doc:
                page_text = (page.get_text("text") or "").strip()
                if page_text:
                    text_chunks.append(page_text)
                else:
                    # Scanned PDF page: render to image and run Tesseract
                    pix = page.get_pixmap(dpi=220)
                    img = Image.open(io.BytesIO(pix.tobytes("png")))
                    ocr_text = _ocr_pil_image(img)
                    if ocr_text:
                        text_chunks.append(ocr_text)

        combined = "\n\n".join(text_chunks).strip()
        if not combined:
            raise OCRError("No readable text could be extracted from the PDF document.")
        return combined

    if ext in {".jpg", ".jpeg", ".png", ".webp"}:
        with Image.open(str(path)) as img:
            rgb_img = img.convert("RGB")
            extracted = _ocr_pil_image(rgb_img)
            if not extracted:
                raise OCRError("Tesseract OCR returned empty text for this image.")
            return extracted

    raise OCRError(f"Unsupported file format for OCR: {ext}")
