"""Project-only retrieval-augmented chat backed by MongoDB Atlas Vector Search."""

import hashlib
import re
import time
import zipfile
from pathlib import Path
from typing import Any
from xml.etree import ElementTree

import fitz
from google import genai
from google.genai import types as genai_types
from pymongo.operations import SearchIndexModel

from config import get_settings, ROOT_DIR
from database import mongo_db


ALLOWED_EXTENSIONS = {".py", ".jsx", ".js", ".ts", ".tsx", ".css", ".html", ".md", ".txt", ".json", ".yml", ".yaml", ".toml", ".pdf", ".docx"}
EXCLUDED_DIRS = {".git", ".venv", "venv", "node_modules", "dist", "build", "__pycache__", "uploads", ".next", ".vercel", ".pytest_cache", ".mypy_cache"}
EXCLUDED_NAMES = {"package-lock.json", "pnpm-lock.yaml", "yarn.lock", "poetry.lock", "uv.lock"}
SENSITIVE_NAME = re.compile(r"(?:credential|secret|service[-_]?account|private[-_]?key|id_rsa|id_ed25519)", re.IGNORECASE)
SECRET_PATTERNS = (
    re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----"),
    re.compile(r"mongodb(?:\+srv)?://[^\s:@]+:[^\s@]+@", re.IGNORECASE),
    re.compile(r"\bAIza[0-9A-Za-z_-]{30,}\b"),
    re.compile(r"\bgsk_[0-9A-Za-z]{20,}\b"),
    re.compile(r"\bAKIA[0-9A-Z]{16}\b"),
    re.compile(r"(?i)(?:api[_-]?key|secret[_-]?key|access[_-]?token|password)\s*[:=]\s*['\"][^'\"]{16,}['\"]"),
)
MAX_SOURCE_BYTES = 1_500_000
CHUNK_CHARS = 1400
CHUNK_OVERLAP = 180


class KnowledgeServiceError(Exception):
    pass


def _is_allowed(path: Path, root: Path) -> bool:
    if path.is_symlink():
        return False
    rel = path.relative_to(root)
    if any(part in EXCLUDED_DIRS for part in rel.parts):
        return False
    if path.name in EXCLUDED_NAMES or path.name.startswith(".env") or SENSITIVE_NAME.search(path.name):
        return False
    if path.suffix.lower() not in ALLOWED_EXTENSIONS:
        return False
    if path.stat().st_size > MAX_SOURCE_BYTES:
        return False
    # PDF/DOCX are accepted only from project documentation folders.
    if path.suffix.lower() in {".pdf", ".docx"} and not any(part.lower() in {"docs", "documentation"} for part in rel.parts[:-1]):
        return False
    # Lock files and generated reports are not useful retrieval sources.
    if any(part.lower() in {"uploads", "generated", "coverage"} for part in rel.parts):
        return False
    return True


def discover_project_files(root: Path = ROOT_DIR) -> list[Path]:
    """Return only allowlisted text and documentation files under the project."""
    root = root.resolve()
    files = [path for path in root.rglob("*") if path.is_file() and _is_allowed(path, root)]
    return sorted(files)


def _read_source(path: Path) -> list[tuple[str, str]]:
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        with fitz.open(path) as document:
            return [(f"page {index + 1}", page.get_text()) for index, page in enumerate(document)]
    if suffix == ".docx":
        with zipfile.ZipFile(path) as archive:
            xml = ElementTree.fromstring(archive.read("word/document.xml"))
        ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
        paragraphs = ["".join(node.itertext()).strip() for node in xml.findall(".//w:p", ns)]
        return [("", "\n".join(p for p in paragraphs if p))]
    return [("", path.read_text(encoding="utf-8", errors="replace"))]


def _contains_secret(text: str) -> bool:
    return any(pattern.search(text) for pattern in SECRET_PATTERNS)


