import sys, traceback
sys.path.insert(0, r'c:\Users\poorn\Downloads\AI-InfraScan Project\infrascan-frontend\infrascan-backend')

test_img = r"c:\Users\poorn\Downloads\AI-InfraScan Project\infrascan-frontend\ai-model\datasets\crack-seg\images\test\1616.rf.c868709931a671796794fdbb95352c5a.jpg"

try:
    from ai_analyzer import analyzer
    print("Analyzer loaded OK")
    result = analyzer.analyze(test_img)
    print("SUCCESS:", result)
except Exception as e:
    print("ERROR:", e)
    traceback.print_exc()
