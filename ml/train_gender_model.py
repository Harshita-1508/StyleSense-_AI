"""Train and evaluate an advisory three-class clothing gender model.

The current production model and labels are never overwritten. A successfully
trained candidate is written as gender_model_candidate.keras with matching
candidate labels; promote them together only after reviewing the report.
"""
import json
import os
import random

import numpy as np
import pandas as pd
import tensorflow as tf
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from tensorflow.keras import layers, models
from tensorflow.keras.applications import MobileNetV2
from tensorflow.keras.applications.mobilenet_v2 import preprocess_input

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(BASE_DIR)
DATASET_DIR = os.path.join(
    PROJECT_ROOT, "dataset", "download", "archive", "fashion-dataset", "fashion-dataset"
)
CSV_PATH = os.path.join(DATASET_DIR, "styles.csv")
IMAGE_DIR = os.path.join(DATASET_DIR, "images")
CANDIDATE_MODEL_PATH = os.path.join(BASE_DIR, "gender_model_candidate.keras")
CANDIDATE_LABELS_PATH = os.path.join(BASE_DIR, "gender_labels_candidate.json")
IMAGE_SIZE = (160, 160)
BATCH_SIZE = 32
EPOCHS = 30
MAX_TRAIN_IMAGES_PER_CLASS = 10000
SEED = 42
CLASS_NAMES = ["men", "unisex", "women"]

random.seed(SEED)
np.random.seed(SEED)
tf.random.set_seed(SEED)

GENDER_MAP = {
    "men": "men", "man": "men", "male": "men", "boys": "men", "boy": "men",
    "women": "women", "woman": "women", "female": "women", "girls": "women", "girl": "women",
    "unisex": "unisex", "unisex adult": "unisex", "unisex kids": "unisex",
}

def analyze_category(row):
    article = str(row.get("articleType", "")).strip().lower()
    subcategory = str(row.get("subCategory", "")).strip().lower()
    master = str(row.get("masterCategory", "")).strip().lower()
    text = f"{master} {subcategory} {article}"

    if master == "footwear" or any(word in text for word in ("shoe", "sandal", "boot", "sneaker")):
        return "Footwear"
    if master == "accessories" or "accessor" in text or any(word in text for word in ("watch", "jewell", "belt", "bag")):
        return "Accessory"
    if any(word in text for word in ("dress", "gown", "jumpsuit", "romper")):
        return "Dress"
    if any(word in text for word in ("trouser", "pant", "jean", "short", "legging", "skirt", "bottomwear")):
        return "Bottom"
    if any(word in text for word in ("shirt", "tshirt", "t-shirt", "topwear", "blouse", "tunic", "kurta")):
        return "Top"
    if any(word in text for word in ("outerwear", "jacket", "coat", "blazer", "sweater", "hoodie")):
        return "Outerwear"
    return "Other"


def load_image(path, label):
    encoded = tf.io.read_file(path)
    image = tf.io.decode_jpeg(encoded, channels=3)
    image = tf.image.resize(image, IMAGE_SIZE)
    return preprocess_input(image), tf.one_hot(label, depth=len(CLASS_NAMES))


def make_dataset(frame, training=False):
    label_index = {name: index for index, name in enumerate(CLASS_NAMES)}
    labels = frame["gender"].map(label_index).to_numpy(dtype=np.int32)
    dataset = tf.data.Dataset.from_tensor_slices((frame["path"].to_numpy(), labels))
    if training:
        dataset = dataset.shuffle(len(frame), seed=SEED, reshuffle_each_iteration=True)
    dataset = dataset.map(load_image, num_parallel_calls=tf.data.AUTOTUNE)
    return dataset.batch(BATCH_SIZE).prefetch(tf.data.AUTOTUNE)


