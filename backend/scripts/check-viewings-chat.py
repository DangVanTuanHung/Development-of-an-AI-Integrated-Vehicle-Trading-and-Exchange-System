"""Check chat and appointment contracts against a disposable local backend."""

import json
import secrets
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


if __name__ == "__main__":
    check_chat_history(register(), register())
