import asyncio
import markdown
from playwright.async_api import async_playwright

input_file = r"C:\Users\User\.gemini\antigravity-ide\brain\0bdb9929-e480-4808-95b6-98585b0c1332\revenue_forecast_model.md"
output_file = r"c:\Users\User\projects\taostats-explorer\revenue_forecast_model.pdf"

with open(input_file, 'r', encoding='utf-8') as f:
    text = f.read()

# Convert markdown to html, enabling tables
html_content = markdown.markdown(text, extensions=['tables'])

full_html = f"""
<!DOCTYPE html>
<html>
<head>
<style>
    body {{ font-family: Arial, sans-serif; line-height: 1.6; margin: 40px; color: #333; }}
    table {{ border-collapse: collapse; width: 100%; margin-top: 20px; margin-bottom: 20px; }}
    th, td {{ border: 1px solid #ccc; padding: 10px; text-align: left; }}
    th {{ background-color: #f2f2f2; font-weight: bold; }}
    h1, h2, h3 {{ color: #111; }}
    h1 {{ border-bottom: 1px solid #ccc; padding-bottom: 10px; }}
</style>
</head>
<body>
{html_content}
</body>
</html>
"""

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        page = await browser.new_page()
        await page.set_content(full_html)
        await page.pdf(path=output_file, format="A4", margin={"top": "20px", "right": "20px", "bottom": "20px", "left": "20px"})
        await browser.close()

asyncio.run(main())
print(f"Successfully converted to {output_file}")