def main():
    if not os.path.isfile(CSV_PATH):
        raise FileNotFoundError(f"Dataset CSV not found: {CSV_PATH}")
    if not os.path.isdir(IMAGE_DIR):
        raise FileNotFoundError(f"Dataset image folder not found: {IMAGE_DIR}")

    print("Loading Fashion Product Dataset metadata...")
    frame = pd.read_csv(CSV_PATH, engine="python", on_bad_lines="skip")
    required = {"id", "gender"}
    if not required.issubset(frame.columns):
        raise ValueError(f"styles.csv must include columns: {sorted(required)}")
    for column in ("masterCategory", "subCategory", "articleType"):
        if column not in frame.columns:
            frame[column] = ""

    frame["gender"] = frame["gender"].astype(str).str.strip().str.lower().map(GENDER_MAP)
    frame = frame.dropna(subset=["gender", "id"]).copy()
    frame["id"] = frame["id"].astype(str).str.replace(r"\.0$", "", regex=True)
    frame["path"] = frame["id"].map(lambda product_id: os.path.join(IMAGE_DIR, product_id + ".jpg"))
    frame = frame[frame["path"].map(os.path.isfile)].drop_duplicates(subset=["id"]).copy()

    frame["analysisCategory"] = frame.apply(analyze_category, axis=1)
    print("Dataset category counts by gender (before split):")
    print(pd.crosstab(frame["analysisCategory"], frame["gender"]).to_string())
    print("Available labeled images:", len(frame))
    print("Unique product IDs:", frame["id"].nunique())

    counts = frame["gender"].value_counts()
    missing = [name for name in CLASS_NAMES if counts.get(name, 0) < 2]
    if missing:
        raise ValueError(f"At least two images per class are required; missing/short: {missing}")

    # Split whole product IDs before any class balancing. There is one image per
    # product ID in this dataset, so related rows cannot cross the split.
    train_frame, val_frame = train_test_split(
        frame, test_size=0.20, random_state=SEED, stratify=frame["gender"]
    )
    target_per_gender = min(
        int(train_frame["gender"].value_counts().min()),
        MAX_TRAIN_IMAGES_PER_CLASS,
    )
    balanced_parts = []
    for gender in CLASS_NAMES:
        group = train_frame[train_frame["gender"] == gender]
        # Seed each available clothing category into this gender's sample,
        # then fill to the same class size with random remaining products.
        category_seed = group.groupby("analysisCategory", group_keys=False).sample(
            n=1, random_state=SEED
        )
        remaining = group.drop(index=category_seed.index)
        fill_count = target_per_gender - len(category_seed)
        fill = remaining.sample(n=fill_count, random_state=SEED) if fill_count > 0 else remaining.iloc[:0]
        balanced_parts.append(pd.concat([category_seed, fill]))
    train_frame = pd.concat(balanced_parts).sample(frac=1, random_state=SEED).reset_index(drop=True)

    print("Balanced training counts:")
    print(train_frame["gender"].value_counts().reindex(CLASS_NAMES).to_string())
    print("Validation counts (natural distribution):")
    print(val_frame["gender"].value_counts().reindex(CLASS_NAMES, fill_value=0).to_string())

    train_ds = make_dataset(train_frame, training=True)
    val_ds = make_dataset(val_frame)
    augmentation = tf.keras.Sequential([
        layers.RandomFlip("horizontal"),
        layers.RandomRotation(0.06),
        layers.RandomZoom(0.10),
        layers.RandomContrast(0.10),
    ], name="training_augmentation")

    backbone = MobileNetV2(
        weights="imagenet", include_top=False,
        input_shape=(IMAGE_SIZE[0], IMAGE_SIZE[1], 3),
    )
    backbone.trainable = False
    inputs = layers.Input(shape=(IMAGE_SIZE[0], IMAGE_SIZE[1], 3))
    x = augmentation(inputs)
    x = backbone(x, training=False)
    x = layers.GlobalAveragePooling2D()(x)
    x = layers.Dropout(0.35)(x)
    outputs = layers.Dense(len(CLASS_NAMES), activation="softmax")(x)
    model = models.Model(inputs, outputs)
    model.compile(
        optimizer=tf.keras.optimizers.Adam(learning_rate=1e-4),
        loss="categorical_crossentropy", metrics=["accuracy"],
    )

    callbacks = [
        tf.keras.callbacks.ModelCheckpoint(
            CANDIDATE_MODEL_PATH, monitor="val_loss", mode="min",
            save_best_only=True, verbose=1,
        ),
        tf.keras.callbacks.EarlyStopping(
            monitor="val_loss", mode="min", patience=5,
            restore_best_weights=True, verbose=1,
        ),
        tf.keras.callbacks.ReduceLROnPlateau(
            monitor="val_loss", mode="min", factor=0.3,
            patience=2, min_lr=1e-7, verbose=1,
        ),
    ]
    model.fit(train_ds, validation_data=val_ds, epochs=EPOCHS, callbacks=callbacks, verbose=1)

    # Evaluate the saved best checkpoint and only publish its matching labels
    # after evaluation completes successfully. The live model files are untouched.
    best_model = tf.keras.models.load_model(CANDIDATE_MODEL_PATH, compile=False)
    y_true = val_frame["gender"].map({name: i for i, name in enumerate(CLASS_NAMES)}).to_numpy()
    y_prob = best_model.predict(val_ds, verbose=0)
    y_pred = np.argmax(y_prob, axis=1)
    print("\nValidation classification report:")
    print(classification_report(y_true, y_pred, labels=range(len(CLASS_NAMES)),
                                target_names=CLASS_NAMES, zero_division=0, digits=4))
    print("Validation confusion matrix (rows=true, columns=predicted):")
    print(confusion_matrix(y_true, y_pred, labels=range(len(CLASS_NAMES))))
    _, accuracy = best_model.evaluate(val_ds, verbose=0)
    print(f"Validation accuracy: {accuracy * 100:.2f}%")
    with open(CANDIDATE_LABELS_PATH, "w", encoding="utf-8") as output_file:
        json.dump(CLASS_NAMES, output_file, indent=2)
    print("Candidate model:", CANDIDATE_MODEL_PATH)
    print("Candidate labels:", CANDIDATE_LABELS_PATH)
    print("Existing gender_model.keras and gender_labels.json were not changed.")


if __name__ == "__main__":
    main()
