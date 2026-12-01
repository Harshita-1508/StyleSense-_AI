
import os
import sys
import json
import hashlib
import traceback
import numpy as np
import tensorflow as tf
import keras as standalone_keras

from tensorflow.keras.applications.mobilenet_v2 import preprocess_input

# -----------------------------------------
# 1. MODEL CONFIGURATION
# -----------------------------------------

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

MODEL_PATH = os.path.join(
    BASE_DIR,
    "fashion_product_model_v2.keras"
)

LABELS_PATH = os.path.join(
    BASE_DIR,
    "fashion_product_labels_v2.json"
)

IMAGE_SIZE = (160, 160)
MIN_CONFIDENCE = 0.60

CATEGORY_TO_SLOT = {
    "top": "top",
    "bottom": "bottom",
    "dress": "dress",
    "footwear": "footwear",
    "accessory": "accessory",
    "outerwear": "outerwear"
}

# -----------------------------------------
# 2. LOAD LABELS
# -----------------------------------------

def load_labels():

    if not os.path.exists(LABELS_PATH):
        raise FileNotFoundError(
            "V2 fashion product labels file not found."
        )

    with open(LABELS_PATH, "r", encoding="utf-8-sig") as file:
        labels = json.load(file)

    if isinstance(labels, dict):
        labels = labels.get("classes", labels.get("labels"))

    if not isinstance(labels, list) or not labels:
        raise ValueError("Invalid V2 fashion labels file.")

    labels = [str(label).strip().lower() for label in labels]

    for label in labels:
        if label not in CATEGORY_TO_SLOT:
            raise ValueError(f"Unknown clothing category: {label}")

    return labels


CLASS_NAMES = load_labels()

# -----------------------------------------
# 3. LOAD MODEL
# -----------------------------------------

_model = None

def model_artifact_info():
    """Return a fingerprint for the exact artifact this process will load."""
    info = {
        "modelPath": os.path.realpath(MODEL_PATH),
        "modelSizeBytes": None,
        "modelSha256": None,
        "tensorflowVersion": tf.__version__,
        "kerasVersion": getattr(standalone_keras, "__version__", "unknown"),
        "numpyVersion": np.__version__,
    }

    try:
        if os.path.isfile(MODEL_PATH):
            info["modelSizeBytes"] = os.path.getsize(MODEL_PATH)
            digest = hashlib.sha256()
            with open(MODEL_PATH, "rb") as model_file:
                for chunk in iter(lambda: model_file.read(1024 * 1024), b""):
                    digest.update(chunk)
            info["modelSha256"] = digest.hexdigest()
    except OSError as error:
        info["modelFingerprintError"] = f"{type(error).__name__}: {error}"

    return info


def get_model():

    global _model

    if _model is None:

        if not os.path.exists(MODEL_PATH):
            raise FileNotFoundError(
                f"V2 trained fashion model not found at {os.path.realpath(MODEL_PATH)}"
            )

        artifact = model_artifact_info()
        print(
            "[FashionClassifier] Loading model artifact: "
            + json.dumps(artifact, sort_keys=True),
            file=sys.stderr,
            flush=True,
        )

        # Inference does not need optimizer/loss state. compile=False also avoids
        # deserializing legacy training objects from the saved .keras archive.
        try:
            _model = tf.keras.models.load_model(MODEL_PATH, compile=False)
        except Exception:
            print(
                f"[FashionClassifier] Model load failed: {os.path.realpath(MODEL_PATH)}",
                file=sys.stderr,
                flush=True,
            )
            traceback.print_exc(file=sys.stderr)
            raise

        if _model.output_shape[-1] != len(CLASS_NAMES):
            raise ValueError(
                "Model output classes do not match labels file."
            )

    return _model

# -----------------------------------------
# 4. IMAGE PREPROCESSING
# -----------------------------------------

def preprocess_image(image_path):

    if not os.path.exists(image_path):
        raise FileNotFoundError(f"Uploaded image not found at {os.path.realpath(image_path)}")

    image = tf.keras.utils.load_img(
        image_path,
        color_mode="rgb",
        target_size=IMAGE_SIZE
    )

    image_array = tf.keras.utils.img_to_array(image)

    # MobileNetV2 preprocessing: values converted to [-1, 1].
    image_array = preprocess_input(image_array)

    image_array = np.expand_dims(image_array, axis=0)

    return image_array

# -----------------------------------------
# 5. CLOTHING PREDICTION
# -----------------------------------------

def predict_clothing(image_path):

    model = get_model()

    image_array = preprocess_image(image_path)

    predictions = model.predict(
        image_array,
        verbose=0
    )[0]

    predicted_index = int(np.argmax(predictions))
    predicted_category = CLASS_NAMES[predicted_index]
    confidence = float(predictions[predicted_index])

    top_indices = np.argsort(predictions)[::-1][:3]

    top_predictions = []

    for index in top_indices:

        category = CLASS_NAMES[int(index)]

        top_predictions.append({
            "category": category,
            "slot": CATEGORY_TO_SLOT[category],
            "confidence": round(
                float(predictions[index]) * 100, 2
            )
        })

    if confidence < MIN_CONFIDENCE:

        return {
            "success": False,
            "message": (
                "Unable to confidently identify the clothing type. "
                "Please upload a clearer clothing image."
            ),
            "predictedCategory": predicted_category,
            "predictedSlot": CATEGORY_TO_SLOT[predicted_category],
            "confidence": round(confidence * 100, 2),
            "topPredictions": top_predictions
        }

    return {
        "success": True,
        "predictedCategory": predicted_category,
        "predictedSlot": CATEGORY_TO_SLOT[predicted_category],
        "confidence": round(confidence * 100, 2),
        "topPredictions": top_predictions
    }

# -----------------------------------------
# 6. MAIN
# -----------------------------------------

if __name__ == "__main__":

    try:

        if len(sys.argv) < 2:
            raise ValueError("Image path argument is required.")

        # Node passes a native absolute path. Resolve relative paths against the
        # child process working directory on both Windows and Linux.
        image_path = os.path.abspath(sys.argv[1])

        result = predict_clothing(image_path)

        print(json.dumps(result))

        if not result["success"]:
            sys.exit(1)

    except Exception as error:
        artifact = model_artifact_info()
        print(
            "[FashionClassifier] Prediction failed: "
            + json.dumps({
                **artifact,
                "exceptionType": type(error).__name__,
                "exception": str(error),
            }, sort_keys=True),
            file=sys.stderr,
            flush=True,
        )
        traceback.print_exc(file=sys.stderr)

        print(json.dumps({
            "success": False,
            "message": f"{type(error).__name__}: {error}",
            **artifact,
            "exceptionType": type(error).__name__,
        }))

        sys.exit(1)
