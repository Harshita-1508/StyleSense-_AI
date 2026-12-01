
import os
import csv
import json
import numpy as np
import tensorflow as tf

# =========================================
# 1. CONFIGURATION
# =========================================

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR)

DATASET_DIR = os.path.join(
    PROJECT_ROOT, "dataset", "download", "archive",
    "fashion-dataset", "fashion-dataset"
)

CSV_PATH = os.path.join(DATASET_DIR, "styles.csv")
IMAGE_DIR = os.path.join(DATASET_DIR, "images")

MODEL_PATH = os.path.join(BASE_DIR, "fashion_product_model_v2.keras")
LABELS_PATH = os.path.join(BASE_DIR, "fashion_product_labels_v2.json")

IMAGE_SIZE = (160, 160)
BATCH_SIZE = 32
EPOCHS_HEAD = 8
EPOCHS_FINE = 8
SEED = 42

CLASSES = [
    "top", "bottom", "dress",
    "footwear", "accessory", "outerwear"
]

OUTERWEAR_TYPES = {
    "Jackets", "Sweatshirts", "Sweaters",
    "Rain Jacket", "Waistcoat", "Blazers",
    "Nehru Jackets", "Shrug"
}

ACCESSORY_CATEGORIES = {
    "Bags", "Watches", "Jewellery", "Eyewear",
    "Wallets", "Belts", "Accessories", "Socks",
    "Ties", "Scarves", "Cufflinks", "Headwear",
    "Stoles", "Mufflers", "Gloves", "Wristbands"
}

tf.keras.utils.set_random_seed(SEED)

# =========================================
# 2. CATEGORY MAPPING
# =========================================

def get_label(row):
    sub = (row.get("subCategory") or "").strip()
    article = (row.get("articleType") or "").strip()
    master = (row.get("masterCategory") or "").strip()

    if sub == "Topwear":
        return "outerwear" if article in OUTERWEAR_TYPES else "top"

    if sub == "Bottomwear":
        return "bottom"

    if sub in {"Dress", "Saree"}:
        return "dress"

    if master == "Footwear" or sub in {
        "Shoes", "Sandal", "Flip Flops"
    }:
        return "footwear"

    if master == "Accessories" or sub in ACCESSORY_CATEGORIES:
        return "accessory"

    return None

# =========================================
# 3. LOAD DATA
# =========================================

def load_samples():
    samples = []

    if not os.path.isfile(CSV_PATH):
        raise FileNotFoundError(CSV_PATH)

    with open(CSV_PATH, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)

        for row in reader:
            label = get_label(row)

            if label not in CLASSES:
                continue

            image_path = os.path.join(
                IMAGE_DIR, str(row["id"]).strip() + ".jpg"
            )

            if os.path.isfile(image_path):
                samples.append((image_path, label))

    if not samples:
        raise ValueError("No valid images found.")

    print("\nDataset counts:")
    for name in CLASSES:
        count = sum(label == name for _, label in samples)
        print(f"{name}: {count}")

    return samples

# =========================================
# 4. SPLIT DATA
# =========================================

def split_samples(samples):
    rng = np.random.default_rng(SEED)

    train, val, test = [], [], []

    for category in CLASSES:
        items = [x for x in samples if x[1] == category]
        rng.shuffle(items)

        if len(items) < 10:
            raise ValueError(f"Not enough images for {category}")

        n = len(items)
        train_end = int(n * 0.70)
        val_end = int(n * 0.85)

        train.extend(items[:train_end])
        val.extend(items[train_end:val_end])
        test.extend(items[val_end:])

    rng.shuffle(train)
    rng.shuffle(val)
    rng.shuffle(test)

    return train, val, test

# =========================================
# 5. TF.DATA PIPELINE
# =========================================

def load_image(path, label):
    image = tf.io.read_file(path)
    image = tf.io.decode_jpeg(image, channels=3)
    image = tf.image.resize(image, IMAGE_SIZE)
    image = tf.cast(image, tf.float32)

    # MobileNetV2 preprocessing expects pixels in [-1, 1].
    image = tf.keras.applications.mobilenet_v2.preprocess_input(image)

    return image, label

