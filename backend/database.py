from copy import deepcopy
from decimal import Decimal
from typing import Any
from datetime import datetime, timezone
from urllib.parse import parse_qs, urlsplit

from bson.decimal128 import Decimal128
import certifi
from pymongo import MongoClient

from config import get_settings


settings = get_settings()


class LazyMongoClient:
    def __init__(self):
        self._client = None

    def _get_client(self):
        if self._client is None:
            uri = settings.MONGODB_URI
            options = {"serverSelectionTimeoutMS": 5000}
            uri_parts = urlsplit(uri)
            tls_enabled = uri_parts.scheme == "mongodb+srv" or any(
                value.lower() in {"true", "1", "yes"}
                for name, values in parse_qs(uri_parts.query).items()
                if name.lower() in {"tls", "ssl"}
                for value in values
            )
            if tls_enabled:
                options["tlsCAFile"] = certifi.where()
            self._client = MongoClient(uri, **options)
        return self._client

    def __getattr__(self, name):
        return getattr(self._get_client(), name)

    def __getitem__(self, name):
        return self._get_client()[settings.MONGODB_DATABASE][name]


class LazyMongoDatabase:
    def __getattr__(self, name):
        return client[settings.MONGODB_DATABASE][name]

    def __getitem__(self, name):
        return client[settings.MONGODB_DATABASE][name]


client = LazyMongoClient()
mongo_db = LazyMongoDatabase()


class Condition:
    def __init__(self, field: str, op: str, value: Any):
        self.field, self.op, self.value = field, op, value

    def matches(self, doc: dict) -> bool:
        value = doc.get(self.field)
        if self.op == "eq":
            return value == self.value
        if self.op == "ne":
            return value != self.value
        if self.op == "is":
            return value is self.value
        if self.op == "ilike":
            return self.value.strip("%").lower() in str(value or "").lower()
        if self.op == "or":
            return any(c.matches(doc) for c in self.value)
        return False


class Sort:
    def __init__(self, field: str, reverse: bool = False):
        self.field, self.reverse = field, reverse


class Field:
    def __init__(self, default=None):
        self.default = default

    def __set_name__(self, owner, name):
        self.name = name

    def __get__(self, obj, owner):
        if obj is None:
            return self
        if self.name not in obj.__dict__:
            value = self.default() if callable(self.default) else deepcopy(self.default)
            obj.__dict__[self.name] = value
        return obj.__dict__[self.name]
    def __set__(self, obj, value):
        obj.__dict__[self.name] = value

    def __eq__(self, value):
        return Condition(self.name, "eq", value)

    def __ne__(self, value):
        return Condition(self.name, "ne", value)

    def is_(self, value):
        return Condition(self.name, "is", value)

    def ilike(self, value):
        return Condition(self.name, "ilike", value)

    def desc(self):
        return Sort(self.name, True)

    def asc(self):
        return Sort(self.name)


class DocumentModel:
    collection = ""
    fields: tuple[str, ...] = ()
    def __init__(self, **kwargs):
        for key, value in kwargs.items():
            setattr(self, key, value)
    def as_document(self):
        doc = {}
        for key in self.fields:
            value = getattr(self, key, None)
            if key == "items":
                value = [item.as_document() for item in (value or [])]
            doc[key] = _encode(value)
        return doc


def _encode(value):
    if isinstance(value, Decimal): return Decimal128(value)
    if isinstance(value, list): return [_encode(v) for v in value]
    if isinstance(value, dict): return {k: _encode(v) for k, v in value.items()}
    return value


def _decode(value):
    if isinstance(value, Decimal128): return value.to_decimal()
    if isinstance(value, list): return [_decode(v) for v in value]
    if isinstance(value, dict): return {k: _decode(v) for k, v in value.items() if k != "_id"}
    return value


class Query:
    def __init__(self, session, model): self.session, self.model, self.conditions, self.sort = session, model, [], None
    def filter(self, *conditions): self.conditions.extend(conditions); return self
    def order_by(self, sort): self.sort = sort; return self
    def _documents(self):
        rows = [_decode(d) for d in self.session.db[self.model.collection].find()]
        rows = [d for d in rows if all(c.matches(d) for c in self.conditions)]
        if self.sort: rows.sort(key=lambda d: d.get(self.sort.field) or 0, reverse=self.sort.reverse)
        return rows
    def all(self): return [self.session._track(self.model(**d)) for d in self._documents()]
    def first(self):
        rows = self.all()
        return rows[0] if rows else None
    def count(self): return len(self._documents())


class DocumentSession:
    def __init__(self):
        self.db = mongo_db
        self.loaded = {}
        self.original = {}
        self.pending = []

    def query(self, model):
        return Query(self, model)

    def _track(self, obj):
        key = (obj.collection, obj.id)
        self.loaded[key] = obj
        self.original.setdefault(key, obj.as_document())
        return obj

    def add(self, obj):
        self.pending.append(obj)

    def flush(self):
        for obj in self.pending:
            if obj.id is None:
                counter = self.db.counters.find_one_and_update({"_id": obj.collection}, {"$inc": {"seq": 1}}, upsert=True, return_document=True)
                obj.id = counter["seq"]
                if obj.collection == "invoices":
                    for idx, item in enumerate(obj.items, 1):
                        item.id = idx
                        item.invoice_id = obj.id
            key = (obj.collection, obj.id)
            self.loaded[key] = obj
            self.original.setdefault(key, None)
        for obj in self.loaded.values():
            if obj.collection == "invoices":
                for idx, item in enumerate(obj.items, 1):
                    if item.id is None:
                        item.id = idx
                    item.invoice_id = obj.id

    def commit(self):
        self.flush()
        for (collection, ident), obj in self.loaded.items():
            document = obj.as_document()
            if document != self.original.get((collection, ident)):
                if "updated_at" in obj.fields and self.original.get((collection, ident)) is not None:
                    obj.updated_at = datetime.now(timezone.utc)
                    document = obj.as_document()
                self.db[collection].replace_one({"id": ident}, document, upsert=True)
                self.original[(collection, ident)] = document
        self.pending.clear()

    def refresh(self, obj):
        row = self.db[obj.collection].find_one({"id": obj.id})
        if row:
            fresh = _decode(row)
            if obj.collection == "invoices":
                from models.invoice import InvoiceItem
                fresh["items"] = [InvoiceItem(**it) for it in fresh.get("items", [])]
            obj.__dict__.update(fresh)
            self.original[(obj.collection, obj.id)] = obj.as_document()
        return obj
    def delete(self, obj):
        self.db[obj.collection].delete_one({"id": obj.id})
        if obj.collection == "users": self.db.invoices.delete_many({"user_id": obj.id})
        key = (obj.collection, obj.id)
        self.loaded.pop(key, None)
        self.original.pop(key, None)


def or_(*conditions): return Condition("", "or", conditions)


def get_db():
    yield DocumentSession()
