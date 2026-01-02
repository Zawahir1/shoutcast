
import os
from google.cloud import translate_v2 as translate
from dotenv import load_dotenv

load_dotenv()
print("Loading credentials...")
try:
    translate_client = translate.Client()
    print("Successfully initialized translate client.")
except Exception as e:
    print(f"Failed to initialize: {e}")
