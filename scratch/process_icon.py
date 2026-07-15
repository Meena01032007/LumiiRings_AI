import os
from PIL import Image

def process_icon():
    src_path = os.path.abspath("assets/app-icon.png")
    if not os.path.exists(src_path):
        print(f"Error: {src_path} not found")
        return

    img = Image.open(src_path).convert("RGBA")
    w, h = img.size
    print(f"Original image size: {w}x{h}")

    # Determine background color from top-left pixel (0,0)
    bg_pixel = img.getpixel((0, 0))
    print(f"Background pixel (RGBA): {bg_pixel}")

    # Find bounding box of pixels that differ from background
    # If bg is transparent (alpha == 0), look for alpha > 10
    # If bg is opaque, look for color difference > tolerance
    min_x, min_y, max_x, max_y = w, h, 0, 0
    found = False

    for y in range(h):
        for x in range(w):
            p = img.getpixel((x, y))
            if bg_pixel[3] == 0:  # Transparent background
                diff = p[3] > 10
            else:
                # Euclidean distance or max channel diff
                diff = max(abs(p[0] - bg_pixel[0]), abs(p[1] - bg_pixel[1]), abs(p[2] - bg_pixel[2])) > 15
            if diff:
                found = True
                if x < min_x: min_x = x
                if x > max_x: max_x = x
                if y < min_y: min_y = y
                if y > max_y: max_y = y

    if not found:
        print("Could not detect foreground logo bounding box.")
        return

    print(f"Detected logo bounding box: ({min_x}, {min_y}) to ({max_x}, {max_y})")
    logo_w = max_x - min_x + 1
    logo_h = max_y - min_y + 1
    print(f"Logo dimensions: {logo_w}x{logo_h}")

    # Crop the logo
    logo = img.crop((min_x, min_y, max_x + 1, max_y + 1))

    # Target canvas size: 1024x1024
    target_size = 1024
    # 80% of canvas
    target_logo_size = int(target_size * 0.8)

    # Calculate scaling factor preserving aspect ratio
    scale = target_logo_size / max(logo_w, logo_h)
    new_w = int(logo_w * scale)
    new_h = int(logo_h * scale)
    print(f"Resized logo dimensions: {new_w}x{new_h}")

    # Using LANCZOS (high quality resampling)
    logo_resized = logo.resize((new_w, new_h), Image.Resampling.LANCZOS)

    # Create new canvas 1024x1024 with original background color
    new_img = Image.new("RGBA", (target_size, target_size), bg_pixel)
    
    # Paste centered
    offset_x = (target_size - new_w) // 2
    offset_y = (target_size - new_h) // 2
    
    # If logo has alpha channel, use it as mask
    new_img.paste(logo_resized, (offset_x, offset_y), logo_resized)

    # Save enlarged app-icon.png
    new_img.save(src_path, "PNG")
    print(f"Successfully saved enlarged icon to {src_path}")

    # Also save as adaptive icon foreground if needed or update mipmap launcher icons
    # Let's regenerate mipmap launcher icons in android/app/src/main/res/
    res_dir = os.path.abspath("android/app/src/main/res")
    if os.path.exists(res_dir):
        print("Regenerating Android mipmap icons...")
        densities = {
            "mipmap-mdpi": (48, 108),
            "mipmap-hdpi": (72, 162),
            "mipmap-xhdpi": (96, 216),
            "mipmap-xxhdpi": (144, 324),
            "mipmap-xxxhdpi": (192, 432)
        }
        for folder, (legacy_size, foreground_size) in densities.items():
            folder_path = os.path.join(res_dir, folder)
            if not os.path.exists(folder_path):
                os.makedirs(folder_path, exist_ok=True)
            
            # Legacy launcher icon (ic_launcher)
            legacy_img = new_img.resize((legacy_size, legacy_size), Image.Resampling.LANCZOS)
            # Check existing format in folder
            if os.path.exists(os.path.join(folder_path, "ic_launcher.webp")):
                legacy_img.save(os.path.join(folder_path, "ic_launcher.webp"), "WEBP", quality=100)
            else:
                legacy_img.save(os.path.join(folder_path, "ic_launcher.png"), "PNG")

            # Adaptive foreground icon (ic_launcher_foreground)
            # For adaptive foreground, the safe zone is inner 66% (dia 72/108 px).
            # If the icon is 1024x1024 with 80% logo, scaling to foreground_size works well.
            fg_img = new_img.resize((foreground_size, foreground_size), Image.Resampling.LANCZOS)
            if os.path.exists(os.path.join(folder_path, "ic_launcher_foreground.webp")):
                fg_img.save(os.path.join(folder_path, "ic_launcher_foreground.webp"), "WEBP", quality=100)
            else:
                fg_img.save(os.path.join(folder_path, "ic_launcher_foreground.png"), "PNG")
                
            print(f"Updated {folder}: ic_launcher ({legacy_size}x{legacy_size}) and ic_launcher_foreground ({foreground_size}x{foreground_size})")

if __name__ == "__main__":
    process_icon()
