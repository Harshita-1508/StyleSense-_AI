
import os
import sys
import json
import numpy as np
import tensorflow as tf

BASE_DIR = os.path.dirname(os.path.abspath(__file__))

MODEL_PATH = os.path.join(
    BASE_DIR, "fashion_product_model_v2.keras"
)

LABELS_PATH = os.path.join(
    BASE_DIR, "fashion_product_labels_v2.json"
)

IMAGE_SIZE = (160, 160)

def main():
    if len(sys.argv) < 2:
        raise ValueError("Image path argument is required.")

    if not os.path.exists(MODEL_PATH):
        raise FileNotFoundError("V2 model not found.")

    if not os.path.exists(LABELS_PATH):
        raise FileNotFoundError("V2 labels not found.")

    with open(LABELS_PATH, "r", encoding="utf-8-sig") as f:
        classes = json.load(f)

    model = tf.keras.models.load_model(MODEL_PATH)

    image_path = sys.argv[1]

    if not os.path.isfile(image_path):
        raise FileNotFoundError("Uploaded image not found.")

    image = tf.keras.utils.load_img(
        image_path,
        color_mode="rgb",
        target_size=IMAGE_SIZE
    )

    image = tf.keras.utils.img_to_array(image)
    image = tf.keras.applications.mobilenet_v2.preprocess_input(image)
    image = np.expand_dims(image, axis=0)

    predictions = model.predict(image, verbose=0)[0]

    top_indices = np.argsort(predictions)[::-1][:3]

    result = {
        "success": True,
        "predictedCategory": classes[int(np.argmax(predictions))],
        "confidence": round(float(np.max(predictions)) * 100, 2),
        "topPredictions": [
            {
                "category": classes[int(i)],
                "confidence": round(float(predictions[i]) * 100, 2)
            }
            for i in top_indices
        ]
    }

    print(json.dumps(result))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(json.dumps({
            "success": False,
            "message": str(error)
        }))
        sys.exit(1)
