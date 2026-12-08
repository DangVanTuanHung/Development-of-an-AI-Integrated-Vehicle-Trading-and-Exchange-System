"""Check chat and appointment contracts against a disposable local backend."""

import argparse
import json
import secrets
import subprocess
import uuid
from datetime import datetime, timedelta, timezone
from urllib.error import HTTPError
from urllib.request import Request, urlopen


BASE_URL = "http://127.0.0.1:18172/api/v1"


def request(route, token=None, body=None, method=None, expected=200, accept="application/json"):
    headers = {"Accept": accept}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if body is not None:
        headers["Content-Type"] = "application/json"
    req = Request(
        BASE_URL + route, headers=headers, method=method,
        data=None if body is None else json.dumps(body).encode("utf-8"),
    )
    try:
        response = urlopen(req, timeout=20)
    except HTTPError as error:
        response = error
    with response:
        data = response.read()
        if response.status != expected:
            raise AssertionError(f"{route} returned {response.status}, expected {expected}")
        if data and response.headers.get_content_type() == "application/json":
            return json.loads(data)
        return data


def register():
    name = "smoke_" + secrets.token_hex(5)
    account = request("/auth/register", expected=201, body={
        "username": name,
        "email": f"{name}@example.test",
        "password": secrets.token_urlsafe(20) + "!Aa1",
        "firstName": "Test",
        "lastName": "User",
    })
    return account["token"]


def check_chat_history(buyer, other):
    chat_id = "smoke-" + secrets.token_hex(8)
    answer = request("/chatbot/ask", buyer, {
        "chatId": chat_id,
        "message": "Tôi muốn tìm một chiếc xe dưới 100 triệu",
    })
    assert answer["answer"]
    history = f"/chatbot/conversations/{chat_id}"
    assert request(history, buyer)
    assert request(history, other) == []
    print("PASS chat history persists and is scoped to the account")


def create_listing(seller, psql):
    category = request("/marketplace/categories")[0]
    listing = request("/marketplace/listings", seller, expected=201, body={
        "categoryId": category["id"], "title": "Viewing smoke fixture",
        "description": "Disposable local integration fixture", "listingType": "SALE",
        "condition": "USED", "price": 19_000_000, "province": "Hà Nội",
    })
    listing_id = uuid.UUID(listing["publicId"])
    # Publish only the newly created fixture in the disposable database.
    subprocess.run([
        psql, "-X", "-h", "127.0.0.1", "-p", "55487", "-U", "motionx_test",
        "-d", "motionx_ci", "-q", "-v", "ON_ERROR_STOP=1", "-c",
        f"update marketplace.vehicle_listings set status='PUBLISHED', published_at=now() where public_id='{listing_id}'",
    ], check=True)
    return str(listing_id)


def check_viewing(buyer, seller, other, psql):
    listing_id = create_listing(seller, psql)
    start = (datetime.now(timezone.utc) + timedelta(days=2)).replace(hour=2, minute=0, second=0, microsecond=0)
    slot = {
        "startsAt": start.isoformat(),
        "endsAt": (start + timedelta(hours=2)).isoformat(),
        "preferred": True,
    }
    requested = request("/marketplace/viewing-requests", buyer, expected=201, body={
        "listingId": listing_id,
        "durationMinutes": 30,
        "availability": {
            "slots": [slot], "locations": [{"label": "Trung tâm", "address": "Hà Nội"}],
            "acceptedLocationIds": [], "shareLocations": True,
        },
    })
    request_id = requested["publicId"]
    path = f"/marketplace/viewing-requests/{request_id}"
    assert request(path, seller)["myRole"] == "SELLER"
    request(path, other, expected=403)
    assert request("/marketplace/navigation-counts", seller)["/viewings"] >= 1
    assert any(note["type"] == "APPOINTMENT" and request_id in note["targetUrl"]
               for note in request("/notifications", seller))
    request(path + "/availability", seller, {
        "slots": [slot], "locations": [],
        "acceptedLocationIds": [requested["locations"][0]["id"]], "shareLocations": True,
    })
    proposals = request(path + "/suggest", buyer, {"strategy": "BALANCED"})
    proposal = next(item for item in proposals["proposals"] if item["status"] == "PENDING")
    decision = f"/marketplace/appointment-proposals/{proposal['publicId']}/respond"
    assert request(decision, buyer, {"decision": "ACCEPT"})["status"] != "CONFIRMED"
    assert request(decision, seller, {"decision": "ACCEPT"})["status"] == "CONFIRMED"
    accept = "application/pdf, application/json"
    assert request(path + "/pdf", buyer, accept=accept).startswith(b"%PDF")
    request(path + "/pdf", other, expected=403, accept=accept)
    assert any(row["publicId"] == request_id
               for row in request("/marketplace/viewing-appointments", seller))
    print("PASS viewing permissions, notifications, mutual confirmation and PDF export")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--psql", help="Enable viewing checks against disposable motionx_ci on localhost:55487")
    args = parser.parse_args()
    buyer, other = register(), register()
    check_chat_history(buyer, other)
    if args.psql:
        check_viewing(buyer, register(), other, args.psql)
