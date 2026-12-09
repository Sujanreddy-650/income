from pathlib import Path
from types import SimpleNamespace
from datetime import datetime, timezone
from decimal import Decimal

import mongomock
import pytest

from services import knowledge_service as knowledge_module
from services.knowledge_service import KnowledgeService, chunk_text, discover_project_files


def test_chunk_text_keeps_all_long_text_in_bounded_chunks():
    source = "\n\n".join([f"paragraph {i} " + "x" * 450 for i in range(8)])
    chunks = chunk_text(source, max_chars=500, overlap=40)
    assert len(chunks) > 1
    assert all(len(chunk) <= 500 for chunk in chunks)
    assert "paragraph 0" in chunks[0]
    assert "paragraph 7" in chunks[-1]


def test_chunk_text_returns_empty_for_blank_text():
    assert chunk_text(" \n\n ") == []


def test_discovery_excludes_env_secrets_and_build_artifacts(tmp_path):
    (tmp_path / "README.md").write_text("Project docs")
    (tmp_path / ".env").write_text("SECRET=value")
    (tmp_path / ".env.example").write_text("SECRET=")
    (tmp_path / "credentials.json").write_text('{"api_key":"should-not-index"}')
    (tmp_path / "node_modules").mkdir()
    (tmp_path / "node_modules" / "dependency.js").write_text("ignored")
    (tmp_path / "dist").mkdir()
    (tmp_path / "dist" / "bundle.js").write_text("ignored")
    (tmp_path / "invoice.pdf").write_bytes(b"ignored")
    found = {path.relative_to(tmp_path).as_posix() for path in discover_project_files(tmp_path)}
    assert found == {"README.md"}


def test_ingestion_skips_files_with_inline_secrets(tmp_path, monkeypatch):
    source = tmp_path / "README.md"
    source.write_text('const GEMINI_API_KEY = "AIza' + "A" * 35 + '"')
    collection = mongomock.MongoClient().db.project_knowledge
    settings = SimpleNamespace(RAG_COLLECTION="project_knowledge", RAG_INDEX_NAME="idx", RAG_VECTOR_DIMENSIONS=3, GEMINI_EMBEDDING_MODEL="test-model", GEMINI_API_KEY="x")
    class FakeCollection:
        def __getattr__(self, name): return getattr(collection, name)
        def list_search_indexes(self): return [{"name": "idx", "status": "READY"}]
    service = KnowledgeService(FakeCollection(), settings)
    monkeypatch.setattr(service, "embed", lambda *args: pytest.fail("Secret-bearing content must not be embedded"))
    result = service.ingest(tmp_path)
    assert result["indexed"] == 0
    assert collection.count_documents({"scope": "project"}) == 0


def test_discovery_includes_docs_pdf_and_docx_only_under_docs(tmp_path):
    docs = tmp_path / "docs"
    docs.mkdir()
    (docs / "manual.pdf").write_bytes(b"pdf")
    (docs / "manual.docx").write_bytes(b"docx")
    (tmp_path / "random.docx").write_bytes(b"docx")
    found = {path.name for path in discover_project_files(tmp_path)}
    assert found == {"manual.pdf", "manual.docx"}


def test_ingestion_is_incremental_and_skips_unchanged_chunks(tmp_path, monkeypatch):
    source = tmp_path / "README.md"
    source.write_text("InvoicePilot is a tool for recording invoices.")
    collection = mongomock.MongoClient().db.project_knowledge
    settings = SimpleNamespace(
        RAG_COLLECTION="project_knowledge", RAG_INDEX_NAME="idx", RAG_VECTOR_DIMENSIONS=3,
        GEMINI_EMBEDDING_MODEL="test-model", GEMINI_API_KEY="x", RAG_SCORE_THRESHOLD=0.45,
    )
    class FakeCollection:
        def __getattr__(self, name):
            return getattr(collection, name)
        def list_search_indexes(self):
            return [{"name": "idx", "status": "READY"}]

    service = KnowledgeService(FakeCollection(), settings)
    calls = []
    monkeypatch.setattr(service, "embed_many", lambda texts, task_type: calls.extend(texts) or [[0.1, 0.2, 0.3] for _ in texts])
    first = service.ingest(tmp_path)
    second = service.ingest(tmp_path)
    assert first["indexed"] == 1
    assert second["indexed"] == 0
    assert second["unchanged"] == 1
    assert len(calls) == 1