def chunk_text(text: str, max_chars: int = CHUNK_CHARS, overlap: int = CHUNK_OVERLAP) -> list[str]:
    """Split text on paragraph/line boundaries and retain a small overlap."""
    text = re.sub(r"\r\n?", "\n", text).strip()
    if not text:
        return []
    units = [part.strip() for part in re.split(r"\n\s*\n", text) if part.strip()]
    if not units:
        units = [text]
    chunks: list[str] = []
    current = ""
    for unit in units:
        while len(unit) > max_chars:
            if current:
                chunks.append(current)
                current = ""
            split_at = unit.rfind("\n", 0, max_chars)
            if split_at < max_chars // 2:
                split_at = max_chars
            chunks.append(unit[:split_at].strip())
            unit = unit[max(0, split_at - overlap):].strip()
        candidate = f"{current}\n\n{unit}".strip() if current else unit
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                chunks.append(current)
            prefix = current[-overlap:] if current else ""
            current = f"{prefix}\n{unit}".strip()[-max_chars:]
    if current:
        chunks.append(current)
    return chunks


class KnowledgeService:
    def __init__(self, collection=None, settings=None, embedding_client=None):
        self.settings = settings or get_settings()
        self.collection = collection
        self._embedding_client = embedding_client
        self._embedding_window_started: float | None = None
        self._embedding_window_items = 0

    def _collection(self):
        if self.collection is None:
            self.collection = mongo_db[self.settings.RAG_COLLECTION]
        return self.collection

    def _client(self):
        if self._embedding_client is None:
            if not self.settings.GEMINI_API_KEY.strip():
                raise KnowledgeServiceError("GEMINI_API_KEY is required for project chat embeddings.")
            self._embedding_client = genai.Client(api_key=self.settings.GEMINI_API_KEY.strip())
        return self._embedding_client

    def embed(self, text: str, task_type: str) -> list[float]:
        return self.embed_many([text], task_type)[0]

    def embed_many(self, texts: list[str], task_type: str) -> list[list[float]]:
        if not texts:
            return []
        # Gemini's free tier counts individual inputs against the embedding
        # request quota, even when they are submitted together as a batch.
        elapsed = time.monotonic() - self._embedding_window_started if self._embedding_window_started is not None else 60
        if self._embedding_window_started is None or elapsed >= 60:
            self._embedding_window_started = time.monotonic()
            self._embedding_window_items = 0
            elapsed = 0
        if self._embedding_window_items + len(texts) > 80:
            time.sleep(max(0, 61 - elapsed))
            self._embedding_window_started = time.monotonic()
            self._embedding_window_items = 0
        self._embedding_window_items += len(texts)

        response = None
        for attempt in range(4):
            try:
                response = self._client().models.embed_content(
                    model=self.settings.GEMINI_EMBEDDING_MODEL,
                    contents=texts,
                    config=genai_types.EmbedContentConfig(
                        task_type=task_type,
                        output_dimensionality=self.settings.RAG_VECTOR_DIMENSIONS,
                    ),
                )
                break
            except Exception as exc:
                if getattr(exc, "code", None) == 429 and attempt < 3:
                    retry_after = re.search(r"retry in ([0-9.]+)s", str(exc), re.IGNORECASE)
                    delay = float(retry_after.group(1)) if retry_after else min(60, 10 * (attempt + 1))
                    time.sleep(delay + 1)
                    self._embedding_window_started = time.monotonic()
                    self._embedding_window_items = len(texts)
                    continue
                raise KnowledgeServiceError(f"Gemini embedding request failed ({type(exc).__name__}).") from exc
        if response is None:
            raise KnowledgeServiceError("Gemini embedding request failed after retries.")
        embeddings = getattr(response, "embeddings", None) or []
        if len(embeddings) != len(texts):
            raise KnowledgeServiceError("Embedding provider returned an unexpected number of vectors.")
        vectors = []
        for embedding in embeddings:
            values = getattr(embedding, "values", None)
            if not values or len(values) != self.settings.RAG_VECTOR_DIMENSIONS:
                raise KnowledgeServiceError("Embedding provider returned an invalid vector.")
            vectors.append(list(values))
        return vectors

    def ensure_vector_index(self) -> dict[str, Any]:
        collection = self._collection()
        database = getattr(collection, "database", None)
        if database is not None and collection.name not in database.list_collection_names(filter={"name": collection.name}):
            try:
                database.create_collection(collection.name)
            except Exception as exc:
                # A concurrent indexer may create it between listing and creation.
                if collection.name not in database.list_collection_names(filter={"name": collection.name}):
                    raise KnowledgeServiceError("Could not initialize the project knowledge collection.") from exc
        indexes = list(collection.list_search_indexes())
        existing = next((item for item in indexes if item.get("name") == self.settings.RAG_INDEX_NAME), None)
        if existing:
            return {"name": self.settings.RAG_INDEX_NAME, "status": existing.get("status", "unknown")}
        model = SearchIndexModel(
            definition={"fields": [
                {"type": "vector", "path": "embedding", "numDimensions": self.settings.RAG_VECTOR_DIMENSIONS, "similarity": "cosine"},
                {"type": "filter", "path": "scope"},
            ]},
            name=self.settings.RAG_INDEX_NAME,
            type="vectorSearch",
        )
        collection.create_search_index(model=model)
        return {"name": self.settings.RAG_INDEX_NAME, "status": "BUILDING"}

    def ingest(self, root: Path = ROOT_DIR) -> dict[str, int]:
        collection = self._collection()
        index = self.ensure_vector_index()
        if index["status"] not in {"READY", "BUILDING", "PENDING", "INITIALIZING"}:
            raise KnowledgeServiceError(f"Vector index is not available: {index['status']}")
        files = discover_project_files(root)
        active_sources: set[str] = set()
        indexed = unchanged = 0
        prepared: list[dict[str, Any]] = []
        chunks_by_source: dict[str, list[str]] = {}
        for path in files:
            source = path.relative_to(root).as_posix()
            active_sources.add(source)
            active_chunk_ids: list[str] = []
            for label, text in _read_source(path):
                if _contains_secret(text):
                    continue
                for offset, chunk in enumerate(chunk_text(text)):
                    chunk_id = hashlib.sha256(f"{source}:{label}:{offset}".encode()).hexdigest()
                    active_chunk_ids.append(chunk_id)
                    content_hash = hashlib.sha256(chunk.encode()).hexdigest()
                    existing = collection.find_one({"_id": chunk_id}, {"content_hash": 1, "embedding_model": 1})
                    if existing and existing.get("content_hash") == content_hash and existing.get("embedding_model") == self.settings.GEMINI_EMBEDDING_MODEL:
                        unchanged += 1
                        continue
                    prepared.append({
                        "_id": chunk_id, "scope": "project", "source": source,
                        "page": label or None, "chunk": chunk,
                        "content_hash": content_hash,
                        "embedding_model": self.settings.GEMINI_EMBEDDING_MODEL,
                        "embedding_text": f"Source: {source}\n{chunk}",
                    })
            chunks_by_source[source] = active_chunk_ids

        # Batch network requests to avoid one Gemini call per source chunk.
        batch_size = 16
        for offset in range(0, len(prepared), batch_size):
            batch = prepared[offset:offset + batch_size]
            vectors = self.embed_many([item["embedding_text"] for item in batch], "RETRIEVAL_DOCUMENT")
            for item, vector in zip(batch, vectors):
                item.pop("embedding_text")
                item["embedding"] = vector
                collection.replace_one({"_id": item["_id"]}, item, upsert=True)
                indexed += 1

        for source, chunk_ids in chunks_by_source.items():
            collection.delete_many({"scope": "project", "source": source, "_id": {"$nin": chunk_ids}})
        if active_sources:
            collection.delete_many({"scope": "project", "source": {"$nin": sorted(active_sources)}})
        else:
            collection.delete_many({"scope": "project"})
        return {"indexed": indexed, "unchanged": unchanged, "sources": len(active_sources)}

    def retrieve(self, query: str, limit: int = 5) -> list[dict[str, Any]]:
        vector = self.embed(query, "RETRIEVAL_QUERY")
        pipeline = [{"$vectorSearch": {
            "index": self.settings.RAG_INDEX_NAME,
            "path": "embedding",
            "queryVector": vector,
            "numCandidates": max(limit * 20, 100),
            "limit": limit,
            "filter": {"scope": "project"},
        }}, {"$project": {
            "_id": 0, "source": 1, "page": 1, "chunk": 1,
            "score": {"$meta": "vectorSearchScore"},
        }}]
        return list(self._collection().aggregate(pipeline))


knowledge_service = KnowledgeService()
