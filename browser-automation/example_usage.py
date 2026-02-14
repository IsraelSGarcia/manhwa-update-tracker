"""
Example usage of FirefoxSeleniumHelper
Demonstrates various ways to interact with Firefox Nightly and your extension
"""
import sys
import os

# Add current directory to path for imports
sys.path.insert(0, os.path.dirname(__file__))

from firefox_selenium_helper import FirefoxSeleniumHelper, get_project_website_url
import time


def example_basic_usage():
    """Basic example: Open browser and navigate."""
    print("=" * 60)
    print("Example 1: Basic Usage")
    print("=" * 60)
    
    helper = FirefoxSeleniumHelper()
    helper.start(headless=False)
    
    # Open our project website
    helper.open_page(get_project_website_url())
    
    # Take a screenshot
    helper.screenshot("example_page.png")
    
    # Wait for user to interact
    input("Press Enter to close...")
    helper.stop()


def example_with_extension():
    """Example: Load extension and interact with it."""
    print("=" * 60)
    print("Example 2: Working with Extension")
    print("=" * 60)
    
    helper = FirefoxSeleniumHelper()
    helper.start(headless=False)
    
    # Load extension via about:debugging
    helper.open_page("about:debugging#/runtime/this-firefox")
    
    print("\n📦 Please load your extension:")
    print("   1. Click 'Load Temporary Add-on...'")
    print("   2. Select: ..\\manhwa-update-tracker\\manifest.json")
    print("   3. Note the extension ID")
    input("\nPress Enter after loading extension...")
    
    # Get extension ID (you may need to manually get this from the page)
    # For now, we'll try to open the popup if you provide the ID
    extension_id = input("Enter extension ID (or press Enter to skip): ")
    
    if extension_id:
        extension_url = f"moz-extension://{extension_id}/popup.html"
        helper.open_page(extension_url)
        helper.screenshot("extension_popup.png")
    
    input("Press Enter to close...")
    helper.stop()


def example_manhwa_site_interaction():
    """Example: Interact with a manhwa site."""
    print("=" * 60)
    print("Example 3: Manhwa Site Interaction")
    print("=" * 60)
    
    helper = FirefoxSeleniumHelper()
    helper.start(headless=False)
    
    # Navigate to a manhwa site or our website
    manhwa_url = input("Enter manhwa site URL (or press Enter for our website): ")
    if not manhwa_url:
        manhwa_url = get_project_website_url()
    
    helper.open_page(manhwa_url)
    
    # Wait a bit for page to load
    time.sleep(3)
    
    # Take screenshot
    helper.screenshot("manhwa_site.png")
    
    # Try to find chapter links (adjust selector based on site)
    try:
        # This is an example - adjust selectors for your specific site
        from selenium.webdriver.common.by import By
        chapters = helper.driver.find_elements(By.CSS_SELECTOR, "a[href*='chapter']")
        print(f"\nFound {len(chapters)} potential chapter links")
    except Exception as e:
        print(f"Could not find chapters: {e}")
    
    input("Press Enter to close...")
    helper.stop()


def example_extension_testing():
    """Example: Test extension functionality."""
    print("=" * 60)
    print("Example 4: Extension Testing")
    print("=" * 60)
    
    helper = FirefoxSeleniumHelper()
    helper.start(headless=False)
    
    # Load extension
    helper.open_page("about:debugging#/runtime/this-firefox")
    input("Please load extension, then press Enter...")
    
    extension_id = input("Enter extension ID: ")
    if extension_id:
        # Open extension popup
        helper.open_page(f"moz-extension://{extension_id}/popup.html")
        time.sleep(2)
        helper.screenshot("extension_popup_initial.png")
        
        # Try to click "Quick Check All" (adjust selector as needed)
        try:
            helper.click("button#quick-check-all", timeout=5)
            print("✓ Clicked Quick Check All")
            time.sleep(5)  # Wait for check to complete
            helper.screenshot("extension_after_check.png")
        except Exception as e:
            print(f"Could not find button: {e}")
        
        # Open options page
        try:
            helper.open_page(f"moz-extension://{extension_id}/options.html")
            helper.screenshot("extension_options.png")
        except Exception as e:
            print(f"Could not open options: {e}")
    
    input("Press Enter to close...")
    helper.stop()


def example_custom_configuration():
    """Example: Using custom paths."""
    print("=" * 60)
    print("Example 5: Custom Configuration")
    print("=" * 60)
    
    # Specify custom paths
    firefox_path = input("Firefox path (or Enter for auto-detect): ")
    profile_path = input("Profile path (or Enter for auto-detect): ")
    
    config = {}
    if firefox_path:
        config["firefox_path"] = firefox_path
    if profile_path:
        config["profile_path"] = profile_path
    
    helper = FirefoxSeleniumHelper(**config)
    helper.start(headless=False)
    helper.open_page(get_project_website_url())
    
    input("Press Enter to close...")
    helper.stop()


def main():
    """Run examples menu."""
    examples = {
        "1": ("Basic Usage", example_basic_usage),
        "2": ("With Extension", example_with_extension),
        "3": ("Manhwa Site Interaction", example_manhwa_site_interaction),
        "4": ("Extension Testing", example_extension_testing),
        "5": ("Custom Configuration", example_custom_configuration),
    }
    
    print("=" * 60)
    print("Firefox Selenium Helper - Examples")
    print("=" * 60)
    print()
    print("Select an example to run:")
    print()
    for key, (name, _) in examples.items():
        print(f"  {key}. {name}")
    print("  q. Quit")
    print()
    
    choice = input("Enter choice: ").strip().lower()
    
    if choice == "q":
        print("Goodbye!")
        return
    
    if choice in examples:
        name, func = examples[choice]
        try:
            func()
        except KeyboardInterrupt:
            print("\n\n⚠ Interrupted by user")
        except Exception as e:
            print(f"\n\n❌ Error: {e}")
            import traceback
            traceback.print_exc()
    else:
        print("Invalid choice!")


if __name__ == "__main__":
    main()