def test_ingestion_updates_changed_chunks_without_duplicates(tmp_path, monkeypatch):
    source = tmp_path / "README.md"
    source.write_text("Initial project text.")
    collection = mongomock.MongoClient().db.project_knowledge
    settings = SimpleNamespace(RAG_COLLECTION="project_knowledge", RAG_INDEX_NAME="idx", RAG_VECTOR_DIMENSIONS=3, GEMINI_EMBEDDING_MODEL="test-model", GEMINI_API_KEY="x")
    class FakeCollection:
        def __getattr__(self, name): return getattr(collection, name)
        def list_search_indexes(self): return [{"name": "idx", "status": "READY"}]
    service = KnowledgeService(FakeCollection(), settings)
    monkeypatch.setattr(service, "embed_many", lambda texts, task_type: [[0.1, 0.2, 0.3] for _ in texts])
    service.ingest(tmp_path)
    source.write_text("Updated project text.")
    result = service.ingest(tmp_path)
    assert result["indexed"] == 1
    assert collection.count_documents({"scope": "project"}) == 1
    assert collection.find_one({"scope": "project"})["chunk"] == "Updated project text."


def test_embedding_uses_query_and_document_tasks(monkeypatch):
    class FakeModels:
        def __init__(self): self.calls = []
        def embed_content(self, **kwargs):
            self.calls.append(kwargs)
            return SimpleNamespace(embeddings=[SimpleNamespace(values=[0.1, 0.2, 0.3])])
    models = FakeModels()
    settings = SimpleNamespace(GEMINI_API_KEY="key", GEMINI_EMBEDDING_MODEL="embed", RAG_VECTOR_DIMENSIONS=3, RAG_COLLECTION="kb")
    service = KnowledgeService(mongomock.MongoClient().db.kb, settings, SimpleNamespace(models=models))
    assert len(service.embed("question", "RETRIEVAL_QUERY")) == 3
    assert models.calls[0]["config"].task_type == "RETRIEVAL_QUERY"
    service.embed("text", "RETRIEVAL_DOCUMENT")
    assert models.calls[1]["config"].task_type == "RETRIEVAL_DOCUMENT"


def test_gemini_generation_retries_temporary_provider_errors(monkeypatch):
    from services.ai_service import AIService
    import services.ai_service as ai_module

    class TemporaryUnavailable(Exception):
        code = 503

    class FakeModels:
        def __init__(self): self.calls = 0
        def generate_content(self, **kwargs):
            self.calls += 1
            if self.calls == 1:
                raise TemporaryUnavailable("temporarily busy")
            return SimpleNamespace(text='{"ok": true}')

    models = FakeModels()
    monkeypatch.setattr(ai_module.genai, "Client", lambda **kwargs: SimpleNamespace(models=models))
    monkeypatch.setattr(ai_module.time, "sleep", lambda seconds: None)
    service = AIService()
    service.settings = SimpleNamespace(GEMINI_API_KEY="configured", GEMINI_MODEL="test-model", AI_TIMEOUT_SECONDS=45)
    assert service._call_gemini("system", "question") == '{"ok": true}'
    assert models.calls == 2


def test_retrieval_filters_project_scope_and_uses_vector_index():
    class Collection:
        def aggregate(self, pipeline):
            self.pipeline = pipeline
            return [{"source": "README.md", "chunk": "InvoicePilot", "score": 0.8}]
    settings = SimpleNamespace(RAG_INDEX_NAME="idx", RAG_VECTOR_DIMENSIONS=3, RAG_COLLECTION="kb")
    service = KnowledgeService(Collection(), settings)
    service.embed = lambda text, task: [0.1, 0.2, 0.3]
    assert service.retrieve("what is it?")[0]["score"] == 0.8
    vector_stage = service.collection.pipeline[0]["$vectorSearch"]
    assert vector_stage["filter"] == {"scope": "project"}
    assert vector_stage["index"] == "idx"


def test_message_validation_rejects_blank_and_oversized():
    from routers.chat import ChatRequest
    from pydantic import ValidationError
    with pytest.raises(ValidationError):
        ChatRequest(message="  ")
    with pytest.raises(ValidationError):
        ChatRequest(message="x" * 2001)


