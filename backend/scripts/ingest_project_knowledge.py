#!/usr/bin/env python3
"""Incrementally embed safe project sources into the configured MongoDB collection."""

import sys
from pathlib import Path

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

from services.knowledge_service import KnowledgeService, ROOT_DIR  # noqa: E402


if __name__ == "__main__":
    result = KnowledgeService().ingest(ROOT_DIR)
    print(f"Project knowledge indexing finished: {result}")
