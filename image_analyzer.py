import sys
import json
import os

try:
    import cv2
    import numpy as np
    from PIL import Image as PILImage
    OPENCV_AVAILABLE = True
except ImportError:
    OPENCV_AVAILABLE = False

def analyze_images(before_path, after_path, department="unassigned"):
    if not OPENCV_AVAILABLE:
        return {
            "success": False,
            "error": "OpenCV or Numpy not available in Python environment",
            "opencv_score": 75.0,
            "details": "Fallback analysis used."
        }

    if not os.path.exists(before_path) or not os.path.exists(after_path):
        return {
            "success": False,
            "error": f"One or both file paths do not exist. Before: {os.path.exists(before_path)}, After: {os.path.exists(after_path)}",
            "opencv_score": 80.0,
            "details": "Missing files, fallback applied."
        }

    try:
        # Load images
        img_before = cv2.imread(before_path)
        img_after = cv2.imread(after_path)

        if img_before is None or img_after is None:
            return {
                "success": False,
                "error": "Failed to read one of the images via OpenCV",
                "opencv_score": 70.0
            }

        # Resize to standard size for comparison
        size = (512, 512)
        img_before_resized = cv2.resize(img_before, size)
        img_after_resized = cv2.resize(img_after, size)

        # Convert to grayscale
        gray_before = cv2.cvtColor(img_before_resized, cv2.COLOR_BGR2GRAY)
        gray_after = cv2.cvtColor(img_after_resized, cv2.COLOR_BGR2GRAY)

        # 1. Structural Similarity estimation (MSE)
        mse = np.mean((gray_before.astype("float") - gray_after.astype("float")) ** 2)
        # Higher MSE means more changes, which is GOOD for a cleanup (before/after should be different)
        # If they are identical, MSE is 0 (which means government didn't do anything or uploaded the same image)
        
        # 2. Edge density analysis (using Canny)
        edges_before = cv2.Canny(gray_before, 50, 150)
        edges_after = cv2.Canny(gray_after, 50, 150)
        
        density_before = np.sum(edges_before > 0) / (size[0] * size[1])
        density_after = np.sum(edges_after > 0) / (size[0] * size[1])
        
        # 3. Color channel analysis
        # For forest/greenery department: check green channel density
        # For sanitation/garbage: garbage heaps usually have high chaotic edges. Cleanup reduces this.
        hsv_before = cv2.cvtColor(img_before_resized, cv2.COLOR_BGR2HSV)
        hsv_after = cv2.cvtColor(img_after_resized, cv2.COLOR_BGR2HSV)
        
        # Green mask for forest / environment issues (e.g. fallen trees cleared)
        lower_green = np.array([35, 40, 40])
        upper_green = np.array([85, 255, 255])
        mask_green_before = cv2.inRange(hsv_before, lower_green, upper_green)
        mask_green_after = cv2.inRange(hsv_after, lower_green, upper_green)
        green_pct_before = np.sum(mask_green_before > 0) / (size[0] * size[1]) * 100
        green_pct_after = np.sum(mask_green_after > 0) / (size[0] * size[1]) * 100

        # Calculate a clean-up metric based on features
        # If the same image is uploaded, it's a fraud check
        if mse < 1.0:
            # Identical image uploaded - Fraud!
            opencv_score = 0.0
            conclusion = "FRAUD DETECTED: Uploaded resolution image is identical to the original report image!"
        else:
            # Different image! Good. Now let's see department specifics
            if department == "sanitation" or department == "garbage":
                # Sanitation cleanup should reduce clutter/edges
                edge_reduction = max(0, density_before - density_after)
                opencv_score = 65.0 + (edge_reduction * 100.0)
            elif department == "forest" or department == "tree":
                # Forest clearing/trimming might change green density
                green_diff = abs(green_pct_before - green_pct_after)
                opencv_score = 70.0 + min(30.0, green_diff * 2.0)
            else:
                # General structural change score
                opencv_score = min(100.0, 70.0 + min(30.0, mse / 100.0))

            opencv_score = min(100.0, max(20.0, opencv_score))
            conclusion = "OpenCV verified visual state change between before and after states."

        return {
            "success": True,
            "opencv_score": round(opencv_score, 1),
            "mse": round(mse, 2),
            "edge_density_before": round(density_before, 4),
            "edge_density_after": round(density_after, 4),
            "green_percent_before": round(green_pct_before, 2),
            "green_percent_after": round(green_pct_after, 2),
            "conclusion": conclusion
        }

    except Exception as e:
        return {
            "success": False,
            "error": str(e),
            "opencv_score": 75.0,
            "details": "Exception occurred during OpenCV processing, fallback applied."
        }

if __name__ == "__main__":
    if len(sys.argv) < 3:
        print(json.dumps({"success": False, "error": "Usage: image_analyzer.py <before_img_path> <after_img_path> [department]"}))
        sys.exit(1)

    before = sys.argv[1]
    after = sys.argv[2]
    dept = sys.argv[3] if len(sys.argv) > 3 else "unassigned"

    result = analyze_images(before, after, dept)
    print(json.dumps(result))
