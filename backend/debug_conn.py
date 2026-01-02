
import requests
import sys

def test_url(url):
    print(f"Testing {url}...")
    try:
        response = requests.get(url, timeout=2)
        print(f"Success! Status: {response.status_code}")
        return True
    except Exception as e:
        print(f"Failed: {e}")
        return False

print("--- DIAGNOSTICS ---")
v4 = test_url("http://127.0.0.1:8000/docs")
local = test_url("http://localhost:8000/docs")

if not v4 and not local:
    print("Backend usage seems unreachable on both.")
    sys.exit(1)
else:
    print("Backend is reachable.")
