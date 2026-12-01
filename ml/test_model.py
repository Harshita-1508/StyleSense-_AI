
import tensorflow as tf

class_names = [
    "T-shirt/top",
    "Trouser",
    "Pullover",
    "Dress",
    "Coat",
    "Sandal",
    "Shirt",
    "Sneaker",
    "Bag",
    "Ankle boot"
]

# Load trained model
model = tf.keras.models.load_model("ml/fashion_model.keras")

# Load test dataset
(_, _), (x_test, y_test) = tf.keras.datasets.fashion_mnist.load_data()

# Select one test image
index = 0

image = x_test[index].astype("float32") / 255.0
image = image.reshape(1, 28, 28, 1)

# Predict category
prediction = model.predict(image, verbose=0)

predicted_class = prediction.argmax()
actual_class = y_test[index]

print("Actual Category:", class_names[actual_class])
print("Predicted Category:", class_names[predicted_class])
print("Confidence:", round(float(prediction.max()) * 100, 2), "%")
