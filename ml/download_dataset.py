import tensorflow as tf
import numpy as np
import os

DATASET_DIR = "ml/dataset"
os.makedirs(DATASET_DIR, exist_ok=True)

print("Downloading Fashion-MNIST dataset...")

(x_train, y_train), (x_test, y_test) = (
    tf.keras.datasets.fashion_mnist.load_data()
)

np.save(os.path.join(DATASET_DIR, "x_train.npy"), x_train)
np.save(os.path.join(DATASET_DIR, "y_train.npy"), y_train)
np.save(os.path.join(DATASET_DIR, "x_test.npy"), x_test)
np.save(os.path.join(DATASET_DIR, "y_test.npy"), y_test)

print("\nDataset saved successfully!")
print("Training images:", x_train.shape)
print("Testing images:", x_test.shape)
print("Location:", DATASET_DIR)