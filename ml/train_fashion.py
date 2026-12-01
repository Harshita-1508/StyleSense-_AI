
import os
import csv
import json
import numpy as np
import tensorflow as tf

# -----------------------------------------
# 1. CONFIGURATION
# -----------------------------------------

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR)

DATASET_DIR = os.path.join(
    PROJECT_ROOT,
    "dataset",
    "download",
    "archive",
    "fashion-dataset",
    "fashion-dataset"
)

CSV_PATH = os.path.join(DATASET_DIR, "styles.csv")
IMAGE_DIR = os.path.join(DATASET_DIR, "images")

MODEL_PATH = os.path.join(BASE_DIR, "fashion_product_model.keras")
LABELS_PATH = os.path.join(BASE_DIR, "fashion_product_labels.json")

IMAGE_SIZE = (96, 96)
BATCH_SIZE = 32
EPOCHS = 15
SEED = 42

CLASSES = [
    "top",
    "bottom",
    "dress",
    "footwear",
    "accessory",
    "outerwear"
]

OUTERWEAR_TYPES = {
    "Jackets",
    "Sweatshirts",
    "Sweaters",
    "Rain Jacket",
    "Waistcoat",
    "Blazers",
    "Nehru Jackets",
    "Shrug"
}

ACCESSORY_CATEGORIES = {
    "Bags",
    "Watches",
    "Jewellery",
    "Eyewear",
    "Wallets",
    "Belts",
    "Accessories",
    "Socks",
    "Ties",
    "Scarves",
    "Cufflinks",
    "Headwear",
    "Stoles",
    "Mufflers",
    "Gloves",
    "Wristbands"
}

# -----------------------------------------
# 2. CATEGORY MAPPING
# -----------------------------------------

def get_label(row):

    subcategory = row["subCategory"].strip()
    article_type = row["articleType"].strip()
    master = row["masterCategory"].strip()

    if subcategory == "Topwear":

        if article_type in OUTERWEAR_TYPES:
            return "outerwear"

        return "top"

    if subcategory == "Bottomwear":
        return "bottom"

    if subcategory in {"Dress", "Saree"}:
        return "dress"

    if subcategory in {"Shoes", "Sandal", "Flip Flops"}:
        return "footwear"

    if master == "Footwear":
        return "footwear"

    if master == "Accessories":
        return "accessory"

    if subcategory in ACCESSORY_CATEGORIES:
        return "accessory"

    return None

# -----------------------------------------
# 3. LOAD DATASET
# -----------------------------------------

def load_dataset():

    samples = []

    if not os.path.exists(CSV_PATH):
        raise FileNotFoundError(
            f"styles.csv not found: {CSV_PATH}"
        )

    with open(
        CSV_PATH,
        "r",
        encoding="utf-8"
    ) as file:

        reader = csv.DictReader(file)

        for row in reader:

            label = get_label(row)

            if label is None:
                continue

            image_name = row["id"] + ".jpg"

            image_path = os.path.join(
                IMAGE_DIR,
                image_name
            )

            if not os.path.isfile(image_path):
                continue

            samples.append((image_path, label))

    if not samples:
        raise ValueError("No valid training images found.")

    print("\nDataset loaded successfully!")

    for category in CLASSES:

        count = sum(
            1 for _, label in samples
            if label == category
        )

        print(f"{category}: {count}")

    return samples

# -----------------------------------------
# 4. TRAIN / VALIDATION SPLIT
# -----------------------------------------

def split_dataset(samples):

    rng = np.random.default_rng(SEED)

    train_samples = []
    val_samples = []

    for category in CLASSES:

        category_samples = [
            item for item in samples
            if item[1] == category
        ]

        if len(category_samples) < 10:
            print(f"Skipping small category: {category}")
            continue

        rng.shuffle(category_samples)

        split_index = int(
            len(category_samples) * 0.80
        )

        train_samples.extend(
            category_samples[:split_index]
        )

        val_samples.extend(
            category_samples[split_index:]
        )

    rng.shuffle(train_samples)
    rng.shuffle(val_samples)

    if not train_samples or not val_samples:
        raise ValueError("Training or validation dataset is empty.")

    return train_samples, val_samples

# -----------------------------------------
# 5. IMAGE PREPROCESSING
# -----------------------------------------

def load_image(image_path, label):

    image = tf.io.read_file(image_path)

    image = tf.io.decode_jpeg(
        image,
        channels=3
    )

    image = tf.image.resize(
        image,
        IMAGE_SIZE
    )

    image = tf.cast(image, tf.float32) / 255.0

    return image, label

