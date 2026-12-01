import numpy as np
import os

DATASET_DIR = "ml/dataset"

# Load saved dataset
x_train = np.load(os.path.join(DATASET_DIR, "x_train.npy"))
y_train = np.load(os.path.join(DATASET_DIR, "y_train.npy"))

x_test = np.load(os.path.join(DATASET_DIR, "x_test.npy"))
y_test = np.load(os.path.join(DATASET_DIR, "y_test.npy"))

class_names = [
    "T-shirt/top", "Trouser", "Pullover", "Dress",
    "Coat", "Sandal", "Shirt", "Sneaker", "Bag", "Ankle boot"
]

print("Dataset Verification Successful!")

print("\nTraining images:", x_train.shape)
print("Training labels:", y_train.shape)

print("\nTesting images:", x_test.shape)
print("Testing labels:", y_test.shape)

print("\nAvailable categories:")

for i, name in enumerate(class_names):
    print(i, "-", name)

print("\nSample image category:", class_names[int(y_train[0])])
print("Pixel range:", x_train.min(), "to", x_train.max())