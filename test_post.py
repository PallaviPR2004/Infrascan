import requests

# Test POST to backend directly (bypassing Vite proxy)
url = "http://localhost:5000/api/inspections"

# Use a real test image
import os
test_img = r"c:\Users\poorn\Downloads\AI-InfraScan Project\infrascan-frontend\ai-model\datasets\crack-seg\images\test\1616.rf.c868709931a671796794fdbb95352c5a.jpg"

with open(test_img, "rb") as f:
    files = {"image": ("test.jpg", f, "image/jpeg")}
    data = {
        "structure_name": "Test Wall",
        "structure_type": "Building",
        "location": "Test Location"
    }
    print("Posting to backend...")
    try:
        r = requests.post(url, files=files, data=data, timeout=120)
        print("Status:", r.status_code)
        print("Response:", r.json())
    except Exception as e:
        print("Error:", e)