def make_dataset(samples, training=False):
    paths = [x[0] for x in samples]
    labels = [CLASSES.index(x[1]) for x in samples]

    ds = tf.data.Dataset.from_tensor_slices((paths, labels))

    if training:
        ds = ds.shuffle(
            min(len(samples), 5000),
            seed=SEED,
            reshuffle_each_iteration=True
        )

    ds = ds.map(load_image, num_parallel_calls=tf.data.AUTOTUNE)
    ds = ds.batch(BATCH_SIZE)
    ds = ds.prefetch(tf.data.AUTOTUNE)

    return ds

# =========================================
# 6. BUILD MOBILENETV2
# =========================================

def build_model():
    augmentation = tf.keras.Sequential([
        tf.keras.layers.RandomFlip("horizontal"),
        tf.keras.layers.RandomRotation(0.05),
        tf.keras.layers.RandomZoom(0.10),
    ], name="augmentation")

    base = tf.keras.applications.MobileNetV2(
        input_shape=(160, 160, 3),
        include_top=False,
        weights="imagenet"
    )

    base.trainable = False

    inputs = tf.keras.Input(shape=(160, 160, 3))
    x = augmentation(inputs)

    # Keep pretrained batch-normalization layers in inference mode.
    x = base(x, training=False)
    x = tf.keras.layers.GlobalAveragePooling2D()(x)
    x = tf.keras.layers.Dropout(0.30)(x)
    x = tf.keras.layers.Dense(128, activation="relu")(x)
    x = tf.keras.layers.Dropout(0.25)(x)

    outputs = tf.keras.layers.Dense(
        len(CLASSES), activation="softmax"
    )(x)

    model = tf.keras.Model(inputs, outputs)

    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=0.001),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"]
    )

    return model, base

# =========================================
# 7. TRAINING
# =========================================

def main():
    print("Loading fashion dataset...")
    samples = load_samples()

    train_samples, val_samples, test_samples = split_samples(samples)

    print("\nTrain:", len(train_samples))
    print("Validation:", len(val_samples))
    print("Test:", len(test_samples))

    train_ds = make_dataset(train_samples, training=True)
    val_ds = make_dataset(val_samples)
    test_ds = make_dataset(test_samples)

    model, base = build_model()
    model.summary()

    # Balanced class weights.
    counts = np.bincount(
        [CLASSES.index(x[1]) for x in train_samples],
        minlength=len(CLASSES)
    )

    total = len(train_samples)
    weights = {
        i: float(min(total / (len(CLASSES) * count), 4.0))
        for i, count in enumerate(counts)
        if count > 0
    }

    callbacks = [
        tf.keras.callbacks.ModelCheckpoint(
            MODEL_PATH,
            monitor="val_loss",
            save_best_only=True,
            verbose=1
        ),
        tf.keras.callbacks.EarlyStopping(
            monitor="val_loss",
            patience=3,
            restore_best_weights=True
        ),
        tf.keras.callbacks.ReduceLROnPlateau(
            monitor="val_loss",
            factor=0.5,
            patience=2,
            min_lr=1e-6,
            verbose=1
        )
    ]

    print("\nPhase 1: Training classification head")

    model.fit(
        train_ds,
        validation_data=val_ds,
        epochs=EPOCHS_HEAD,
        class_weight=weights,
        callbacks=callbacks
    )

    print("\nPhase 2: Fine-tuning MobileNetV2")

    base.trainable = True

    # Fine-tune only the later layers.
    for layer in base.layers[:-30]:
        layer.trainable = False

    # BatchNormalization layers remain frozen.
    for layer in base.layers:
        if isinstance(layer, tf.keras.layers.BatchNormalization):
            layer.trainable = False

    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-5),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"]
    )

    model.fit(
        train_ds,
        validation_data=val_ds,
        epochs=EPOCHS_FINE,
        class_weight=weights,
        callbacks=callbacks
    )

    print("\nLoading best saved model...")
    best_model = tf.keras.models.load_model(MODEL_PATH)

    print("\nIndependent test evaluation:")
    test_loss, test_accuracy = best_model.evaluate(test_ds)

    with open(LABELS_PATH, "w", encoding="utf-8") as f:
        json.dump(CLASSES, f, indent=4)

    print("\nTraining completed.")
    print(f"Test accuracy: {test_accuracy * 100:.2f}%")
    print("Model:", MODEL_PATH)
    print("Labels:", LABELS_PATH)

if __name__ == "__main__":
    main()
