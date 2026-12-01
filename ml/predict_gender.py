
import os
import sys
import json

# Reduce TensorFlow informational logs
os.environ["TF_CPP_MIN_LOG_LEVEL"] = "2"

import numpy as np
import tensorflow as tf
from PIL import Image
from tensorflow.keras.applications.mobilenet_v2 import preprocess_input

MODEL_PATH = os.path.join(
    os.path.dirname(__file__),
    "gender_model.keras"
)

LABELS_PATH = os.path.join(
    os.path.dirname(__file__),
    "gender_labels.json"
)

IMAGE_SIZE = (128, 128)


def load_labels():
    with open(LABELS_PATH, "r", encoding="utf-8") as file:
        labels = json.load(file)

    if isinstance(labels, list):
        return labels

    if isinstance(labels, dict):
        return [
            label for label, index in
            sorted(labels.items(), key=lambda item: item[1])
        ]

    raise ValueError("Invalid gender labels format.")


def predict_gender(image_path):
    if not os.path.exists(image_path):
        raise FileNotFoundError(
            f"Image not found: {image_path}"
        )

    if not os.path.exists(MODEL_PATH):
        raise FileNotFoundError(
            f"Gender model not found: {MODEL_PATH}"
        )

    labels = load_labels()

    model = tf.keras.models.load_model(
        MODEL_PATH,
        compile=False
    )

    # PIL supports JPG, PNG, WEBP and other common formats.
    with Image.open(image_path) as image:
        image = image.convert("RGB")
        image = image.resize(IMAGE_SIZE)

        image_array = np.array(
            image,
            dtype=np.float32
        )

    image_array = np.expand_dims(
        image_array,
        axis=0
    )

    image_array = preprocess_input(image_array)

    predictions = model.predict(
        image_array,
        verbose=0
    )[0]

    if len(predictions) != len(labels):
        raise ValueError(
            "Model output does not match gender labels."
        )

    predicted_index = int(np.argmax(predictions))

    gender = labels[predicted_index].lower()
    confidence = float(predictions[predicted_index])

    probabilities = {
        labels[index].lower(): round(float(value), 4)
        for index, value in enumerate(predictions)
    }

    return {
        "gender": gender,
        "confidence": round(confidence, 4),
        "probabilities": probabilities
    }


if __name__ == "__main__":
    try:
        if len(sys.argv) < 2:
            raise ValueError("Please provide an image path.")

        image_path = sys.argv[1]

        result = predict_gender(image_path)

        print(json.dumps(result))

    except Exception as error:
        print(json.dumps({
            "error": str(error)
        }))
