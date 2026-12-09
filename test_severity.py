import sys
sys.path.insert(0, r'c:\Users\poorn\Downloads\AI-InfraScan Project\infrascan-frontend\infrascan-backend')
from pathlib import Path
from ai_analyzer import analyzer

test_dir = Path(r'c:\Users\poorn\Downloads\AI-InfraScan Project\infrascan-frontend\ai-model\datasets\crack-seg\images\test')
images = list(test_dir.glob("*.jpg"))[:8]  # test 8 images

results = {"Low": 0, "Medium": 0, "High": 0}
for img in images:
    r = analyzer.analyze(str(img))
    results[r["severity"]] += 1
    print(f"{img.name[:30]:35} | cracks={r['crack_count']} | damage={r['damage_percentage']}% | {r['severity']}")

print(f"\nSummary: {results}")