def create_dataset(samples, training=False):

    paths = [item[0] for item in samples]

    labels = [
        CLASSES.index(item[1])
        for item in samples
    ]

    dataset = tf.data.Dataset.from_tensor_slices(
        (paths, labels)
    )

    dataset = dataset.map(
        load_image,
        num_parallel_calls=tf.data.AUTOTUNE
    )

    if training:
        dataset = dataset.shuffle(
            3000,
            seed=SEED
        )

    dataset = dataset.batch(BATCH_SIZE)

    dataset = dataset.prefetch(
        tf.data.AUTOTUNE
    )

    return dataset

# -----------------------------------------
# 6. BUILD CNN MODEL
# -----------------------------------------

def build_model():

    model = tf.keras.Sequential([

        tf.keras.layers.Input(
            shape=(96, 96, 3)
        ),

        tf.keras.layers.RandomFlip("horizontal"),
        tf.keras.layers.RandomRotation(0.08),
        tf.keras.layers.RandomZoom(0.10),

        tf.keras.layers.Conv2D(
            32, 3, activation="relu"
        ),
        tf.keras.layers.MaxPooling2D(),

        tf.keras.layers.Conv2D(
            64, 3, activation="relu"
        ),
        tf.keras.layers.MaxPooling2D(),

        tf.keras.layers.Conv2D(
            128, 3, activation="relu"
        ),
        tf.keras.layers.MaxPooling2D(),

        tf.keras.layers.Conv2D(
            256, 3, activation="relu"
        ),

        tf.keras.layers.GlobalAveragePooling2D(),

        tf.keras.layers.Dropout(0.35),

        tf.keras.layers.Dense(
            128,
            activation="relu"
        ),

        tf.keras.layers.Dropout(0.25),

        tf.keras.layers.Dense(
            len(CLASSES),
            activation="softmax"
        )
    ])

    model.compile(
        optimizer=tf.keras.optimizers.Adam(
            learning_rate=0.001
        ),
        loss="sparse_categorical_crossentropy",
        metrics=["accuracy"]
    )

    return model

# -----------------------------------------
# 7. MAIN TRAINING
# -----------------------------------------

def main():

    tf.keras.utils.set_random_seed(SEED)

    print("Loading Fashion Product dataset...")

    samples = load_dataset()

    train_samples, val_samples = split_dataset(
        samples
    )

    print("\nTraining images:", len(train_samples))
    print("Validation images:", len(val_samples))

    train_dataset = create_dataset(
        train_samples,
        training=True
    )

    val_dataset = create_dataset(
        val_samples
    )

    model = build_model()

    model.summary()

    # Handle class imbalance
    counts = np.bincount(
        [
            CLASSES.index(item[1])
            for item in train_samples
        ],
        minlength=len(CLASSES)
    )

    total = len(train_samples)

    class_weights = {}

    for index, count in enumerate(counts):

        if count > 0:

            weight = total / (
                len(CLASSES) * count
            )

            class_weights[index] = float(
                min(weight, 4.0)
            )

    callbacks = [

        tf.keras.callbacks.ModelCheckpoint(
            MODEL_PATH,
            monitor="val_accuracy",
            save_best_only=True,
            verbose=1
        ),

        tf.keras.callbacks.EarlyStopping(
            monitor="val_loss",
            patience=4,
            restore_best_weights=True
        ),

        tf.keras.callbacks.ReduceLROnPlateau(
            monitor="val_loss",
            factor=0.5,
            patience=2,
            min_lr=0.00001
        )
    ]

    print("\nStarting model training...\n")

    model.fit(
        train_dataset,
        validation_data=val_dataset,
        epochs=EPOCHS,
        callbacks=callbacks,
        class_weight=class_weights
    )

    print("\nLoading best saved model...")

    best_model = tf.keras.models.load_model(
        MODEL_PATH
    )

    loss, accuracy = best_model.evaluate(
        val_dataset,
        verbose=1
    )

    with open(
        LABELS_PATH,
        "w",
        encoding="utf-8"
    ) as file:

        json.dump(
            CLASSES,
            file,
            indent=4
        )

    print("\nTraining completed!")
    print(f"Validation Accuracy: {accuracy * 100:.2f}%")
    print("Model:", MODEL_PATH)
    print("Labels:", LABELS_PATH)


if __name__ == "__main__":
    main()