def test_unrelated_low_similarity_returns_cited_fallback(monkeypatch, test_env):
    import main
    from routers import chat
    client, _, _ = test_env
    # Authentication is obtained through the normal register/login flow.
    registered = client.post("/api/auth/register", json={"email": "chat@example.com", "password": "passWORD123!", "full_name": "Chat User"})
    assert registered.status_code in {200, 201}
    login = client.post("/api/auth/login", json={"email": "chat@example.com", "password": "passWORD123!"})
    token = login.json()["access_token"]
    monkeypatch.setattr(chat, "_enforce_rate_limit", lambda user: None)
    monkeypatch.setattr(chat.knowledge_service, "retrieve", lambda *args, **kwargs: [{"source": "README.md", "chunk": "Project description", "score": 0.1}])
    monkeypatch.setattr(chat.ai_service, "generate_json", lambda *args, **kwargs: ({"grounded": False, "answer": "I couldn't find that in the InvoicePilot project data.", "citations": []}, "gemini"))
    response = client.post("/api/chat/message", json={"message": "What is the capital of France?"}, headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    assert response.json()["grounded"] is False
    assert response.json()["citations"] == []
    assert "couldn't find" in response.json()["answer"]


def test_rejects_uncited_or_ungrounded_ai_output(monkeypatch, test_env):
    from routers import chat
    client, _, _ = test_env
    client.post("/api/auth/register", json={"email": "chat2@example.com", "password": "passWORD123!", "full_name": "Chat User"})
    token = client.post("/api/auth/login", json={"email": "chat2@example.com", "password": "passWORD123!"}).json()["access_token"]
    monkeypatch.setattr(chat, "_enforce_rate_limit", lambda user: None)
    monkeypatch.setattr(chat.knowledge_service, "retrieve", lambda *args, **kwargs: [{"source": "README.md", "chunk": "Supported features", "score": 0.9}])
    monkeypatch.setattr(chat.ai_service, "generate_json", lambda *args, **kwargs: ({"grounded": True, "answer": "An unsupported claim.", "citations": ["fake.md"]}, "gemini"))
    response = client.post("/api/chat/message", json={"message": "What does it support?"}, headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    assert response.json()["grounded"] is False
    assert response.json()["citations"] == []


def test_chat_answers_with_only_signed_in_users_financial_values(monkeypatch, test_env):
    from routers import chat
    from models.invoice import Invoice
    import database

    client, _, _ = test_env
    registered = client.post("/api/auth/register", json={
        "email": "financial-chat@example.com",
        "password": "passWORD123!",
        "full_name": "Financial Chat User",
    })
    assert registered.status_code == 201
    token = registered.json()["access_token"]
    user_id = registered.json()["user"]["id"]
    database.mongo_db.users.update_one({"id": user_id}, {"$set": {"preferred_ai_provider": "groq"}})
    month = datetime.now(timezone.utc).strftime("%Y-%m-%d")

    database.mongo_db.invoices.insert_one(Invoice(
        id=101, user_id=user_id, vendor_name="Local Market", invoice_number="INV-101",
        invoice_date=month, currency="INR", total_amount=Decimal("1234.50"),
        payment_status="paid", category="Food",
    ).as_document())
    database.mongo_db.invoices.insert_one(Invoice(
        id=102, user_id=user_id + 1, vendor_name="Private Vendor", invoice_number="INV-102",
        invoice_date=month, currency="INR", total_amount=Decimal("98765.43"),
        payment_status="paid", category="Shopping",
    ).as_document())

    monkeypatch.setattr(chat, "_enforce_rate_limit", lambda user: None)
    monkeypatch.setattr(chat.knowledge_service, "retrieve", lambda *args, **kwargs: [])
    captured = {}
    def answer_from_context(system_prompt, user_prompt, provider=None):
        captured["system"] = system_prompt
        captured["user"] = user_prompt
        captured["provider"] = provider
        return ({
            "grounded": True,
            "answer": "You have paid INR 1,234.50 across your recorded invoices.",
            "citations": ["Your invoice data"],
        }, "gemini")
    monkeypatch.setattr(chat.ai_service, "generate_json", answer_from_context)

    response = client.post("/api/chat/message", json={"message": "How much have I paid?"}, headers={"Authorization": f"Bearer {token}"})
    assert response.status_code == 200
    assert response.json()["grounded"] is True
    assert response.json()["citations"] == ["Your invoice data"]
    assert "1,234.50" in response.json()["answer"]
    assert '"total_invoiced": "1234.50"' in captured["user"]
    assert "98765.43" not in captured["user"]
    assert "do not merely direct them to a page" in captured["system"]
    assert captured["provider"] == "gemini"


def test_rate_limit_is_per_user_and_window(monkeypatch):
    from routers import chat
    from models.user import User
    settings = chat.settings
    old_limit = settings.CHAT_RATE_LIMIT_PER_MINUTE
    settings.CHAT_RATE_LIMIT_PER_MINUTE = 1
    db = mongomock.MongoClient().db
    monkeypatch.setattr(knowledge_module, "mongo_db", db)
    monkeypatch.setattr(chat, "mongo_db", db)
    user = User(id=73)
    chat._enforce_rate_limit(user)
    with pytest.raises(Exception) as exc:
        chat._enforce_rate_limit(user)
    assert getattr(exc.value, "status_code", None) == 429
    settings.CHAT_RATE_LIMIT_PER_MINUTE = old_limit
