"""
Test InfraScan AI analyzer on a real crack image from the test dataset.
"""
import sys
from pathlib import Path

# Add backend to path
backend = Path(r'c:\Users\poorn\Downloads\AI-InfraScan Project\infrascan-frontend\infrascan-backend')
sys.path.insert(0, str(backend))

test_images = list(Path(r'c:\Users\poorn\Downloads\AI-InfraScan Project\infrascan-frontend\ai-model\datasets\crack-seg\images\test').glob('*.jpg'))

if not test_images:
    print('No test images found!')
    sys.exit(1)

test_img = str(test_images[0])
print(f'Testing with image: {test_img}')

from ai_analyzer import analyzer
print('Running AI analysis...')
result = analyzer.analyze(test_img)
print('\n=== AI Analysis Result ===')
for k, v in result.items():
    print(f'  {k}: {v}')
print('\nTest PASSED!' if 'severity' in result else 'Test FAILED!')
