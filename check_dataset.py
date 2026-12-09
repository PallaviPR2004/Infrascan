from pathlib import Path
ds = Path(r'c:\Users\poorn\Downloads\AI-InfraScan Project\infrascan-frontend\ai-model\datasets\crack-seg')
all_files = list(ds.rglob('*.*'))
imgs = [f for f in all_files if f.suffix.lower() in ('.jpg','.png','.jpeg')]
txts = [f for f in all_files if f.suffix == '.txt']
train_imgs = list((ds / 'images' / 'train').glob('*'))
test_imgs = list((ds / 'images' / 'test').glob('*'))
train_labels = list((ds / 'labels' / 'train').glob('*.txt'))
test_labels = list((ds / 'labels' / 'test').glob('*.txt'))
print(f'Total images: {len(imgs)}')
print(f'Total label .txt files: {len(txts)}')
print(f'Train images: {len(train_imgs)}')
print(f'Test images: {len(test_imgs)}')
print(f'Train labels: {len(train_labels)}')
print(f'Test labels: {len(test_labels)}')
